import mongoose, { Schema, Types, Document as MongooseDocument } from 'mongoose';

export interface IConsent extends MongooseDocument {
  applicationId: Types.ObjectId;
  userId: Types.ObjectId;
  declarationVersion: string;
  acceptedItemIds: string[];
  signatoryName: string;
  signatoryDesignation?: string;
  acceptedAt: Date;
  ipAddress?: string;
  userAgent?: string;
  createdAt: Date;
}

const consentSchema = new Schema<IConsent>(
  {
    applicationId: { type: Schema.Types.ObjectId, ref: 'Application', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    declarationVersion: { type: String, required: true },
    acceptedItemIds: { type: [String], required: true },
    signatoryName: { type: String, required: true, trim: true, maxlength: 150 },
    signatoryDesignation: { type: String, trim: true, maxlength: 100 },
    acceptedAt: { type: Date, default: Date.now },
    ipAddress: { type: String, maxlength: 80 },
    userAgent: { type: String, maxlength: 300 },
  },
  { timestamps: true, collection: 'consents' }
);

export const Consent = mongoose.model<IConsent>('Consent', consentSchema);
