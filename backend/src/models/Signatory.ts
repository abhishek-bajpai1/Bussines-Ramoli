import mongoose, { Schema, Types, Document as MongooseDocument } from 'mongoose';

export interface ISignatory extends MongooseDocument {
  applicationId: Types.ObjectId;
  userId: Types.ObjectId;
  fullName: string;
  designation: string;
  email: string;
  mobile: string;
  pan?: string;
  authorizationType: 'BOARD_RESOLUTION' | 'POWER_OF_ATTORNEY' | 'PARTNERSHIP_AUTHORIZATION' | 'PROPRIETOR_SELF' | 'TRUST_RESOLUTION';
  isPrimaryDeclarationSignatory: boolean;
  authorizationDocumentId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const signatorySchema = new Schema<ISignatory>(
  {
    applicationId: { type: Schema.Types.ObjectId, ref: 'Application', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    fullName: { type: String, required: true, trim: true, maxlength: 150 },
    designation: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, lowercase: true, trim: true },
    mobile: { type: String, required: true, trim: true },
    pan: { type: String, uppercase: true, trim: true, maxlength: 10 },
    authorizationType: {
      type: String,
      enum: ['BOARD_RESOLUTION', 'POWER_OF_ATTORNEY', 'PARTNERSHIP_AUTHORIZATION', 'PROPRIETOR_SELF', 'TRUST_RESOLUTION'],
      default: 'BOARD_RESOLUTION',
    },
    isPrimaryDeclarationSignatory: { type: Boolean, default: false },
    authorizationDocumentId: { type: Schema.Types.ObjectId, ref: 'OnboardingDocument' },
  },
  { timestamps: true, collection: 'signatories' }
);

export const Signatory = mongoose.model<ISignatory>('Signatory', signatorySchema);
