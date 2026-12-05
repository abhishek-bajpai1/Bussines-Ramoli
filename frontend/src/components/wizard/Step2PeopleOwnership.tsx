'use client';

import { useState } from 'react';
import { Plus, Trash2, Sparkles, CheckCircle2, AlertTriangle } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import {
  BusinessPersonItem,
  ConstitutionRule,
  OwnershipItem,
  SignatoryItem,
} from '@/lib/types';

interface Props {
  applicationId: string;
  initialPeople: BusinessPersonItem[];
  initialSignatories: SignatoryItem[];
  initialOwnerships: OwnershipItem[];
  rule?: ConstitutionRule;
  onSaved: () => Promise<void>;
  onBack: () => void;
  onNext: () => void;
}

interface UnifiedPerson extends BusinessPersonItem {
  isSignatory: boolean;
  isPrimarySignatory: boolean;
}

export function Step2PeopleOwnership({
  applicationId,
  initialPeople,
  initialSignatories,
  initialOwnerships,
  rule,
  onSaved,
  onBack,
  onNext,
}: Props) {
  const defaultRole: BusinessPersonItem['roleType'] =
    rule?.type === 'PROPRIETORSHIP'
      ? 'PROPRIETOR'
      : rule?.type === 'PARTNERSHIP' || rule?.type === 'LLP'
      ? 'PARTNER'
      : rule?.type === 'TRUST'
      ? 'TRUSTEE'
      : 'DIRECTOR';

  const defaultAuthType: SignatoryItem['authorizationType'] =
    rule?.type === 'PROPRIETORSHIP'
      ? 'PROPRIETOR_SELF'
      : rule?.type === 'PARTNERSHIP'
      ? 'PARTNERSHIP_AUTHORIZATION'
      : rule?.type === 'TRUST' || rule?.type === 'SOCIETY'
      ? 'TRUST_RESOLUTION'
      : 'BOARD_RESOLUTION';

  const makeEmptyPerson = (idx: number): UnifiedPerson => ({
    fullName: '',
    designation:
      defaultRole === 'PROPRIETOR'
        ? 'Proprietor'
        : defaultRole === 'PARTNER'
        ? 'Partner'
        : 'Director',
    roleType: defaultRole,
    pan: '',
    email: '',
    mobile: '',
    ownershipPercentage: rule?.type === 'PROPRIETORSHIP' ? 100 : undefined,
    isSignatory: idx === 0,
    isPrimarySignatory: idx === 0,
  });

  // Merge existing people & signatories cleanly
  const [people, setPeople] = useState<UnifiedPerson[]>(() => {
    if (initialPeople.length > 0) {
      const sigEmails = new Set(initialSignatories.map((s) => s.email.toLowerCase()));
      const primaryEmail = initialSignatories
        .find((s) => s.isPrimaryDeclarationSignatory)
        ?.email.toLowerCase();

      return initialPeople.map((p, idx) => ({
        ...p,
        isSignatory: sigEmails.has(p.email.toLowerCase()) || (initialSignatories.length === 0 && idx === 0),
        isPrimarySignatory:
          primaryEmail ? p.email.toLowerCase() === primaryEmail : idx === 0,
      }));
    }
    const count = Math.min(2, rule?.minPeople || 1);
    return Array.from({ length: count }, (_, i) => makeEmptyPerson(i));
  });

  const [ownerships, setOwnerships] = useState<OwnershipItem[]>(() => {
    if (initialOwnerships.length > 0) return initialOwnerships;
    return [];
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const requires100 = rule?.requiresOwnershipTotal100 ?? false;
  const totalPct = Number(
    ownerships.reduce((sum, o) => sum + (Number(o.ownershipPercentage) || 0), 0).toFixed(2)
  );
  const isExact100 = Math.abs(totalPct - 100) <= 0.01;

  const updatePerson = (index: number, patch: Partial<UnifiedPerson>) => {
    setPeople((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const setPrimary = (index: number) => {
    setPeople((prev) =>
      prev.map((row, i) => ({
        ...row,
        isPrimarySignatory: i === index,
        isSignatory: i === index ? true : row.isSignatory,
      }))
    );
  };

  // 1-click helper: populate ownership split from the directors/partners already entered
  const syncOwnershipFromPeople = () => {
    const validPeople = people.filter((p) => p.fullName.trim());
    if (validPeople.length === 0) return;

    const hasExplicitPct = validPeople.some((p) => (p.ownershipPercentage || 0) > 0);
    const equalShare = Number((100 / validPeople.length).toFixed(2));

    const generated: OwnershipItem[] = validPeople.map((p, idx) => {
      const pct = hasExplicitPct
        ? Number(p.ownershipPercentage || 0)
        : idx === validPeople.length - 1
        ? Number((100 - equalShare * (validPeople.length - 1)).toFixed(2))
        : equalShare;
      return {
        ownerName: p.fullName.trim(),
        ownerType: 'INDIVIDUAL',
        ownershipPercentage: pct || equalShare,
        isBeneficialOwner: pct >= 10,
        panOrId: p.pan || '',
        nationality: 'Indian',
      };
    });
    setOwnerships(generated);
  };

  const handleSave = async (e: React.FormEvent, goNext: boolean) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSaving(true);

    try {
      // 1. Save people
      await apiFetch(`/api/applications/${applicationId}/people`, {
        method: 'PUT',
        body: JSON.stringify({
          people: people.map(({ isSignatory: _s, isPrimarySignatory: _p, ...rest }) => rest),
        }),
      });

      // 2. Build signatories from marked people (fallback to first person)
      const markedSigs = people.filter((p) => p.isSignatory);
      const chosenSigs = markedSigs.length > 0 ? markedSigs : [people[0]];
      const signatoriesPayload: SignatoryItem[] = chosenSigs.map((p, idx) => ({
        fullName: p.fullName,
        designation: p.designation,
        email: p.email,
        mobile: p.mobile,
        pan: p.pan,
        authorizationType: defaultAuthType,
        isPrimaryDeclarationSignatory:
          p.isPrimarySignatory || (!chosenSigs.some((c) => c.isPrimarySignatory) && idx === 0),
      }));

      await apiFetch(`/api/applications/${applicationId}/signatories`, {
        method: 'PUT',
        body: JSON.stringify({ signatories: signatoriesPayload }),
      });

      // 3. Save ownership (auto-generate if required and user filled percentages on people)
      let finalOwnerships = ownerships;
      if (requires100 && finalOwnerships.length === 0) {
        const equalShare = Number((100 / people.length).toFixed(2));
        finalOwnerships = people.map((p, idx) => ({
          ownerName: p.fullName,
          ownerType: 'INDIVIDUAL',
          ownershipPercentage:
            p.ownershipPercentage ||
            (idx === people.length - 1
              ? Number((100 - equalShare * (people.length - 1)).toFixed(2))
              : equalShare),
          isBeneficialOwner: true,
          panOrId: p.pan || '',
          nationality: 'Indian',
        }));
        setOwnerships(finalOwnerships);
      }

      await apiFetch(`/api/applications/${applicationId}/ownership`, {
        method: 'PUT',
        body: JSON.stringify({ ownerships: finalOwnerships }),
      });

      await onSaved();
      if (goNext) onNext();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors || {});
      } else {
        setError('Unable to save people and ownership details.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => handleSave(e, true)} className="space-y-8">
      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="font-semibold">{error}</p>
          {Object.keys(fieldErrors).length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
              {Object.entries(fieldErrors).map(([key, msg]) => (
                <li key={key}>
                  <span className="font-mono font-semibold">{key}:</span> {msg}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Section A: Directors / Partners + Signatory toggle */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-stone-200 pb-2">
          <div>
            <h3 className="text-base font-bold text-stone-900">
              {rule?.peopleLabel || 'Directors / Partners'} &amp; Authorized Signatory
            </h3>
            <p className="text-xs text-stone-500">
              Add at least {rule?.minPeople || 1} {(rule?.peopleLabel || 'individual').toLowerCase()} and
              select who is authorized to sign.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {people.map((person, idx) => (
            <div key={idx} className="rounded-2xl border border-stone-200 bg-stone-50/60 p-5">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-stone-500">
                  {rule?.peopleLabel?.replace(/s$/, '') || 'Person'} #{idx + 1}
                </span>
                {people.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setPeople((prev) => prev.filter((_, i) => i !== idx))}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Remove
                  </button>
                )}
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor={`up-name-${idx}`} className="block text-xs font-medium text-stone-700">
                    Full Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    id={`up-name-${idx}`}
                    type="text"
                    required
                    value={person.fullName}
                    onChange={(e) => updatePerson(idx, { fullName: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2"
                  />
                </div>

                <div>
                  <label htmlFor={`up-desig-${idx}`} className="block text-xs font-medium text-stone-700">
                    Designation <span className="text-red-600">*</span>
                  </label>
                  <input
                    id={`up-desig-${idx}`}
                    type="text"
                    required
                    value={person.designation}
                    onChange={(e) => updatePerson(idx, { designation: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2"
                  />
                </div>

                <div>
                  <label htmlFor={`up-email-${idx}`} className="block text-xs font-medium text-stone-700">
                    Email <span className="text-red-600">*</span>
                  </label>
                  <input
                    id={`up-email-${idx}`}
                    type="email"
                    required
                    value={person.email}
                    onChange={(e) => updatePerson(idx, { email: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2"
                  />
                </div>

                <div>
                  <label htmlFor={`up-mobile-${idx}`} className="block text-xs font-medium text-stone-700">
                    Mobile Number <span className="text-red-600">*</span>
                  </label>
                  <input
                    id={`up-mobile-${idx}`}
                    type="tel"
                    required
                    value={person.mobile}
                    onChange={(e) => updatePerson(idx, { mobile: e.target.value })}
                    placeholder="+91 9876543210"
                    className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2"
                  />
                </div>

                <div>
                  <label htmlFor={`up-pan-${idx}`} className="block text-xs font-medium text-stone-700">
                    PAN <span className="text-stone-400">(optional)</span>
                  </label>
                  <input
                    id={`up-pan-${idx}`}
                    type="text"
                    maxLength={10}
                    value={person.pan || ''}
                    onChange={(e) => updatePerson(idx, { pan: e.target.value.toUpperCase() })}
                    placeholder="ABCDE1234F"
                    className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 font-mono uppercase"
                  />
                </div>

                {requires100 && (
                  <div>
                    <label htmlFor={`up-pct-${idx}`} className="block text-xs font-medium text-stone-700">
                      Ownership % <span className="text-stone-400">(optional)</span>
                    </label>
                    <input
                      id={`up-pct-${idx}`}
                      type="text"
                      inputMode="decimal"
                      value={person.ownershipPercentage ?? ''}
                      onChange={(e) =>
                        updatePerson(idx, {
                          ownershipPercentage: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                      placeholder="e.g., 50"
                      className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 font-mono"
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-5 pt-1 sm:col-span-2">
                  <label className="flex items-center gap-2 text-xs font-medium text-stone-800">
                    <input
                      type="checkbox"
                      checked={person.isSignatory}
                      onChange={(e) => updatePerson(idx, { isSignatory: e.target.checked })}
                    />
                    Authorized Signatory
                  </label>

                  <label className="flex items-center gap-2 text-xs font-medium text-stone-800">
                    <input
                      type="radio"
                      name="primaryDeclSignatory"
                      checked={person.isPrimarySignatory}
                      onChange={() => setPrimary(idx)}
                    />
                    Primary Signatory (completes declaration)
                  </label>
                </div>
              </div>
            </div>
          ))}
        </div>

        {(!rule || people.length < rule.maxPeople) && (
          <button
            type="button"
            onClick={() => setPeople((prev) => [...prev, makeEmptyPerson(prev.length)])}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-dashed border-amber-700/40 bg-amber-50/40 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-50"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Another {rule?.peopleLabel?.replace(/s$/, '') || 'Person'}
          </button>
        )}
      </div>

      {/* Section B: Ownership & Beneficial Owners (only prominent when required by constitution) */}
      {requires100 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-2">
            <div>
              <h3 className="text-base font-bold text-stone-900">Shareholding &amp; Beneficial Ownership</h3>
              <p className="text-xs text-stone-500">Must total 100% for {rule?.label}.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={syncOwnershipFromPeople}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-700/30 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#b8860b]" aria-hidden="true" />
                Auto-fill from above
              </button>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-mono text-xs font-bold ${
                  isExact100
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-amber-100 text-amber-950'
                }`}
              >
                {isExact100 ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                )}
                {totalPct}% / 100%
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {ownerships.map((owner, idx) => (
              <div
                key={idx}
                className="grid items-end gap-3 rounded-xl border border-stone-200 bg-white p-4 sm:grid-cols-12"
              >
                <div className="sm:col-span-5">
                  <label className="block text-xs font-medium text-stone-700">Owner Name *</label>
                  <input
                    type="text"
                    required
                    value={owner.ownerName}
                    onChange={(e) =>
                      setOwnerships((prev) =>
                        prev.map((o, i) => (i === idx ? { ...o, ownerName: e.target.value } : o))
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-stone-700">Type</label>
                  <select
                    value={owner.ownerType}
                    onChange={(e) =>
                      setOwnerships((prev) =>
                        prev.map((o, i) =>
                          i === idx ? { ...o, ownerType: e.target.value as OwnershipItem['ownerType'] } : o
                        )
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2"
                  >
                    <option value="INDIVIDUAL">Individual</option>
                    <option value="ENTITY">Entity</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-stone-700">Share % *</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={owner.ownershipPercentage || ''}
                    onChange={(e) =>
                      setOwnerships((prev) =>
                        prev.map((o, i) =>
                          i === idx ? { ...o, ownershipPercentage: Number(e.target.value) || 0 } : o
                        )
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 font-mono"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 sm:col-span-2">
                  <label className="flex items-center gap-1.5 text-xs text-stone-700">
                    <input
                      type="checkbox"
                      checked={owner.isBeneficialOwner}
                      onChange={(e) =>
                        setOwnerships((prev) =>
                          prev.map((o, i) =>
                            i === idx ? { ...o, isBeneficialOwner: e.target.checked } : o
                          )
                        )
                      }
                    />
                    UBO
                  </label>
                  <button
                    type="button"
                    aria-label="Remove owner"
                    onClick={() => setOwnerships((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              setOwnerships((prev) => [
                ...prev,
                {
                  ownerName: '',
                  ownerType: 'INDIVIDUAL',
                  ownershipPercentage: Math.max(0, Number((100 - totalPct).toFixed(2))),
                  isBeneficialOwner: true,
                  nationality: 'Indian',
                },
              ])
            }
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-dashed border-stone-300 px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Shareholder
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-5">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[48px] rounded-xl border border-stone-300 px-5 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50"
        >
          Back
        </button>
        <div className="flex gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={(e) => handleSave(e, false)}
            className="min-h-[48px] rounded-xl border border-stone-300 px-5 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50"
          >
            Save Draft
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[48px] rounded-xl bg-[#b8860b] px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#9a6f06] disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Continue to Documents'}
          </button>
        </div>
      </div>
    </form>
  );
}
