import mongoose, { Schema, Types, Document as MongooseDocument } from 'mongoose';
import { ConstitutionType } from '../config/constitutionRules';

export interface IAddress {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pinCode: string;
  country: string;
}

export interface ICustomer extends MongooseDocument {
  applicationId: Types.ObjectId;
  userId: Types.ObjectId;
  legalName?: string;
  tradeName?: string;
  constitutionType?: ConstitutionType;
  pan?: string;
  gstin?: string;
  cin?: string;
  llpin?: string;
  incorporationDate?: string;
  businessActivity?: string;
  industry?: string;
  turnoverBand?: string;
  employeeCount?: number;
  website?: string;
  registeredAddress?: IAddress;
  communicationSameAsRegistered: boolean;
  communicationAddress?: IAddress;
  hasDifferentOperatingAddress: boolean;
  operatingAddress?: IAddress;
  createdAt: Date;
  updatedAt: Date;
}

const addressSchema = new Schema<IAddress>(
  {
    line1: { type: String, trim: true, maxlength: 200 },
    line2: { type: String, trim: true, maxlength: 200 },
    city: { type: String, trim: true, maxlength: 100 },
    state: { type: String, trim: true, maxlength: 100 },
    pinCode: { type: String, trim: true, maxlength: 10 },
    country: { type: String, trim: true, default: 'India', maxlength: 60 },
  },
  { _id: false }
);

const customerSchema = new Schema<ICustomer>(
  {
    applicationId: { type: Schema.Types.ObjectId, ref: 'Application', required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    legalName: { type: String, trim: true, maxlength: 200 },
    tradeName: { type: String, trim: true, maxlength: 200 },
    constitutionType: {
      type: String,
      enum: ['PROPRIETORSHIP', 'PARTNERSHIP', 'LLP', 'PRIVATE_LIMITED', 'PUBLIC_LIMITED', 'TRUST', 'SOCIETY', 'OTHER'],
    },
    pan: { type: String, uppercase: true, trim: true, maxlength: 10 },
    gstin: { type: String, uppercase: true, trim: true, maxlength: 15 },
    cin: { type: String, uppercase: true, trim: true, maxlength: 21 },
    llpin: { type: String, uppercase: true, trim: true, maxlength: 10 },
    incorporationDate: { type: String, trim: true },
    businessActivity: { type: String, trim: true, maxlength: 300 },
    industry: { type: String, trim: true, maxlength: 120 },
    turnoverBand: { type: String, trim: true, maxlength: 80 },
    employeeCount: { type: Number, min: 0 },
    website: { type: String, trim: true, maxlength: 200 },
    registeredAddress: { type: addressSchema },
    communicationSameAsRegistered: { type: Boolean, default: true },
    communicationAddress: { type: addressSchema },
    hasDifferentOperatingAddress: { type: Boolean, default: false },
    operatingAddress: { type: addressSchema },
  },
  { timestamps: true, collection: 'customers' }
);

export const Customer = mongoose.model<ICustomer>('Customer', customerSchema);
