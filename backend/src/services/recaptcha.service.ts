import { env } from '../config/env';

const SITEVERIFY_URL = 'https://www.google.com/recaptcha/api/siteverify';

interface SiteVerifyResponse {
  success: boolean;
  score?: number;
  action?: string;
  challenge_ts?: string;
  hostname?: string;
  'error-codes'?: string[];
}

export interface RecaptchaCheckResult {
  valid: boolean;
  reason?: string;
}

/**
 * Verifies a Google reCAPTCHA response token server-side via Google's siteverify API.
 * Supports both reCAPTCHA v2 (checkbox) and v3 (score >= 0.5).
 */
export async function verifyRecaptchaToken(
  token: string | undefined,
  remoteIp?: string
): Promise<RecaptchaCheckResult> {
  // If secret key is not configured in an environment, skip gracefully
  if (!env.recaptchaSecretKey) {
    return { valid: true };
  }

  if (!token || token.trim().length < 10) {
    return { valid: false, reason: 'Security verification is required. Please try again.' };
  }

  try {
    const body = new URLSearchParams({
      secret: env.recaptchaSecretKey,
      response: token.trim(),
      ...(remoteIp ? { remoteip: remoteIp } : {}),
    });

    const res = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    if (!res.ok) {
      return { valid: false, reason: 'Security verification service temporarily unavailable.' };
    }

    const data = (await res.json()) as SiteVerifyResponse;
    if (!data.success) {
      return {
        valid: false,
        reason: 'Security verification failed. Please refresh the page and try again.',
      };
    }

    // Enforce minimum human confidence threshold
    if (typeof data.score === 'number' && data.score < 0.5) {
      return {
        valid: false,
        reason: 'Automated activity detected. Please retry verification.',
      };
    }

    return { valid: true };
  } catch {
    return { valid: false, reason: 'Security verification error. Please try again.' };
  }
}
