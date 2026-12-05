import mongoose, { Schema, Document as MongooseDocument } from 'mongoose';

export interface IRateLimitEntry extends MongooseDocument {
  key: string;
  totalHits: number;
  resetTime: Date;
}

const rateLimitSchema = new Schema<IRateLimitEntry>(
  {
    key: { type: String, required: true, unique: true, index: true },
    totalHits: { type: Number, required: true, default: 1 },
    resetTime: { type: Date, required: true },
  },
  { collection: 'rate_limits' }
);

// Automatically expire entries once their rate-limit window closes
rateLimitSchema.index({ resetTime: 1 }, { expireAfterSeconds: 0 });

export const RateLimitEntry = mongoose.model<IRateLimitEntry>('RateLimitEntry', rateLimitSchema);
