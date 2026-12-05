import mongoose, { Schema, Types, Document as MongooseDocument } from 'mongoose';

export interface IBusinessPerson extends MongooseDocument {
  applicationId: Types.ObjectId;
  userId: Types.ObjectId;
  fullName: string;
  designation: string;
  roleType: 'DIRECTOR' | 'PROMOTER' | 'PARTNER' | 'PROPRIETOR' | 'TRUSTEE' | 'MEMBER';
  dateOfBirth?: string;
  pan?: string;
  dinOrDpin?: string;
  email: string;
  mobile: string;
  ownershipPercentage?: number;
  residentialAddress?: string;
  createdAt: Date;
  updatedAt: Date;
}

const businessPersonSchema = new Schema<IBusinessPerson>(
  {
    applicationId: { type: Schema.Types.ObjectId, ref: 'Application', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    fullName: { type: String, required: true, trim: true, maxlength: 150 },
    designation: { type: String, required: true, trim: true, maxlength: 100 },
    roleType: {
      type: String,
      enum: ['DIRECTOR', 'PROMOTER', 'PARTNER', 'PROPRIETOR', 'TRUSTEE', 'MEMBER'],
      default: 'DIRECTOR',
    },
    dateOfBirth: { type: String, trim: true },
    pan: { type: String, uppercase: true, trim: true, maxlength: 10 },
    dinOrDpin: { type: String, uppercase: true, trim: true, maxlength: 20 },
    email: { type: String, required: true, lowercase: true, trim: true },
    mobile: { type: String, required: true, trim: true },
    ownershipPercentage: { type: Number, min: 0, max: 100 },
    residentialAddress: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true, collection: 'business_people' }
);

export const BusinessPerson = mongoose.model<IBusinessPerson>('BusinessPerson', businessPersonSchema);
