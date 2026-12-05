import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import mongoose from 'mongoose';
import { requireAuth } from '../middleware/auth';
import { requireApplicationOwner, requireEditableApplication } from '../middleware/ownership';
import { uploadLimiter } from '../middleware/rateLimit';
import { Customer } from '../models/Customer';
import { OnboardingDocument } from '../models/Document';
import { getConstitutionRule } from '../config/constitutionRules';
import { verifyDocumentIntegrity } from '../utils/documentIntegrity';
import {
  deleteProtectedAsset,
  generateSignedAssetAccessUrl,
  readLocalVaultFile,
  uploadProtectedAsset,
  verifyLocalVaultToken,
} from '../services/cloudinary.service';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max
    files: 1,
  },
});

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png']);
void ALLOWED_EXTENSIONS;

/**
 * GET /api/applications/:id/documents
 * Returns constitution-specific document checklist merged with customer's active uploads.
 */
router.get('/:id/documents', requireAuth, requireApplicationOwner, async (req, res, next) => {
  try {
    const app = req.application!;
    const [customer, activeDocs] = await Promise.all([
      Customer.findOne({ applicationId: app._id }),
      OnboardingDocument.find({
        applicationId: app._id,
        userId: req.user!.userId,
        customerStatus: { $ne: 'REPLACED' },
      }).sort({ uploadedAt: -1 }),
    ]);

    const rule = getConstitutionRule(customer?.constitutionType);
    const docsByCategory = new Map(activeDocs.map((d) => [d.categoryCode, d]));

    const checklist = rule.documents.map((reqDoc) => {
      const uploaded = docsByCategory.get(reqDoc.categoryCode);
      return {
        ...reqDoc,
        uploadedDocument: uploaded
          ? {
              id: uploaded._id,
              categoryCode: uploaded.categoryCode,
              categoryLabel: uploaded.categoryLabel,
              originalFilename: uploaded.originalFilename,
              mimeType: uploaded.mimeType,
              sizeBytes: uploaded.sizeBytes,
              version: uploaded.version,
              customerStatus: uploaded.customerStatus,
              resubmissionInstruction: uploaded.resubmissionInstruction,
              uploadedAt: uploaded.uploadedAt,
            }
          : null,
      };
    });

    res.json({
      constitutionType: customer?.constitutionType || null,
      constitutionLabel: rule.label,
      checklist,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/applications/:id/documents
 * Validates extension + actual file magic bytes, uploads privately to Cloudinary (or local dev vault),
 * and versions any previously uploaded document in the same category.
 */
router.post(
  '/:id/documents',
  requireAuth,
  uploadLimiter,
  requireApplicationOwner,
  requireEditableApplication(true),
  upload.single('file'),
  async (req, res, next) => {
    try {
      const app = req.application!;
      const file = req.file;
      const categoryCode = String(req.body.categoryCode || '').trim().toUpperCase();

      if (!file) {
        res.status(400).json({ error: 'Please select a file to upload.' });
        return;
      }
      if (!categoryCode) {
        res.status(400).json({ error: 'Document category is required.' });
        return;
      }

      const integrity = verifyDocumentIntegrity(file.buffer, file.originalname);
      if (!integrity.valid || !integrity.detected || !integrity.sha256Hash) {
        res.status(400).json({
          error:
            integrity.reason ||
            'Document integrity verification failed. Please upload an original, clear PDF, JPG, or PNG.',
        });
        return;
      }
      const detected = integrity.detected;

      // Anti-fake check: reject uploading the identical file across two different KYC categories
      const duplicateInOtherCategory = await OnboardingDocument.findOne({
        applicationId: app._id,
        userId: req.user!.userId,
        sha256Hash: integrity.sha256Hash,
        categoryCode: { $ne: categoryCode },
        customerStatus: { $ne: 'REPLACED' },
      });

      if (duplicateInOtherCategory) {
        res.status(400).json({
          error: `Duplicate document rejected: this exact file is already uploaded under "${duplicateInOtherCategory.categoryLabel}". Each RBI KYC category requires its own genuine document.`,
        });
        return;
      }

      const customer = await Customer.findOne({ applicationId: app._id });
      const rule = getConstitutionRule(customer?.constitutionType);
      const matchedCategory = rule.documents.find((d) => d.categoryCode === categoryCode);
      const categoryLabel = matchedCategory?.label || categoryCode.replace(/_/g, ' ');

      // Upload to Cloudinary (authenticated) or local dev vault
      const uploadedAsset = await uploadProtectedAsset({
        buffer: file.buffer,
        applicationReference: app.referenceNumber,
        categoryCode,
        extension: detected.extension,
        mimeType: detected.mimeType,
      });

      // Mark any previous active document in this category as REPLACED
      const previous = await OnboardingDocument.findOne({
        applicationId: app._id,
        userId: req.user!.userId,
        categoryCode,
        customerStatus: { $ne: 'REPLACED' },
      }).sort({ version: -1 });

      let nextVersion = 1;
      if (previous) {
        nextVersion = previous.version + 1;
        previous.customerStatus = 'REPLACED';
        previous.auditTrail.push({
          action: 'REPLACED',
          actorUserId: new mongoose.Types.ObjectId(req.user!.userId),
          occurredAt: new Date(),
          metadata: `Replaced by version ${nextVersion}`,
        });
        await previous.save();
      }

      const doc = await OnboardingDocument.create({
        applicationId: app._id,
        applicationReference: app.referenceNumber,
        userId: req.user!.userId,
        categoryCode,
        categoryLabel,
        originalFilename: file.originalname,
        mimeType: detected.mimeType,
        sizeBytes: file.size,
        storageProvider: uploadedAsset.storageProvider,
        cloudinaryAssetId: uploadedAsset.cloudinaryAssetId,
        cloudinaryPublicId: uploadedAsset.cloudinaryPublicId,
        cloudinaryResourceType: uploadedAsset.cloudinaryResourceType,
        version: nextVersion,
        sha256Hash: integrity.sha256Hash,
        integrityVerified: true,
        customerStatus: 'UPLOADED',
        uploadedAt: new Date(),
        auditTrail: [
          {
            action: 'UPLOADED',
            actorUserId: new mongoose.Types.ObjectId(req.user!.userId),
            occurredAt: new Date(),
            metadata: `Uploaded version ${nextVersion} (${detected.mimeType})`,
          },
        ],
      });

      res.status(201).json({
        document: {
          id: doc._id,
          categoryCode: doc.categoryCode,
          categoryLabel: doc.categoryLabel,
          originalFilename: doc.originalFilename,
          mimeType: doc.mimeType,
          sizeBytes: doc.sizeBytes,
          version: doc.version,
          customerStatus: doc.customerStatus,
          uploadedAt: doc.uploadedAt,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/applications/:id/documents/:docId/access
 * Returns a short-lived signed URL for viewing/downloading a customer's own document.
 */
router.get('/:id/documents/:docId/access', requireAuth, requireApplicationOwner, async (req, res, next) => {
  try {
    const docId = String(req.params.docId || '');
    if (!mongoose.Types.ObjectId.isValid(docId)) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const doc = await OnboardingDocument.findOne({
      _id: docId,
      applicationId: req.application!._id,
      userId: req.user!.userId,
    });

    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    doc.auditTrail.push({
      action: 'ACCESSED',
      actorUserId: new mongoose.Types.ObjectId(req.user!.userId),
      occurredAt: new Date(),
    });
    await doc.save();

    const apiBaseUrl = `${req.protocol}://${req.get('host')}`;
    const signed = generateSignedAssetAccessUrl({
      storageProvider: doc.storageProvider,
      cloudinaryPublicId: doc.cloudinaryPublicId,
      cloudinaryResourceType: doc.cloudinaryResourceType,
      documentId: String(doc._id),
      applicationId: String(req.application!._id),
      apiBaseUrl,
      ttlSeconds: 300,
    });

    res.json({
      url: signed.url,
      expiresAt: signed.expiresAt,
      mimeType: doc.mimeType,
      originalFilename: doc.originalFilename,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/applications/:id/documents/:docId/raw
 * Serves local dev vault files ONLY when authenticated + valid HMAC short-lived signature.
 */
router.get('/:id/documents/:docId/raw', requireAuth, requireApplicationOwner, async (req, res, next) => {
  try {
    const docId = String(req.params.docId || '');
    const exp = Number(req.query.exp || 0);
    const sig = String(req.query.sig || '');

    if (!verifyLocalVaultToken(docId, exp, sig)) {
      res.status(403).json({ error: 'Access link expired or invalid. Please request a fresh preview.' });
      return;
    }

    const doc = await OnboardingDocument.findOne({
      _id: docId,
      applicationId: req.application!._id,
      userId: req.user!.userId,
      storageProvider: 'local',
    });

    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const fileBuffer = await readLocalVaultFile(doc.cloudinaryPublicId);
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(doc.originalFilename)}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(fileBuffer);
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/applications/:id/documents/:docId
 * Allows customer to remove a document before submission.
 */
router.delete(
  '/:id/documents/:docId',
  requireAuth,
  requireApplicationOwner,
  requireEditableApplication(false),
  async (req, res, next) => {
    try {
      const docId = String(req.params.docId || '');
      if (!mongoose.Types.ObjectId.isValid(docId)) {
        res.status(404).json({ error: 'Document not found.' });
        return;
      }

      const doc = await OnboardingDocument.findOneAndDelete({
        _id: docId,
        applicationId: req.application!._id,
        userId: req.user!.userId,
      });

      if (!doc) {
        res.status(404).json({ error: 'Document not found.' });
        return;
      }

      await deleteProtectedAsset({
        storageProvider: doc.storageProvider,
        cloudinaryPublicId: doc.cloudinaryPublicId,
        cloudinaryResourceType: doc.cloudinaryResourceType,
      });

      res.json({ message: 'Document removed.' });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
