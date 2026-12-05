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
    return { valid: false, reason: 'Please complete the reCAPTCHA verification.' };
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
      return { valid: false, reason: 'Unable to reach Google reCAPTCHA verification service.' };
    }

    const data = (await res.json()) as SiteVerifyResponse;
    if (!data.success) {
      const codes = (data['error-codes'] || []).join(', ');
      return {
        valid: false,
        reason: codes
          ? `reCAPTCHA verification failed (${codes}). Please try again.`
          : 'reCAPTCHA verification failed. Please try again.',
      };
    }

    // If v3 score is returned, enforce minimum human confidence threshold
    if (typeof data.score === 'number' && data.score < 0.5) {
      return {
        valid: false,
        reason: 'Automated activity suspected. Please retry verification.',
      };
    }

    return { valid: true };
  } catch {
    return { valid: false, reason: 'reCAPTCHA verification error. Please try again.' };
  }
}
