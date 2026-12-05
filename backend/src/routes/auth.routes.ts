import { Router } from 'express';
import { z } from 'zod';
import { User } from '../models/User';
import { createOtpChallenge, verifyOtpChallenge } from '../services/otp.service';
import { otpLimiter } from '../middleware/rateLimit';
import { validateBody } from '../middleware/validate';
import {
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
  signSessionToken,
} from '../middleware/auth';
import { env } from '../config/env';
import { verifyFirebaseIdToken } from '../services/firebaseAuth.service';
import { verifyRecaptchaToken } from '../services/recaptcha.service';

const router = Router();

const mobileRegex = /^(\+91)?[6-9]\d{9}$/;

function normalizeMobile(mobile: string): string {
  const digits = mobile.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return mobile.trim();
}

const requestOtpSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  mobile: z.string().trim().regex(mobileRegex, 'Please enter a valid 10-digit Indian mobile number.'),
});

const verifyOtpSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120).optional(),
  email: z.string().trim().email(),
  mobile: z.string().trim().regex(mobileRegex),
  emailOtp: z.string().trim().length(6, 'Email OTP must be 6 digits.'),
  mobileOtp: z.string().trim().length(6, 'Mobile OTP must be 6 digits.'),
});

const recoveryRequestSchema = z.object({
  identifier: z.string().trim().min(5, 'Enter your registered email address or mobile number.'),
});

const recoveryVerifySchema = z.object({
  identifier: z.string().trim().min(5),
  otp: z.string().trim().length(6, 'OTP must be 6 digits.'),
});

const firebaseAuthSchema = z.object({
  idToken: z.string().min(20, 'Valid Firebase ID token is required.'),
  fullName: z.string().trim().max(120).optional(),
  mobile: z.string().trim().optional(),
  recaptchaToken: z.string().optional(),
});

/**
 * POST /api/auth/firebase
 * Verifies Google reCAPTCHA + Firebase Auth ID token, upserts the customer record in MongoDB,
 * and issues an HttpOnly session cookie for all portal APIs.
 */
router.post('/firebase', otpLimiter, validateBody(firebaseAuthSchema), async (req, res, next) => {
  try {
    const captchaCheck = await verifyRecaptchaToken(req.body.recaptchaToken, req.ip);
    if (!captchaCheck.valid) {
      res.status(400).json({ error: captchaCheck.reason || 'reCAPTCHA verification required.' });
      return;
    }

    const verified = await verifyFirebaseIdToken(req.body.idToken);
    if (!verified.email) {
      res.status(400).json({ error: 'An email address is required on your Firebase account.' });
      return;
    }

    const email = verified.email.toLowerCase();
    const incomingMobile = req.body.mobile ? normalizeMobile(req.body.mobile) : verified.phoneNumber;

    let user = await User.findOne({
      $or: [{ firebaseUid: verified.uid }, { email }],
    });

    if (user) {
      user.firebaseUid = verified.uid;
      user.emailVerified = user.emailVerified || verified.emailVerified;
      if (req.body.fullName && !user.fullName) {
        user.fullName = req.body.fullName;
      }
      if (incomingMobile && !user.mobile) {
        user.mobile = incomingMobile;
      }
      user.lastLoginAt = new Date();
      await user.save();
    } else {
      user = await User.create({
        firebaseUid: verified.uid,
        fullName: req.body.fullName || verified.name || email.split('@')[0],
        email,
        ...(incomingMobile ? { mobile: incomingMobile } : {}),
        emailVerified: verified.emailVerified,
        mobileVerified: Boolean(verified.phoneNumber),
        lastLoginAt: new Date(),
      });
    }

    const token = signSessionToken({
      userId: String(user._id),
      email: user.email,
      mobile: user.mobile || '',
    });
    setSessionCookie(res, token);

    res.json({
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        mobile: user.mobile || '',
        emailVerified: user.emailVerified,
        mobileVerified: user.mobileVerified,
      },
    });
  } catch (err) {
    res.status(401).json({
      error:
        err instanceof Error
          ? `Firebase authentication failed: ${err.message}`
          : 'Invalid or expired Firebase authentication token.',
    });
  }
});

