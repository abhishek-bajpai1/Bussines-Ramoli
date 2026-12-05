import mongoose, { Schema, Types, Document as MongooseDocument } from 'mongoose';

export interface ICustomerRequest extends MongooseDocument {
  applicationId: Types.ObjectId;
  userId: Types.ObjectId;
  title: string;
  description: string;
  requestType: 'DOCUMENT' | 'INFO_CORRECTION';
  targetDocumentCategory?: string;
  status: 'OPEN' | 'RESPONDED' | 'RESOLVED';
  customerResponse?: string;
  respondedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const customerRequestSchema = new Schema<ICustomerRequest>(
  {
    applicationId: { type: Schema.Types.ObjectId, ref: 'Application', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 1000 },
    requestType: { type: String, enum: ['DOCUMENT', 'INFO_CORRECTION'], required: true },
    targetDocumentCategory: { type: String, trim: true },
    status: { type: String, enum: ['OPEN', 'RESPONDED', 'RESOLVED'], default: 'OPEN' },
    customerResponse: { type: String, trim: true, maxlength: 2000 },
    respondedAt: { type: Date },
  },
  { timestamps: true, collection: 'customer_requests' }
);

export const CustomerRequest = mongoose.model<ICustomerRequest>('CustomerRequest', customerRequestSchema);
