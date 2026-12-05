'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Pencil, ShieldCheck, AlertCircle } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { ApplicationDetailResponse, PortalConfig } from '@/lib/types';
import { RecaptchaWidget } from '@/components/ui/RecaptchaWidget';

interface Props {
  applicationId: string;
  data: ApplicationDetailResponse;
  config: PortalConfig | null;
  onJumpToStep: (step: number) => void;
  onBack: () => void;
}

/**
 * Maps backend step numbers (1..6) to the streamlined 4-step UI (1..3).
 */
function mapBackendStepToUiStep(backendStep: number): number {
  if (backendStep <= 2) return 1;
  if (backendStep <= 5) return 2;
  return 3;
}

export function Step4ReviewSubmit({ applicationId, data, config, onJumpToStep, onBack }: Props) {
  const router = useRouter();
  const { business, people, signatories, ownerships, documents, review } = data;
  const primarySig = signatories.find((s) => s.isPrimaryDeclarationSignatory) || signatories[0];

  const [acceptedIds, setAcceptedIds] = useState<string[]>([]);
  const [signatoryName, setSignatoryName] = useState(primarySig?.fullName || '');
  const [signatoryDesignation, setSignatoryDesignation] = useState(primarySig?.designation || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recaptchaToken, setRecaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);

  const hasRecaptcha = Boolean(process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY);

  const idempotencyKey = useMemo(
    () => `submit-${applicationId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    [applicationId]
  );

  const items = config?.declaration.items || [];
  const allAccepted = items.length > 0 && items.every((item) => acceptedIds.includes(item.id));

  const toggleAll = (checked: boolean) => {
    setAcceptedIds(checked ? items.map((i) => i.id) : []);
  };

  const toggleItem = (id: string) => {
    setAcceptedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!review.readyToSubmit) {
      setError('Please complete the missing items highlighted above before submitting.');
      return;
    }
    if (!allAccepted) {
      setError('Please accept all declarations before submitting.');
      return;
    }
    if (hasRecaptcha && !recaptchaToken) {
      setError('Please complete the reCAPTCHA verification before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch(`/api/applications/${applicationId}/submit`, {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          acceptedItemIds: acceptedIds,
          signatoryName,
          signatoryDesignation,
          recaptchaToken: recaptchaToken || undefined,
        }),
      });
      router.push(`/applications/${applicationId}/track?submitted=1`);
    } catch (err) {
      setCaptchaReset((n) => n + 1);
      setError(err instanceof ApiError ? err.message : 'Unable to submit application.');
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Readiness Banner */}
      {review.readyToSubmit ? (
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
          <span className="font-semibold">
            Everything looks complete! Review your summary, accept the declaration, and submit.
          </span>
        </div>
      ) : (
        <div role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-5 w-5 text-amber-700" aria-hidden="true" />
            <span>{review.issues.length} item(s) still needed before submission</span>
          </div>
          <ul className="mt-2.5 space-y-1.5 text-xs">
            {review.issues.map((issue, idx) => (
              <li key={idx} className="flex items-center justify-between gap-2">
                <span>
                  <strong>{issue.section}:</strong> {issue.message}
                </span>
                <button
                  type="button"
                  onClick={() => onJumpToStep(mapBackendStepToUiStep(issue.step))}
                  className="shrink-0 font-semibold text-amber-900 underline"
                >
                  Fix
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Compact 3-Card Summary Grid */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-stone-200 bg-stone-50/60 p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wide text-stone-500">
              1. Business &amp; Address
            </h3>
            <button
              type="button"
              onClick={() => onJumpToStep(1)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#b8860b] hover:underline"
            >
              <Pencil className="h-3 w-3" /> Edit
            </button>
          </div>
          <p className="mt-2 text-sm font-bold text-stone-900">{business?.legalName || '—'}</p>
          <p className="mt-0.5 text-xs text-stone-600">
            {business?.constitutionType?.replace(/_/g, ' ') || '—'} · PAN: {business?.pan || '—'}
          </p>
          <p className="mt-1.5 text-xs text-stone-500">
            {business?.registeredAddress?.city
              ? `${business.registeredAddress.city}, ${business.registeredAddress.state} - ${business.registeredAddress.pinCode}`
              : 'Address pending'}
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-stone-50/60 p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wide text-stone-500">
              2. People &amp; Ownership
            </h3>
            <button
              type="button"
              onClick={() => onJumpToStep(2)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#b8860b] hover:underline"
            >
              <Pencil className="h-3 w-3" /> Edit
            </button>
          </div>
          <p className="mt-2 text-sm font-bold text-stone-900">
            {people.length} Director/Partner(s)
          </p>
          <p className="mt-0.5 text-xs text-stone-600">
            {signatories.length} Authorized Signatory · Ownership: {review.ownershipTotal}%
          </p>
          {ownerships.length > 0 && (
            <p className="mt-1.5 truncate text-xs text-stone-500">
              {ownerships.map((o) => `${o.ownerName} (${o.ownershipPercentage}%)`).join(', ')}
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-stone-200 bg-stone-50/60 p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wide text-stone-500">
              3. Documents
            </h3>
            <button
              type="button"
              onClick={() => onJumpToStep(3)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#b8860b] hover:underline"
            >
              <Pencil className="h-3 w-3" /> Edit
            </button>
          </div>
          <p className="mt-2 text-sm font-bold text-stone-900">{documents.length} File(s) Uploaded</p>
          <p className="mt-0.5 text-xs text-stone-600">
            {review.missingDocuments.length === 0
              ? 'All required documents uploaded'
              : `${review.missingDocuments.length} required document(s) pending`}
          </p>
        </div>
      </div>

      {/* Inline Declaration & Consent */}
      <fieldset className="space-y-3 rounded-2xl border border-amber-900/15 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
          <legend className="flex items-center gap-2 text-sm font-bold text-stone-900">
            <ShieldCheck className="h-4 w-4 text-[#b8860b]" aria-hidden="true" />
            Customer Declaration ({config?.declaration.version || 'v1.0'})
          </legend>
          <label className="flex items-center gap-2 text-xs font-semibold text-[#b8860b]">
            <input
              type="checkbox"
              checked={allAccepted}
              onChange={(e) => toggleAll(e.target.checked)}
            />
            Accept All
          </label>
        </div>

        {items.map((item) => (
          <label
            key={item.id}
            className="flex cursor-pointer items-start gap-3 rounded-xl bg-stone-50 p-3 text-xs leading-relaxed text-stone-700"
          >
            <input
              type="checkbox"
              checked={acceptedIds.includes(item.id)}
              onChange={() => toggleItem(item.id)}
              className="mt-0.5 shrink-0"
            />
            <span>{item.text}</span>
          </label>
        ))}

        <div className="grid gap-3 pt-2 sm:grid-cols-2">
          <div>
            <label htmlFor="final-sig-name" className="block text-xs font-medium text-stone-700">
              Signatory Full Name <span className="text-red-600">*</span>
            </label>
            <input
              id="final-sig-name"
              type="text"
              required
              value={signatoryName}
              onChange={(e) => setSignatoryName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2"
            />
          </div>
          <div>
            <label htmlFor="final-sig-desig" className="block text-xs font-medium text-stone-700">
              Designation
            </label>
            <input
              id="final-sig-desig"
              type="text"
              value={signatoryDesignation}
              onChange={(e) => setSignatoryDesignation(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2"
            />
          </div>
        </div>
      </fieldset>

      <div className="pt-1">
        <RecaptchaWidget onVerify={setRecaptchaToken} resetSignal={captchaReset} />
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-5">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[48px] rounded-xl border border-stone-300 px-5 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50"
        >
          Back to Documents
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="min-h-[48px] rounded-xl bg-emerald-700 px-7 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
        >
          {submitting ? 'Submitting Application…' : 'Submit Onboarding Application'}
        </button>
      </div>
    </form>
  );
}
