'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Check, ArrowLeft, AlertCircle } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { ApplicationDetailResponse } from '@/lib/types';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Step1BusinessAddress } from '@/components/wizard/Step1BusinessAddress';
import { Step2PeopleOwnership } from '@/components/wizard/Step2PeopleOwnership';
import { StepDocuments } from '@/components/wizard/StepDocuments';
import { Step4ReviewSubmit } from '@/components/wizard/Step4ReviewSubmit';

const STEPS = [
  { id: 1, title: 'Business & Address', subtitle: 'Company profile & office location' },
  { id: 2, title: 'People & Ownership', subtitle: 'Directors, signatory & shareholding' },
  { id: 3, title: 'Documents', subtitle: 'Upload constitution KYC checklist' },
  { id: 4, title: 'Review & Submit', subtitle: 'Verify summary & accept declaration' },
];

function computeCompletedUiSteps(backendCompleted: number[]): Set<number> {
  const b = new Set(backendCompleted);
  const ui = new Set<number>();
  if (b.has(1) && b.has(2)) ui.add(1);
  if (b.has(3) && b.has(4) && b.has(5)) ui.add(2);
  if (b.has(6)) ui.add(3);
  return ui;
}

function mapInitialUiStep(backendCurrentStep: number): number {
  if (backendCurrentStep <= 2) return 1;
  if (backendCurrentStep <= 5) return 2;
  if (backendCurrentStep === 6) return 3;
  return 4;
}

export default function ApplicationWizardPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, loading: authLoading, config } = useAuth();

  const [data, setData] = useState<ApplicationDetailResponse | null>(null);
  const [activeStep, setActiveStep] = useState<number>(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const stepHeadingRef = useRef<HTMLHeadingElement>(null);

  const loadApplication = useCallback(
    async (setInitialStep = false) => {
      if (!params?.id) return;
      try {
        const res = await apiFetch<ApplicationDetailResponse>(`/api/applications/${params.id}`);
        if (res.application.status !== 'DRAFT' && res.application.status !== 'ACTION_REQUIRED') {
          router.replace(`/applications/${params.id}/track`);
          return;
        }
        setData(res);
        if (setInitialStep) {
          setActiveStep(mapInitialUiStep(res.application.currentStep || 1));
        }
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Unable to load application.');
      } finally {
        setLoading(false);
      }
    },
    [params?.id, router]
  );

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/auth');
      return;
    }
    if (user) {
      loadApplication(true);
    }
  }, [user, authLoading, router, loadApplication]);

  const goToStep = (nextStep: number) => {
    setActiveStep(nextStep);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => {
      stepHeadingRef.current?.focus();
    }, 50);
  };

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-center text-sm text-stone-500">
        Loading your onboarding application…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">{error || 'Application not found.'}</p>
            <Link href="/dashboard" className="mt-2 inline-block font-semibold underline">
              Return to My Applications
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const constitutionRule = config?.constitutions.find(
    (c) => c.type === data.business?.constitutionType
  );
  const completedUiSteps = computeCompletedUiSteps(data.application.completedSteps);
  const currentStepMeta = STEPS.find((s) => s.id === activeStep) || STEPS[0];

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Compact Application Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            aria-label="Back to My Applications"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-stone-500">
                {data.application.referenceNumber}
              </span>
              <StatusBadge
                status={data.application.status}
                label={data.application.statusLabel}
              />
            </div>
            <h1 className="mt-0.5 text-base font-bold text-stone-900 sm:text-lg">
              {data.business?.legalName || 'New Business Application'}
            </h1>
          </div>
        </div>
        <span className="text-xs font-medium text-stone-500">
          Step {activeStep} of {STEPS.length}
        </span>
      </div>

      {/* Sleek Horizontal 4-Step Progress Bar */}
      <nav aria-label="Onboarding progress" className="mt-5">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {STEPS.map((step) => {
            const isActive = step.id === activeStep;
            const isDone = completedUiSteps.has(step.id);

            return (
              <li key={step.id}>
                <button
                  type="button"
                  aria-current={isActive ? 'step' : undefined}
                  onClick={() => goToStep(step.id)}
                  className={`flex w-full items-center gap-2.5 rounded-2xl border px-3.5 py-3 text-left transition ${
                    isActive
                      ? 'border-[#b8860b] bg-amber-50/80 shadow-xs'
                      : isDone
                      ? 'border-emerald-200 bg-white hover:bg-emerald-50/40'
                      : 'border-stone-200 bg-white hover:bg-stone-50'
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      isDone
                        ? 'bg-emerald-600 text-white'
                        : isActive
                        ? 'bg-[#b8860b] text-white'
                        : 'bg-stone-100 text-stone-600'
                    }`}
                  >
                    {isDone ? <Check className="h-4 w-4" aria-hidden="true" /> : step.id}
                  </span>
                  <span className="min-w-0">
                    <span
                      className={`block truncate text-xs font-bold ${
                        isActive ? 'text-amber-950' : 'text-stone-800'
                      }`}
                    >
                      {step.title}
                    </span>
                    <span className="hidden truncate text-[11px] text-stone-500 md:block">
                      {isDone ? 'Completed' : isActive ? 'In progress' : 'Pending'}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Active Step Card */}
      <section className="mt-5 rounded-3xl border border-amber-900/10 bg-white p-6 shadow-xs sm:p-8">
        <div className="mb-6">
          <h2
            ref={stepHeadingRef}
            tabIndex={-1}
            className="font-serif text-xl font-bold text-stone-900 outline-none sm:text-2xl"
          >
            {currentStepMeta.title}
          </h2>
          <p className="mt-1 text-sm text-stone-500">{currentStepMeta.subtitle}</p>
        </div>

        {activeStep === 1 && (
          <Step1BusinessAddress
            applicationId={data.application.id}
            initial={data.business}
            config={config}
            onSaved={() => loadApplication(false)}
            onNext={() => goToStep(2)}
          />
        )}
        {activeStep === 2 && (
          <Step2PeopleOwnership
            applicationId={data.application.id}
            initialPeople={data.people}
            initialSignatories={data.signatories}
            initialOwnerships={data.ownerships}
            rule={constitutionRule}
            onSaved={() => loadApplication(false)}
            onBack={() => goToStep(1)}
            onNext={() => goToStep(3)}
          />
        )}
        {activeStep === 3 && (
          <StepDocuments
            applicationId={data.application.id}
            onSaved={() => loadApplication(false)}
            onBack={() => goToStep(2)}
            onNext={() => goToStep(4)}
          />
        )}
        {activeStep === 4 && (
          <Step4ReviewSubmit
            applicationId={data.application.id}
            data={data}
            config={config}
            onJumpToStep={goToStep}
            onBack={() => goToStep(3)}
          />
        )}
      </section>
    </div>
  );
}
