import crypto from 'crypto';
import { OtpChallenge, OtpChannel, OtpPurpose } from '../models/OtpChallenge';
import { env } from '../config/env';

const MAX_ATTEMPTS = 5;

function hashOtp(code: string, target: string): string {
  return crypto
    .createHash('sha256')
    .update(`${code}:${target.toLowerCase()}:${env.jwtSecret}`)
    .digest('hex');
}

export async function createOtpChallenge(
  channel: OtpChannel,
  target: string,
  purpose: OtpPurpose
): Promise<{ code: string; expiresAt: Date }> {
  const normalizedTarget = target.trim().toLowerCase();
  const code = String(crypto.randomInt(100000, 1000000));
  const expiresAt = new Date(Date.now() + env.otpTtlMinutes * 60 * 1000);

  await OtpChallenge.create({
    channel,
    target: normalizedTarget,
    purpose,
    codeHash: hashOtp(code, normalizedTarget),
    expiresAt,
  });

  if (env.isDev) {
    console.log(`[otp:${channel}] (${purpose}) target=${normalizedTarget} code=${code}`);
  }

  return { code, expiresAt };
}

export async function verifyOtpChallenge(
  channel: OtpChannel,
  target: string,
  purpose: OtpPurpose,
  code: string
): Promise<{ valid: boolean; reason?: string }> {
  const normalizedTarget = target.trim().toLowerCase();
  const challenge = await OtpChallenge.findOne({
    channel,
    target: normalizedTarget,
    purpose,
    verified: false,
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });

  if (!challenge) {
    return { valid: false, reason: 'OTP has expired or was not requested. Please request a new code.' };
  }

  if (challenge.attempts >= MAX_ATTEMPTS) {
    return { valid: false, reason: 'Too many invalid attempts. Please request a new OTP.' };
  }

  const incomingHash = hashOtp(code.trim(), normalizedTarget);
  const expectedBuffer = Buffer.from(challenge.codeHash, 'hex');
  const incomingBuffer = Buffer.from(incomingHash, 'hex');

  const isMatch =
    expectedBuffer.length === incomingBuffer.length &&
    crypto.timingSafeEqual(expectedBuffer, incomingBuffer);

  if (!isMatch) {
    challenge.attempts += 1;
    await challenge.save();
    return { valid: false, reason: 'Invalid OTP code. Please check and try again.' };
  }

  challenge.verified = true;
  await challenge.save();
  return { valid: true };
}
