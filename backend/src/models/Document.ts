import mongoose, { Schema, Types, Document as MongooseDocument } from 'mongoose';

export type CustomerDocumentStatus = 'UPLOADED' | 'ACCEPTED' | 'ACTION_REQUIRED' | 'REPLACED';

export interface IDocumentAuditEvent {
  action: 'UPLOADED' | 'REPLACED' | 'ACCESSED' | 'DELETED';
  actorUserId: Types.ObjectId;
  occurredAt: Date;
  metadata?: string;
}

export interface IOnboardingDocument extends MongooseDocument {
  applicationId: Types.ObjectId;
  applicationReference: string;
  userId: Types.ObjectId;
  categoryCode: string;
  categoryLabel: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  storageProvider: 'cloudinary' | 'local';
  cloudinaryAssetId?: string;
  cloudinaryPublicId: string;
  cloudinaryResourceType: 'image' | 'raw' | 'auto';
  version: number;
  sha256Hash?: string;
  integrityVerified: boolean;
  customerStatus: CustomerDocumentStatus;
  resubmissionInstruction?: string;
  uploadedAt: Date;
  auditTrail: IDocumentAuditEvent[];
  createdAt: Date;
  updatedAt: Date;
}

const auditEventSchema = new Schema<IDocumentAuditEvent>(
  {
    action: { type: String, enum: ['UPLOADED', 'REPLACED', 'ACCESSED', 'DELETED'], required: true },
    actorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    occurredAt: { type: Date, default: Date.now },
    metadata: { type: String, maxlength: 200 },
  },
  { _id: false }
);

const documentSchema = new Schema<IOnboardingDocument>(
  {
    applicationId: { type: Schema.Types.ObjectId, ref: 'Application', required: true, index: true },
    applicationReference: { type: String, required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    categoryCode: { type: String, required: true, trim: true, index: true },
    categoryLabel: { type: String, required: true, trim: true },
    originalFilename: { type: String, required: true, trim: true, maxlength: 255 },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    storageProvider: { type: String, enum: ['cloudinary', 'local'], required: true },
    cloudinaryAssetId: { type: String },
    cloudinaryPublicId: { type: String, required: true },
    cloudinaryResourceType: { type: String, enum: ['image', 'raw', 'auto'], default: 'image' },
    version: { type: Number, default: 1 },
    sha256Hash: { type: String, index: true },
    integrityVerified: { type: Boolean, default: true },
    customerStatus: {
      type: String,
      enum: ['UPLOADED', 'ACCEPTED', 'ACTION_REQUIRED', 'REPLACED'],
      default: 'UPLOADED',
    },
    resubmissionInstruction: { type: String, trim: true, maxlength: 500 },
    uploadedAt: { type: Date, default: Date.now },
    auditTrail: { type: [auditEventSchema], default: [] },
  },
  { timestamps: true, collection: 'documents' }
);

documentSchema.index({ applicationId: 1, categoryCode: 1, version: -1 });

export const OnboardingDocument = mongoose.model<IOnboardingDocument>('OnboardingDocument', documentSchema);
