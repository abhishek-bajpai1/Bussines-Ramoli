import mongoose, { Schema, Types, Document as MongooseDocument } from 'mongoose';

export type CustomerVisibleStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'ACTION_REQUIRED'
  | 'ON_HOLD'
  | 'APPROVED'
  | 'REJECTED'
  | 'COMPLETED';

export const CUSTOMER_STATUS_LABELS: Record<CustomerVisibleStatus, { label: string; description: string }> = {
  DRAFT: {
    label: 'Draft',
    description: 'Your application has been started and saved. Complete all sections to submit.',
  },
  SUBMITTED: {
    label: 'Submitted',
    description: 'Your application has been received and queued for review.',
  },
  UNDER_REVIEW: {
    label: 'Under review',
    description: 'Our onboarding team is currently reviewing your details and supporting documents.',
  },
  ACTION_REQUIRED: {
    label: 'Action required',
    description: 'Additional information or document updates are needed from you to proceed.',
  },
  ON_HOLD: {
    label: 'On hold',
    description: 'Your application is temporarily paused. Please check the message below.',
  },
  APPROVED: {
    label: 'Approved',
    description: 'Your business onboarding application has been approved.',
  },
  REJECTED: {
    label: 'Rejected',
    description: 'Your application could not be approved at this time.',
  },
  COMPLETED: {
    label: 'Completed',
    description: 'Your onboarding process is complete.',
  },
};

export interface IStatusHistoryEntry {
  status: CustomerVisibleStatus;
  label: string;
  message: string;
  occurredAt: Date;
}

export interface IApplication extends MongooseDocument {
  referenceNumber: string;
  userId: Types.ObjectId;
  status: CustomerVisibleStatus;
  statusMessage?: string;
  currentStep: number;
  completedSteps: number[];
  idempotencyKey?: string;
  submittedAt?: Date;
  statusHistory: IStatusHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const statusHistorySchema = new Schema<IStatusHistoryEntry>(
  {
    status: {
      type: String,
      enum: Object.keys(CUSTOMER_STATUS_LABELS),
      required: true,
    },
    label: { type: String, required: true },
    message: { type: String, required: true },
    occurredAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const applicationSchema = new Schema<IApplication>(
  {
    referenceNumber: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: {
      type: String,
      enum: Object.keys(CUSTOMER_STATUS_LABELS),
      default: 'DRAFT',
      index: true,
    },
    statusMessage: { type: String, trim: true, maxlength: 500 },
    currentStep: { type: Number, default: 1, min: 1, max: 8 },
    completedSteps: { type: [Number], default: [] },
    idempotencyKey: { type: String, sparse: true, unique: true },
    submittedAt: { type: Date },
    statusHistory: { type: [statusHistorySchema], default: [] },
  },
  { timestamps: true, collection: 'applications' }
);

applicationSchema.index({ userId: 1, updatedAt: -1 });

export const Application = mongoose.model<IApplication>('Application', applicationSchema);
