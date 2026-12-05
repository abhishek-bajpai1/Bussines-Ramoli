'use client';

import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  FileCheck2,
  Lock,
  PhoneCall,
  Mail,
  Users,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';

const READY_CHECKLIST = [
  'Business PAN card and GSTIN (if registered)',
  'Certificate of Incorporation (CIN / LLPIN) or Partnership / Trust Deed',
  'Registered office address proof (utility bill or rent agreement)',
  'Director, Partner, or Proprietor details (PAN, contact, address)',
  'Authorized Signatory details & Board Resolution / Authorization Letter',
  'Shareholding & Beneficial Ownership structure (where applicable)',
];

const JOURNEY_STEPS = [
  {
    icon: Lock,
    title: '1. Verify Identity',
    desc: 'Verify your mobile number and email address securely with OTP.',
  },
  {
    icon: Building2,
    title: '2. Business & Addresses',
    desc: 'Enter constitution-specific legal details and office addresses.',
  },
  {
    icon: Users,
    title: '3. People & Ownership',
    desc: 'Add directors/partners, authorized signatories, and ownership split.',
  },
  {
    icon: FileCheck2,
    title: '4. Upload & Track',
    desc: 'Upload constitution-matched documents, submit, and track progress.',
  },
];

export default function WelcomePage() {
  const { user, config } = useAuth();

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      {/* Hero matching Ramoli Finance brand identity */}
      <section className="ramoli-hero-bg overflow-hidden rounded-3xl border border-amber-900/15 p-8 shadow-sm sm:p-12">
        <div className="max-w-3xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-amber-700/25 bg-amber-100/70 px-4 py-1.5 text-xs font-semibold text-amber-950">
            <span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />
            RBI Registered NBFC · Ramoli Dealers Private Limited
          </div>
          <h1 className="font-serif text-3xl font-bold tracking-tight text-stone-900 sm:text-5xl">
            Your Trusted Business Onboarding Partner in India
          </h1>
          <p className="mt-4 text-base text-stone-600 sm:text-lg">
            Complete your business customer onboarding application online without paperwork. Provide
            entity, ownership, and signatory details, upload supporting KYC documents securely, and
            track your application status in real time.
          </p>

          <ul className="mt-6 grid gap-2.5 text-sm text-stone-700 sm:grid-cols-2">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              Save draft anytime &amp; resume later
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              Constitution-specific document checklist
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              Secure, private document vault
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              Live application tracking &amp; resubmission
            </li>
          </ul>

          <div className="mt-8 flex flex-wrap gap-3">
            {user ? (
              <Link
                href="/dashboard"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#b8860b] px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#9a6f06]"
              >
                Go to My Applications
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  href="/auth?mode=start"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#b8860b] px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#9a6f06]"
                >
                  Start Business Onboarding
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/auth?mode=continue"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-amber-800/30 bg-white px-6 py-3 text-sm font-semibold text-amber-900 hover:bg-amber-50"
                >
                  Continue Saved Application
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      {/* 4-Step Overview */}
      <section className="mt-12" aria-labelledby="how-it-works">
        <h2 id="how-it-works" className="font-serif text-2xl font-bold text-stone-900">
          How the onboarding process works
        </h2>
        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {JOURNEY_STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.title}
                className="rounded-2xl border border-amber-900/10 bg-white p-6 shadow-xs"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-[#b8860b]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-stone-900">{step.title}</h3>
                <p className="mt-1.5 text-sm text-stone-600">{step.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* What to Keep Ready & Support */}
      <section className="mt-12 grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-amber-900/10 bg-white p-6 shadow-xs lg:col-span-2">
          <h2 className="font-serif text-xl font-bold text-stone-900">
            Information &amp; documents to keep handy
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            Your exact document checklist adjusts automatically based on your business constitution
            (Proprietorship, Partnership, LLP, Private/Public Limited, Trust, or Society).
          </p>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {READY_CHECKLIST.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm text-stone-700">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <aside className="rounded-2xl border border-amber-900/10 bg-white p-6 shadow-xs">
          <h2 className="font-serif text-xl font-bold text-stone-900">Need assistance?</h2>
          <p className="mt-1.5 text-sm text-stone-600">
            Our onboarding support team is available Monday to Saturday, 9:30 AM – 6:30 PM IST.
          </p>
          <div className="mt-5 space-y-3 text-sm">
            <div className="flex items-center gap-2.5 rounded-xl bg-amber-50/70 px-3.5 py-3 text-stone-800">
              <PhoneCall className="h-4 w-4 text-[#b8860b]" aria-hidden="true" />
              <span className="font-medium">{config?.support.phone || '+91-1800-000-2200'}</span>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl bg-amber-50/70 px-3.5 py-3 text-stone-800">
              <Mail className="h-4 w-4 text-[#b8860b]" aria-hidden="true" />
              <span className="font-medium">
                {config?.support.email || 'onboarding-support@example.in'}
              </span>
            </div>
          </div>
          <p className="mt-5 text-xs text-stone-500">
            Documents are accepted in PDF, JPG, or PNG format (up to 5 MB each) and protected with
            authenticated access controls.
          </p>
        </aside>
      </section>
    </div>
  );
}
