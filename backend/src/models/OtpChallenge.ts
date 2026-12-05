import mongoose, { Schema, Document as MongooseDocument } from 'mongoose';

export type OtpChannel = 'EMAIL' | 'MOBILE';
export type OtpPurpose = 'AUTH' | 'RECOVERY';

export interface IOtpChallenge extends MongooseDocument {
  channel: OtpChannel;
  target: string;
  purpose: OtpPurpose;
  codeHash: string;
  attempts: number;
  verified: boolean;
  expiresAt: Date;
  createdAt: Date;
}

const otpChallengeSchema = new Schema<IOtpChallenge>(
  {
    channel: { type: String, enum: ['EMAIL', 'MOBILE'], required: true },
    target: { type: String, required: true, index: true },
    purpose: { type: String, enum: ['AUTH', 'RECOVERY'], required: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    verified: { type: Boolean, default: false },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, collection: 'otp_challenges' }
);

otpChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
otpChallengeSchema.index({ target: 1, channel: 1, purpose: 1, createdAt: -1 });

export const OtpChallenge = mongoose.model<IOtpChallenge>('OtpChallenge', otpChallengeSchema);
