import mongoose, { Schema, Types, Document as MongooseDocument } from 'mongoose';

export interface IOwnership extends MongooseDocument {
  applicationId: Types.ObjectId;
  userId: Types.ObjectId;
  ownerName: string;
  ownerType: 'INDIVIDUAL' | 'ENTITY';
  ownershipPercentage: number;
  isBeneficialOwner: boolean;
  panOrId?: string;
  nationality?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ownershipSchema = new Schema<IOwnership>(
  {
    applicationId: { type: Schema.Types.ObjectId, ref: 'Application', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    ownerName: { type: String, required: true, trim: true, maxlength: 160 },
    ownerType: { type: String, enum: ['INDIVIDUAL', 'ENTITY'], default: 'INDIVIDUAL' },
    ownershipPercentage: { type: Number, required: true, min: 0.01, max: 100 },
    isBeneficialOwner: { type: Boolean, default: false },
    panOrId: { type: String, uppercase: true, trim: true, maxlength: 30 },
    nationality: { type: String, trim: true, default: 'Indian', maxlength: 60 },
  },
  { timestamps: true, collection: 'ownerships' }
);

export const Ownership = mongoose.model<IOwnership>('Ownership', ownershipSchema);
