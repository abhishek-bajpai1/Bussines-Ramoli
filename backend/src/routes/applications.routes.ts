import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { requireApplicationOwner, requireEditableApplication } from '../middleware/ownership';
import { validateBody } from '../middleware/validate';
import { Application, CUSTOMER_STATUS_LABELS } from '../models/Application';
import { Customer } from '../models/Customer';
import { BusinessPerson } from '../models/BusinessPerson';
import { Signatory } from '../models/Signatory';
import { Ownership } from '../models/Ownership';
import { OnboardingDocument } from '../models/Document';
import { Consent } from '../models/Consent';
import { generateApplicationReference } from '../utils/reference';
import {
  CONSTITUTION_RULES,
  DECLARATION_ITEMS,
  DECLARATION_VERSION,
  getConstitutionRule,
} from '../config/constitutionRules';
import { evaluateApplicationReadiness } from '../services/validation.service';
import { dispatchNotification } from '../services/notification.service';
import { verifyRecaptchaToken } from '../services/recaptcha.service';
import {
  validateCinForConstitution,
  validateGstinAgainstPan,
  validateIncorporationDate,
  validateIndividualPan,
  validateLlpin,
  validatePanForConstitution,
  validateRbiBeneficialOwnership,
} from '../utils/rbiValidation';

const router = Router();

const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const gstinRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const pinRegex = /^[1-9][0-9]{5}$/;
const mobileRegex = /^(\+91|91)?[6-9]\d{9}$/;

const normalizedMobileSchema = z.preprocess(
  (val) => {
    if (typeof val !== 'string') return val;
    const cleaned = val.replace(/[\s\-()]/g, '');
    return cleaned.startsWith('0') && cleaned.length === 11 ? cleaned.slice(1) : cleaned;
  },
  z.string().regex(mobileRegex, 'Enter a valid 10-digit Indian mobile number.')
);

const businessSchema = z.object({
  legalName: z.string().trim().min(2, 'Legal business name is required.').max(200),
  tradeName: z.string().trim().max(200).optional().or(z.literal('')),
  constitutionType: z.enum([
    'PROPRIETORSHIP',
    'PARTNERSHIP',
    'LLP',
    'PRIVATE_LIMITED',
    'PUBLIC_LIMITED',
    'TRUST',
    'SOCIETY',
    'OTHER',
  ]),
  pan: z
    .string()
    .trim()
    .toUpperCase()
    .regex(panRegex, 'Enter a valid 10-character PAN (e.g., ABCDE1234F).'),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(gstinRegex, 'Enter a valid 15-character GSTIN.')
    .optional()
    .or(z.literal('')),
  cin: z.string().trim().toUpperCase().max(21).optional().or(z.literal('')),
  llpin: z.string().trim().toUpperCase().max(10).optional().or(z.literal('')),
  incorporationDate: z.string().trim().min(4, 'Date of incorporation / commencement is required.'),
  businessActivity: z.string().trim().min(3, 'Describe the primary business activity.').max(300),
  industry: z.string().trim().min(2, 'Industry sector is required.').max(120),
  turnoverBand: z.string().trim().max(80).optional().or(z.literal('')),
  employeeCount: z.coerce.number().int().min(0).max(1000000).optional(),
  website: z.string().trim().max(200).optional().or(z.literal('')),
});

const addressItemSchema = z.object({
  line1: z.string().trim().min(3, 'Address line 1 is required.').max(200),
  line2: z.string().trim().max(200).optional().or(z.literal('')),
  city: z.string().trim().min(2, 'City is required.').max(100),
  state: z.string().trim().min(2, 'State is required.').max(100),
  pinCode: z.string().trim().regex(pinRegex, 'Enter a valid 6-digit Indian PIN code.'),
  country: z.string().trim().default('India'),
});

