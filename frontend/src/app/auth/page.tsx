'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import {
  ShieldCheck,
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  User,
  Smartphone,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { getFirebaseAuth, googleProvider } from '@/lib/firebase';
import { UserProfile } from '@/lib/types';
import { RecaptchaWidget } from '@/components/ui/RecaptchaWidget';

type AuthMode = 'signin' | 'signup' | 'reset';

function mapFirebaseError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email address or password. Please check and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in instead.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters long.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed before completing. Please try again.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in Firebase Console (Authentication → Settings → Authorized domains).';
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled yet in Firebase Console (Authentication → Sign-in method).';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

export default function AuthPage() {
  const router = useRouter();
  const { user, setUser } = useAuth();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [recaptchaToken, setRecaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);

  const hasRecaptcha = Boolean(process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY);

  useEffect(() => {
    if (user) {
      router.replace('/dashboard');
    }
  }, [user, router]);

  const exchangeFirebaseToken = async (
    idToken: string,
    extra?: { fullName?: string; mobile?: string }
  ) => {
    const res = await apiFetch<{ user: UserProfile }>('/api/auth/firebase', {
      method: 'POST',
      body: JSON.stringify({
        idToken,
        fullName: extra?.fullName?.trim() || undefined,
        mobile: extra?.mobile?.trim() || undefined,
        recaptchaToken: recaptchaToken || undefined,
      }),
    });
    setUser(res.user);
    router.push('/dashboard');
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setInfo(null);
    if (hasRecaptcha && !recaptchaToken) {
      setError('Please complete the reCAPTCHA verification below before signing in.');
      return;
    }
    setLoading(true);
    try {
      const auth = getFirebaseAuth();
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();
      await exchangeFirebaseToken(idToken, {
        fullName: cred.user.displayName || undefined,
      });
    } catch (err) {
      setCaptchaReset((n) => n + 1);
      setError(err instanceof ApiError ? err.message : mapFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (mode !== 'reset' && hasRecaptcha && !recaptchaToken) {
      setError('Please complete the reCAPTCHA verification before continuing.');
      return;
    }

    setLoading(true);

    try {
      const auth = getFirebaseAuth();

      if (mode === 'reset') {
        await sendPasswordResetEmail(auth, email.trim());
        setInfo(
          'If an account exists for this email address, a password reset link has been sent.'
        );
        setLoading(false);
        return;
      }

      let cred;
      if (mode === 'signup') {
        cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (fullName.trim()) {
          await updateProfile(cred.user, { displayName: fullName.trim() });
        }
      } else {
        cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      }

      const idToken = await cred.user.getIdToken(true);
      await exchangeFirebaseToken(idToken, {
        fullName: fullName.trim() || cred.user.displayName || undefined,
        mobile: mobile.trim() || undefined,
      });
    } catch (err) {
      setCaptchaReset((n) => n + 1);
      setError(err instanceof ApiError ? err.message : mapFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:py-14">
      <div className="rounded-3xl border border-amber-900/15 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-[#b8860b]">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-serif text-xl font-bold text-stone-900">
              {mode === 'signin'
                ? 'Customer Sign In'
                : mode === 'signup'
                ? 'Create Customer Account'
                : 'Reset Password'}
            </h1>
            <p className="text-xs text-stone-500">
              Secured by Firebase Authentication · Ramoli Dealers Pvt Ltd
            </p>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="mt-6 grid grid-cols-2 rounded-xl bg-stone-100 p-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signin'}
            onClick={() => {
              setMode('signin');
              setError(null);
              setInfo(null);
            }}
            className={`min-h-[40px] rounded-lg text-sm font-semibold transition ${
              mode === 'signin'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            onClick={() => {
              setMode('signup');
              setError(null);
              setInfo(null);
            }}
            className={`min-h-[40px] rounded-lg text-sm font-semibold transition ${
              mode === 'signup'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            New Account
          </button>
        </div>

        {/* Alerts */}
        {error && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {info && (
          <div
            role="status"
            aria-live="polite"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{info}</span>
          </div>
        )}

        {/* 1-Click Google Sign-In */}
        {mode !== 'reset' && (
          <>
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleSignIn}
              className="mt-5 flex min-h-[48px] w-full items-center justify-center gap-3 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 shadow-2xs transition hover:bg-stone-50 disabled:opacity-60"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              Continue with Google
            </button>

            <div className="relative my-5 flex items-center">
              <div className="flex-grow border-t border-stone-200" />
              <span className="mx-3 text-xs font-medium text-stone-400">OR</span>
              <div className="flex-grow border-t border-stone-200" />
            </div>
          </>
        )}

        {/* Email & Password Form */}
        <form onSubmit={handleEmailAuth} method="POST" className="space-y-4">
          {mode === 'signup' && (
            <>
              <div>
                <label htmlFor="full-name" className="block text-sm font-medium text-stone-800">
                  Full Name <span className="text-red-600">*</span>
                </label>
                <div className="relative mt-1">
                  <User
                    className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-stone-400"
                    aria-hidden="true"
                  />
                  <input
                    id="full-name"
                    name="fullName"
                    type="text"
                    required
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Priya Sharma"
                    className="w-full rounded-xl border border-stone-300 py-2.5 pl-10 pr-3.5 text-stone-900"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="mobile" className="block text-sm font-medium text-stone-800">
                  Mobile Number <span className="text-stone-400">(optional)</span>
                </label>
                <div className="relative mt-1">
                  <Smartphone
                    className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-stone-400"
                    aria-hidden="true"
                  />
                  <input
                    id="mobile"
                    name="mobile"
                    type="tel"
                    autoComplete="tel"
                    inputMode="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="+91 9876543210"
                    className="w-full rounded-xl border border-stone-300 py-2.5 pl-10 pr-3.5 text-stone-900"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-stone-800">
              Email Address <span className="text-red-600">*</span>
            </label>
            <div className="relative mt-1">
              <Mail
                className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-stone-400"
                aria-hidden="true"
              />
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.in"
                className="w-full rounded-xl border border-stone-300 py-2.5 pl-10 pr-3.5 text-stone-900"
              />
            </div>
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="block text-sm font-medium text-stone-800">
                  Password <span className="text-red-600">*</span>
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('reset');
                      setError(null);
                      setInfo(null);
                    }}
                    className="text-xs font-semibold text-[#b8860b] hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative mt-1">
                <Lock
                  className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-stone-400"
                  aria-hidden="true"
                />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-xl border border-stone-300 py-2.5 pl-10 pr-11 text-stone-900"
                />
                <button
                  type="button"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2 top-1.5 inline-flex h-9 w-9 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          )}

          {mode !== 'reset' && (
            <div className="pt-1">
              <RecaptchaWidget onVerify={setRecaptchaToken} resetSignal={captchaReset} />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="min-h-[48px] w-full rounded-xl bg-[#b8860b] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#9a6f06] disabled:opacity-60"
          >
            {loading
              ? 'Please wait…'
              : mode === 'signin'
              ? 'Sign In'
              : mode === 'signup'
              ? 'Create Account & Continue'
              : 'Send Reset Link'}
          </button>

          {mode === 'reset' && (
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
                setInfo(null);
              }}
              className="w-full text-center text-xs font-semibold text-stone-600 hover:text-stone-900"
            >
              Back to Sign In
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