router.post('/otp/request', otpLimiter, validateBody(requestOtpSchema), async (req, res, next) => {
  try {
    const email = req.body.email.toLowerCase();
    const mobile = normalizeMobile(req.body.mobile);

    const [emailChallenge, mobileChallenge] = await Promise.all([
      createOtpChallenge('EMAIL', email, 'AUTH'),
      createOtpChallenge('MOBILE', mobile, 'AUTH'),
    ]);

    res.json({
      message: 'Verification OTPs have been sent to your email address and mobile number.',
      expiresInMinutes: env.otpTtlMinutes,
      // Provided only in local development to simplify testing without external SMS/SMTP gateways
      ...(env.isDev
        ? {
            devHints: {
              emailOtp: emailChallenge.code,
              mobileOtp: mobileChallenge.code,
            },
          }
        : {}),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/otp/verify', otpLimiter, validateBody(verifyOtpSchema), async (req, res, next) => {
  try {
    const email = req.body.email.toLowerCase();
    const mobile = normalizeMobile(req.body.mobile);

    const [emailCheck, mobileCheck] = await Promise.all([
      verifyOtpChallenge('EMAIL', email, 'AUTH', req.body.emailOtp),
      verifyOtpChallenge('MOBILE', mobile, 'AUTH', req.body.mobileOtp),
    ]);

    if (!emailCheck.valid) {
      res.status(400).json({ error: `Email verification failed: ${emailCheck.reason}` });
      return;
    }
    if (!mobileCheck.valid) {
      res.status(400).json({ error: `Mobile verification failed: ${mobileCheck.reason}` });
      return;
    }

    let user = await User.findOne({ $or: [{ email }, { mobile }] });
    if (user) {
      if (user.email !== email || user.mobile !== mobile) {
        res.status(409).json({
          error: 'This email or mobile number is already linked to another contact. Please use account recovery.',
        });
        return;
      }
      user.emailVerified = true;
      user.mobileVerified = true;
      user.lastLoginAt = new Date();
      if (req.body.fullName && !user.fullName) {
        user.fullName = req.body.fullName;
      }
      await user.save();
    } else {
      user = await User.create({
        fullName: req.body.fullName || email.split('@')[0],
        email,
        mobile,
        emailVerified: true,
        mobileVerified: true,
        lastLoginAt: new Date(),
      });
    }

    const token = signSessionToken({
      userId: String(user._id),
      email: user.email,
      mobile: user.mobile || '',
    });
    setSessionCookie(res, token);

    res.json({
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        mobile: user.mobile,
        emailVerified: user.emailVerified,
        mobileVerified: user.mobileVerified,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Safe Account Recovery (PRD Section 4.2):
 * Never reveals whether an account exists for the supplied email or mobile.
 */
router.post('/recovery/request', otpLimiter, validateBody(recoveryRequestSchema), async (req, res, next) => {
  try {
    const raw = req.body.identifier.trim();
    const isEmail = raw.includes('@');
    const normalized = isEmail ? raw.toLowerCase() : normalizeMobile(raw);
    const channel = isEmail ? 'EMAIL' : 'MOBILE';

    const user = await User.findOne(isEmail ? { email: normalized } : { mobile: normalized });
    let devOtp: string | undefined;

    if (user) {
      const challenge = await createOtpChallenge(channel, normalized, 'RECOVERY');
      devOtp = challenge.code;
    }

    res.json({
      message: 'If an account matches the contact details provided, a recovery verification code has been sent.',
      ...(env.isDev && devOtp ? { devHints: { recoveryOtp: devOtp } } : {}),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/recovery/verify', otpLimiter, validateBody(recoveryVerifySchema), async (req, res, next) => {
  try {
    const raw = req.body.identifier.trim();
    const isEmail = raw.includes('@');
    const normalized = isEmail ? raw.toLowerCase() : normalizeMobile(raw);
    const channel = isEmail ? 'EMAIL' : 'MOBILE';

    const check = await verifyOtpChallenge(channel, normalized, 'RECOVERY', req.body.otp);
    if (!check.valid) {
      res.status(400).json({ error: 'Invalid or expired recovery code.' });
      return;
    }

    const user = await User.findOne(isEmail ? { email: normalized } : { mobile: normalized });
    if (!user) {
      res.status(400).json({ error: 'Invalid or expired recovery code.' });
      return;
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = signSessionToken({
      userId: String(user._id),
      email: user.email,
      mobile: user.mobile || '',
    });
    setSessionCookie(res, token);

    res.json({
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        mobile: user.mobile,
        emailVerified: user.emailVerified,
        mobileVerified: user.mobileVerified,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user!.userId).select('fullName email mobile emailVerified mobileVerified lastLoginAt');
    if (!user) {
      res.status(401).json({ error: 'Session no longer valid.' });
      return;
    }
    res.json({
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        mobile: user.mobile,
        emailVerified: user.emailVerified,
        mobileVerified: user.mobileVerified,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ message: 'Signed out successfully.' });
});

export default router;