const addressesSchema = z
  .object({
    registeredAddress: addressItemSchema,
    communicationSameAsRegistered: z.boolean().default(true),
    communicationAddress: addressItemSchema.optional(),
    hasDifferentOperatingAddress: z.boolean().default(false),
    operatingAddress: addressItemSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.communicationSameAsRegistered && !data.communicationAddress) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['communicationAddress'],
        message: 'Communication address is required when different from registered address.',
      });
    }
    if (data.hasDifferentOperatingAddress && !data.operatingAddress) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['operatingAddress'],
        message: 'Operating address is required when selected.',
      });
    }
  });

const peopleSchema = z.object({
  people: z
    .array(
      z.object({
        fullName: z.string().trim().min(2, 'Full name is required.').max(150),
        designation: z.string().trim().min(2, 'Designation is required.').max(100),
        roleType: z.enum(['DIRECTOR', 'PROMOTER', 'PARTNER', 'PROPRIETOR', 'TRUSTEE', 'MEMBER']),
        dateOfBirth: z.string().trim().optional().or(z.literal('')),
        pan: z
          .string()
          .trim()
          .toUpperCase()
          .regex(panRegex, 'Enter a valid 10-character PAN.')
          .optional()
          .or(z.literal('')),
        dinOrDpin: z.string().trim().toUpperCase().max(20).optional().or(z.literal('')),
        email: z.string().trim().email('Enter a valid email address.'),
        mobile: normalizedMobileSchema,
        ownershipPercentage: z.coerce.number().min(0).max(100).optional(),
        residentialAddress: z.string().trim().max(300).optional().or(z.literal('')),
      })
    )
    .min(1, 'Please add at least one key individual.')
    .max(50, 'Maximum 50 individuals allowed.'),
});

const signatoriesSchema = z.object({
  signatories: z
    .array(
      z.object({
        fullName: z.string().trim().min(2, 'Full name is required.').max(150),
        designation: z.string().trim().min(2, 'Designation is required.').max(100),
        email: z.string().trim().email('Enter a valid email address.'),
        mobile: normalizedMobileSchema,
        pan: z
          .string()
          .trim()
          .toUpperCase()
          .regex(panRegex, 'Enter a valid 10-character PAN.')
          .optional()
          .or(z.literal('')),
        authorizationType: z.enum([
          'BOARD_RESOLUTION',
          'POWER_OF_ATTORNEY',
          'PARTNERSHIP_AUTHORIZATION',
          'PROPRIETOR_SELF',
          'TRUST_RESOLUTION',
        ]),
        isPrimaryDeclarationSignatory: z.boolean().default(false),
      })
    )
    .min(1, 'At least one authorized signatory is required.')
    .max(25, 'Maximum 25 signatories allowed.'),
});

const ownershipSchema = z.object({
  ownerships: z
    .array(
      z.object({
        ownerName: z.string().trim().min(2, 'Owner name is required.').max(160),
        ownerType: z.enum(['INDIVIDUAL', 'ENTITY']),
        ownershipPercentage: z.coerce.number().min(0.01, 'Percentage must be greater than 0.').max(100),
        isBeneficialOwner: z.boolean().default(false),
        panOrId: z.string().trim().toUpperCase().max(30).optional().or(z.literal('')),
        nationality: z.string().trim().max(60).default('Indian'),
      })
    )
    .max(50, 'Maximum 50 ownership records allowed.'),
});

const submitSchema = z.object({
  acceptedItemIds: z
    .array(z.string().max(60))
    .min(DECLARATION_ITEMS.length, 'All declarations must be accepted.')
    .max(20),
  signatoryName: z.string().trim().min(2, 'Signatory full name is required.').max(150),
  signatoryDesignation: z.string().trim().max(100).optional().or(z.literal('')),
  recaptchaToken: z.string().optional(),
});

