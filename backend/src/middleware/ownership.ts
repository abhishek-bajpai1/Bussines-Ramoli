import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { Application, IApplication } from '../models/Application';

declare global {
  namespace Express {
    interface Request {
      application?: IApplication;
    }
  }
}

/**
 * Enforces strict customer-level tenant isolation:
 * A customer can ONLY access applications whose userId matches their authenticated identity.
 */
export async function requireApplicationOwner(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const appId = String(req.params.id || '');
    if (!appId || !mongoose.Types.ObjectId.isValid(appId)) {
      res.status(404).json({ error: 'Application not found.' });
      return;
    }

    const application = await Application.findOne({
      _id: appId,
      userId: req.user!.userId,
    });

    if (!application) {
      res.status(404).json({ error: 'Application not found.' });
      return;
    }

    req.application = application;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Ensures the application is still editable (DRAFT, or ACTION_REQUIRED for targeted resubmission).
 */
export function requireEditableApplication(allowActionRequired = false) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const app = req.application;
    if (!app) {
      res.status(404).json({ error: 'Application not found.' });
      return;
    }

    const allowed = allowActionRequired ? ['DRAFT', 'ACTION_REQUIRED'] : ['DRAFT'];
    if (!allowed.includes(app.status)) {
      res.status(409).json({
        error: `This application cannot be modified while in "${app.status}" status.`,
      });
      return;
    }

    next();
  };
}
