import mongoose, { Schema, Types, Document as MongooseDocument } from 'mongoose';

export interface INotification extends MongooseDocument {
  userId: Types.ObjectId;
  applicationId?: Types.ObjectId;
  channel: 'EMAIL' | 'SMS';
  eventType: 'OTP' | 'APPLICATION_SUBMITTED' | 'ACTION_REQUIRED' | 'STATUS_CHANGED' | 'RESUBMISSION_RECEIVED';
  recipient: string;
  subject: string;
  bodyPreview: string;
  status: 'SENT' | 'LOGGED_DEV' | 'FAILED';
  sentAt: Date;
  createdAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    applicationId: { type: Schema.Types.ObjectId, ref: 'Application', index: true },
    channel: { type: String, enum: ['EMAIL', 'SMS'], required: true },
    eventType: {
      type: String,
      enum: ['OTP', 'APPLICATION_SUBMITTED', 'ACTION_REQUIRED', 'STATUS_CHANGED', 'RESUBMISSION_RECEIVED'],
      required: true,
    },
    recipient: { type: String, required: true },
    subject: { type: String, required: true, maxlength: 200 },
    bodyPreview: { type: String, required: true, maxlength: 500 },
    status: { type: String, enum: ['SENT', 'LOGGED_DEV', 'FAILED'], default: 'LOGGED_DEV' },
    sentAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: 'notifications' }
);

export const Notification = mongoose.model<INotification>('Notification', notificationSchema);
