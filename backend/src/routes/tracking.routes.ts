import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { requireAuth } from '../middleware/auth';
import { requireApplicationOwner } from '../middleware/ownership';
import { validateBody } from '../middleware/validate';
import { CUSTOMER_STATUS_LABELS } from '../models/Application';
import { Customer } from '../models/Customer';
import { CustomerRequest } from '../models/CustomerRequest';
import { Notification } from '../models/Notification';
import { Consent } from '../models/Consent';
import { dispatchNotification } from '../services/notification.service';

const router = Router();

const respondSchema = z.object({
  customerResponse: z.string().trim().min(5, 'Please provide details of your update or response.').max(2000),
});

/**
 * GET /api/applications/:id/tracking
 * Customer-visible tracking view: strictly exposes customer-facing statuses, timeline, and open requests.
 */
router.get('/:id/tracking', requireAuth, requireApplicationOwner, async (req, res, next) => {
  try {
    const app = req.application!;
    const [customer, requests, notifications, latestConsent] = await Promise.all([
      Customer.findOne({ applicationId: app._id }).select('legalName tradeName constitutionType'),
      CustomerRequest.find({ applicationId: app._id, userId: req.user!.userId }).sort({ createdAt: -1 }),
      Notification.find({ applicationId: app._id, userId: req.user!.userId })
        .sort({ sentAt: -1 })
        .limit(20)
        .select('channel eventType subject bodyPreview sentAt'),
      Consent.findOne({ applicationId: app._id, userId: req.user!.userId }).sort({ acceptedAt: -1 }),
    ]);

    const statusMeta = CUSTOMER_STATUS_LABELS[app.status];

    res.json({
      application: {
        id: app._id,
        referenceNumber: app.referenceNumber,
        status: app.status,
        statusLabel: statusMeta.label,
        statusDescription: app.statusMessage || statusMeta.description,
        submittedAt: app.submittedAt,
        createdAt: app.createdAt,
        updatedAt: app.updatedAt,
        businessName: customer?.legalName || 'Untitled Business Application',
        constitutionType: customer?.constitutionType || null,
        statusHistory: app.statusHistory,
      },
      consent: latestConsent
        ? {
            declarationVersion: latestConsent.declarationVersion,
            signatoryName: latestConsent.signatoryName,
            acceptedAt: latestConsent.acceptedAt,
          }
        : null,
      requests: requests.map((r) => ({
        id: r._id,
        title: r.title,
        description: r.description,
        requestType: r.requestType,
        targetDocumentCategory: r.targetDocumentCategory,
        status: r.status,
        customerResponse: r.customerResponse,
        respondedAt: r.respondedAt,
        createdAt: r.createdAt,
      })),
      notifications,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/applications/:id/requests/:reqId/respond
 * Allows customer to respond to an Action Required request.
 */
router.post(
  '/:id/requests/:reqId/respond',
  requireAuth,
  requireApplicationOwner,
  validateBody(respondSchema),
  async (req, res, next) => {
    try {
      const app = req.application!;
      const reqId = String(req.params.reqId || '');

      if (!mongoose.Types.ObjectId.isValid(reqId)) {
        res.status(404).json({ error: 'Action request not found.' });
        return;
      }

      const customerReq = await CustomerRequest.findOne({
        _id: reqId,
        applicationId: app._id,
        userId: req.user!.userId,
      });

      if (!customerReq) {
        res.status(404).json({ error: 'Action request not found.' });
        return;
      }

      customerReq.customerResponse = req.body.customerResponse;
      customerReq.status = 'RESPONDED';
      customerReq.respondedAt = new Date();
      await customerReq.save();

      // If all open requests are now responded to, move application back to UNDER_REVIEW
      const remainingOpen = await CustomerRequest.countDocuments({
        applicationId: app._id,
        status: 'OPEN',
      });

      if (app.status === 'ACTION_REQUIRED' && remainingOpen === 0) {
        app.status = 'UNDER_REVIEW';
        app.statusHistory.push({
          status: 'UNDER_REVIEW',
          label: CUSTOMER_STATUS_LABELS.UNDER_REVIEW.label,
          message: 'Your response has been received. Your application is back under review.',
          occurredAt: new Date(),
        });
        await app.save();

        await dispatchNotification({
          userId: req.user!.userId,
          applicationId: app._id,
          channel: 'EMAIL',
          eventType: 'RESUBMISSION_RECEIVED',
          recipient: req.user!.email,
          subject: `Update received for application ${app.referenceNumber}`,
          bodyPreview: `We have received your response for application ${app.referenceNumber}. It is now under review.`,
        });
      }

      res.json({
        request: {
          id: customerReq._id,
          status: customerReq.status,
          customerResponse: customerReq.customerResponse,
          respondedAt: customerReq.respondedAt,
        },
        applicationStatus: app.status,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