/**
 * GET /api/applications
 * Paginated list of the authenticated customer's own applications.
 */
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(25, Math.max(1, Number(req.query.limit || 10)));
    const skip = (page - 1) * limit;

    const [applications, total] = await Promise.all([
      Application.find({ userId: req.user!.userId })
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit),
      Application.countDocuments({ userId: req.user!.userId }),
    ]);

    const appIds = applications.map((a) => a._id);
    const customers = await Customer.find({ applicationId: { $in: appIds } }).select(
      'applicationId legalName constitutionType'
    );
    const customerMap = new Map(customers.map((c) => [String(c.applicationId), c]));

    const items = applications.map((app) => {
      const cust = customerMap.get(String(app._id));
      const statusMeta = CUSTOMER_STATUS_LABELS[app.status];
      return {
        id: app._id,
        referenceNumber: app.referenceNumber,
        status: app.status,
        statusLabel: statusMeta.label,
        currentStep: app.currentStep,
        completedSteps: app.completedSteps,
        businessName: cust?.legalName || 'Draft Business Application',
        constitutionType: cust?.constitutionType || null,
        constitutionLabel: cust?.constitutionType
          ? CONSTITUTION_RULES[cust.constitutionType]?.label
          : null,
        submittedAt: app.submittedAt,
        createdAt: app.createdAt,
        updatedAt: app.updatedAt,
      };
    });

    res.json({
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/applications
 * Creates a new draft application with a unique reference number.
 */
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const referenceNumber = generateApplicationReference();
    const application = await Application.create({
      referenceNumber,
      userId: req.user!.userId,
      status: 'DRAFT',
      currentStep: 1,
      completedSteps: [],
      statusHistory: [
        {
          status: 'DRAFT',
          label: CUSTOMER_STATUS_LABELS.DRAFT.label,
          message: 'Onboarding application created.',
          occurredAt: new Date(),
        },
      ],
    });

    await Customer.create({
      applicationId: application._id,
      userId: req.user!.userId,
      communicationSameAsRegistered: true,
      hasDifferentOperatingAddress: false,
    });

    res.status(201).json({
      application: {
        id: application._id,
        referenceNumber: application.referenceNumber,
        status: application.status,
        statusLabel: CUSTOMER_STATUS_LABELS.DRAFT.label,
        currentStep: application.currentStep,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/applications/:id
 * Consolidated customer-safe application detail for the onboarding wizard & review page.
 */
router.get('/:id', requireAuth, requireApplicationOwner, async (req, res, next) => {
  try {
    const app = req.application!;
    const [customer, people, signatories, ownerships, documents, review] = await Promise.all([
      Customer.findOne({ applicationId: app._id, userId: req.user!.userId }),
      BusinessPerson.find({ applicationId: app._id, userId: req.user!.userId }).sort({ createdAt: 1 }),
      Signatory.find({ applicationId: app._id, userId: req.user!.userId }).sort({ createdAt: 1 }),
      Ownership.find({ applicationId: app._id, userId: req.user!.userId }).sort({ createdAt: 1 }),
      OnboardingDocument.find({
        applicationId: app._id,
        userId: req.user!.userId,
        customerStatus: { $ne: 'REPLACED' },
      }).sort({ uploadedAt: -1 }),
      evaluateApplicationReadiness(app._id),
    ]);

    const statusMeta = CUSTOMER_STATUS_LABELS[app.status];
    res.json({
      application: {
        id: app._id,
        referenceNumber: app.referenceNumber,
        status: app.status,
        statusLabel: statusMeta.label,
        statusDescription: app.statusMessage || statusMeta.description,
        currentStep: app.currentStep,
        completedSteps: review.completedSections,
        submittedAt: app.submittedAt,
        createdAt: app.createdAt,
        updatedAt: app.updatedAt,
      },
      business: customer,
      people,
      signatories,
      ownerships,
      documents: documents.map((d) => ({
        id: d._id,
        categoryCode: d.categoryCode,
        categoryLabel: d.categoryLabel,
        originalFilename: d.originalFilename,
        mimeType: d.mimeType,
        sizeBytes: d.sizeBytes,
        version: d.version,
        customerStatus: d.customerStatus,
        resubmissionInstruction: d.resubmissionInstruction,
        uploadedAt: d.uploadedAt,
      })),
      review,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/applications/:id/business
 * Step 1: Business Information with conditional constitution validation.
 */
router.put(
  '/:id/business',
  requireAuth,
  requireApplicationOwner,
  requireEditableApplication(true),
  validateBody(businessSchema),
  async (req, res, next) => {
    try {
      const app = req.application!;
      const body = req.body;
      const rule = getConstitutionRule(body.constitutionType);

      const fieldErrors: Record<string, string> = {};
      const panErr = validatePanForConstitution(body.pan, body.constitutionType);
      if (panErr) fieldErrors.pan = panErr;

      const gstErr = validateGstinAgainstPan(body.gstin, body.pan);
      if (gstErr) fieldErrors.gstin = gstErr;

      if (rule.requiresCin && !body.cin) {
        fieldErrors.cin = `CIN is mandatory for ${rule.label}.`;
      } else {
        const cinErr = validateCinForConstitution(body.cin, body.constitutionType);
        if (cinErr) fieldErrors.cin = cinErr;
      }

      if (rule.requiresLlpin && !body.llpin) {
        fieldErrors.llpin = `LLPIN is mandatory for ${rule.label}.`;
      } else {
        const llpinErr = validateLlpin(body.llpin);
        if (llpinErr) fieldErrors.llpin = llpinErr;
      }

      const dateErr = validateIncorporationDate(body.incorporationDate);
      if (dateErr) fieldErrors.incorporationDate = dateErr;

      if (Object.keys(fieldErrors).length > 0) {
        res.status(400).json({
          error: Object.values(fieldErrors)[0],
          fieldErrors,
        });
        return;
      }

      const customer = await Customer.findOneAndUpdate(
        { applicationId: app._id, userId: req.user!.userId },
        {
          $set: {
            legalName: body.legalName,
            tradeName: body.tradeName || undefined,
            constitutionType: body.constitutionType,
            pan: body.pan,
            gstin: body.gstin || undefined,
            cin: body.cin || undefined,
            llpin: body.llpin || undefined,
            incorporationDate: body.incorporationDate,
            businessActivity: body.businessActivity,
            industry: body.industry,
            turnoverBand: body.turnoverBand || undefined,
            employeeCount: body.employeeCount,
            website: body.website || undefined,
          },
        },
        { new: true, upsert: true }
      );

      app.currentStep = Math.max(app.currentStep, 2);
      if (!app.completedSteps.includes(1)) app.completedSteps.push(1);
      await app.save();

      res.json({ business: customer });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT /api/applications/:id/addresses
 * Step 2: Registered, communication, and operating addresses.
 */
router.put(
  '/:id/addresses',
  requireAuth,
  requireApplicationOwner,
  requireEditableApplication(true),
  validateBody(addressesSchema),
  async (req, res, next) => {
    try {
      const app = req.application!;
      const body = req.body;

      const customer = await Customer.findOneAndUpdate(
        { applicationId: app._id, userId: req.user!.userId },
        {
          $set: {
            registeredAddress: body.registeredAddress,
            communicationSameAsRegistered: body.communicationSameAsRegistered,
            communicationAddress: body.communicationSameAsRegistered
              ? body.registeredAddress
              : body.communicationAddress,
            hasDifferentOperatingAddress: body.hasDifferentOperatingAddress,
            operatingAddress: body.hasDifferentOperatingAddress ? body.operatingAddress : undefined,
          },
        },
        { new: true, upsert: true }
      );

      app.currentStep = Math.max(app.currentStep, 3);
      if (!app.completedSteps.includes(2)) app.completedSteps.push(2);
      await app.save();

      res.json({ business: customer });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT /api/applications/:id/people
 * Step 3: Directors, promoters, partners, or proprietor.
 */
router.put(
  '/:id/people',
  requireAuth,
  requireApplicationOwner,
  requireEditableApplication(true),
  validateBody(peopleSchema),
  async (req, res, next) => {
    try {
      const app = req.application!;
      const customer = await Customer.findOne({ applicationId: app._id });
      const rule = getConstitutionRule(customer?.constitutionType);

      if (req.body.people.length < rule.minPeople) {
        res.status(400).json({
          error: `${rule.label} requires at least ${rule.minPeople} ${rule.peopleLabel.toLowerCase()}.`,
        });
        return;
      }

      for (const person of req.body.people as Array<{ fullName: string; pan?: string }>) {
        const personPanErr = validateIndividualPan(person.pan);
        if (personPanErr) {
          res.status(400).json({ error: `${person.fullName}: ${personPanErr}` });
          return;
        }
      }

      await BusinessPerson.deleteMany({ applicationId: app._id, userId: req.user!.userId });
      const inserted = await BusinessPerson.insertMany(
        req.body.people.map((p: Record<string, unknown>) => ({
          ...p,
          applicationId: app._id,
          userId: req.user!.userId,
        }))
      );

      app.currentStep = Math.max(app.currentStep, 4);
      if (!app.completedSteps.includes(3)) app.completedSteps.push(3);
      await app.save();

      res.json({ people: inserted });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT /api/applications/:id/signatories
 * Step 4: Authorized signatories.
 */
router.put(
  '/:id/signatories',
  requireAuth,
  requireApplicationOwner,
  requireEditableApplication(true),
  validateBody(signatoriesSchema),
  async (req, res, next) => {
    try {
      const app = req.application!;
      const list = req.body.signatories as Array<{ isPrimaryDeclarationSignatory?: boolean }>;
      if (!list.some((s) => s.isPrimaryDeclarationSignatory)) {
        list[0].isPrimaryDeclarationSignatory = true;
      }

      await Signatory.deleteMany({ applicationId: app._id, userId: req.user!.userId });
      const inserted = await Signatory.insertMany(
        list.map((s) => ({
          ...s,
          applicationId: app._id,
          userId: req.user!.userId,
        }))
      );

      app.currentStep = Math.max(app.currentStep, 5);
      if (!app.completedSteps.includes(4)) app.completedSteps.push(4);
      await app.save();

      res.json({ signatories: inserted });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT /api/applications/:id/ownership
 * Step 5: Shareholding & beneficial ownership.
 */
router.put(
  '/:id/ownership',
  requireAuth,
  requireApplicationOwner,
  requireEditableApplication(true),
  validateBody(ownershipSchema),
  async (req, res, next) => {
    try {
      const app = req.application!;
      const customer = await Customer.findOne({ applicationId: app._id });
      const rule = getConstitutionRule(customer?.constitutionType);

      const list = req.body.ownerships as Array<{ ownershipPercentage: number }>;
      const total = Number(list.reduce((sum, item) => sum + Number(item.ownershipPercentage || 0), 0).toFixed(2));

      if (total > 100.01) {
        res.status(400).json({
          error: `Total ownership percentage (${total}%) cannot exceed 100%.`,
        });
        return;
      }

      if (rule.requiresOwnershipTotal100 && Math.abs(total - 100) > 0.01) {
        res.status(400).json({
          error: `Total ownership percentage for ${rule.label} must equal 100% (currently ${total}%).`,
        });
        return;
      }

      const rbiBoErr = validateRbiBeneficialOwnership(
        req.body.ownerships,
        customer?.constitutionType
      );
      if (rbiBoErr) {
        res.status(400).json({ error: rbiBoErr });
        return;
      }

      await Ownership.deleteMany({ applicationId: app._id, userId: req.user!.userId });
      const inserted = list.length
        ? await Ownership.insertMany(
            list.map((o) => ({
              ...o,
              applicationId: app._id,
              userId: req.user!.userId,
            }))
          )
        : [];

      app.currentStep = Math.max(app.currentStep, 6);
      if (!app.completedSteps.includes(5)) app.completedSteps.push(5);
      await app.save();

      res.json({ ownerships: inserted, ownershipTotal: total });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/applications/:id/review
 * Step 7: Consolidated server-side readiness and missing items check.
 */
router.get('/:id/review', requireAuth, requireApplicationOwner, async (req, res, next) => {
  try {
    const summary = await evaluateApplicationReadiness(req.application!._id);
    res.json(summary);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/applications/:id/submit
 * Step 8: Declaration consent + idempotent submission.
 */
router.post(
  '/:id/submit',
  requireAuth,
  requireApplicationOwner,
  validateBody(submitSchema),
  async (req, res, next) => {
    try {
      const app = req.application!;
      const idempotencyKey = String(req.headers['idempotency-key'] || '').trim();

      // Idempotent duplicate submission handling (PRD Section 4.9)
      if (app.status !== 'DRAFT') {
        if (idempotencyKey && app.idempotencyKey === idempotencyKey) {
          res.json({
            alreadySubmitted: true,
            application: {
              id: app._id,
              referenceNumber: app.referenceNumber,
              status: app.status,
              statusLabel: CUSTOMER_STATUS_LABELS[app.status].label,
              submittedAt: app.submittedAt,
            },
          });
          return;
        }
        res.status(409).json({
          error: `Application ${app.referenceNumber} has already been submitted.`,
        });
        return;
      }

      // Verify Google reCAPTCHA before final submission
      const captchaCheck = await verifyRecaptchaToken(req.body.recaptchaToken, req.ip);
      if (!captchaCheck.valid) {
        res.status(400).json({ error: captchaCheck.reason || 'Please complete the reCAPTCHA verification.' });
        return;
      }

      // Verify all required declaration checkboxes were accepted
      const requiredIds = DECLARATION_ITEMS.map((d) => d.id);
      const acceptedSet = new Set<string>(req.body.acceptedItemIds);
      if (!requiredIds.every((id) => acceptedSet.has(id))) {
        res.status(400).json({ error: 'All mandatory declarations must be accepted before submission.' });
        return;
      }

      // Full server-side completeness check
      const review = await evaluateApplicationReadiness(app._id);
      if (!review.readyToSubmit) {
        res.status(400).json({
          error: 'Application is incomplete. Please resolve the outstanding items before submitting.',
          details: review,
        });
        return;
      }

      const now = new Date();

      await Consent.create({
        applicationId: app._id,
        userId: req.user!.userId,
        declarationVersion: DECLARATION_VERSION,
        acceptedItemIds: requiredIds,
        signatoryName: req.body.signatoryName,
        signatoryDesignation: req.body.signatoryDesignation || undefined,
        acceptedAt: now,
        ipAddress: req.ip,
        userAgent: req.get('user-agent')?.slice(0, 300),
      });

      app.status = 'SUBMITTED';
      app.submittedAt = now;
      app.currentStep = 8;
      app.completedSteps = [1, 2, 3, 4, 5, 6, 7, 8];
      if (idempotencyKey) {
        app.idempotencyKey = idempotencyKey;
      }
      app.statusHistory.push({
        status: 'SUBMITTED',
        label: CUSTOMER_STATUS_LABELS.SUBMITTED.label,
        message: 'Application submitted successfully with customer declarations.',
        occurredAt: now,
      });
      await app.save();

      await Promise.all([
        dispatchNotification({
          userId: req.user!.userId,
          applicationId: app._id,
          channel: 'EMAIL',
          eventType: 'APPLICATION_SUBMITTED',
          recipient: req.user!.email,
          subject: `Application Received — ${app.referenceNumber}`,
          bodyPreview: `Thank you. Your business onboarding application (${app.referenceNumber}) has been received and will be reviewed shortly.`,
        }),
        dispatchNotification({
          userId: req.user!.userId,
          applicationId: app._id,
          channel: 'SMS',
          eventType: 'APPLICATION_SUBMITTED',
          recipient: req.user!.mobile,
          subject: `Application ${app.referenceNumber} Submitted`,
          bodyPreview: `Your business onboarding application ${app.referenceNumber} has been submitted.`,
        }),
      ]);

      res.json({
        application: {
          id: app._id,
          referenceNumber: app.referenceNumber,
          status: app.status,
          statusLabel: CUSTOMER_STATUS_LABELS.SUBMITTED.label,
          submittedAt: app.submittedAt,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
