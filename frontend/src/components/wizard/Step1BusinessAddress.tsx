'use client';

import { useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import { AddressData, BusinessData, ConstitutionType, PortalConfig } from '@/lib/types';

interface Props {
  applicationId: string;
  initial: BusinessData | null;
  config: PortalConfig | null;
  onSaved: () => Promise<void>;
  onNext: () => void;
}

const EMPTY_ADDRESS: AddressData = {
  line1: '',
  line2: '',
  city: '',
  state: '',
  pinCode: '',
  country: 'India',
};

export function Step1BusinessAddress({ applicationId, initial, config, onSaved, onNext }: Props) {
  // Business fields
  const [legalName, setLegalName] = useState(initial?.legalName || '');
  const [tradeName, setTradeName] = useState(initial?.tradeName || '');
  const [constitutionType, setConstitutionType] = useState<ConstitutionType>(
    initial?.constitutionType || 'PRIVATE_LIMITED'
  );
  const [pan, setPan] = useState(initial?.pan || '');
  const [gstin, setGstin] = useState(initial?.gstin || '');
  const [cin, setCin] = useState(initial?.cin || '');
  const [llpin, setLlpin] = useState(initial?.llpin || '');
  const [incorporationDate, setIncorporationDate] = useState(initial?.incorporationDate || '');
  const [businessActivity, setBusinessActivity] = useState(initial?.businessActivity || '');
  const [industry, setIndustry] = useState(initial?.industry || '');
  const [turnoverBand, setTurnoverBand] = useState(initial?.turnoverBand || '');
  const [employeeCount, setEmployeeCount] = useState(
    initial?.employeeCount !== undefined ? String(initial.employeeCount) : ''
  );

  // Address fields
  const [registered, setRegistered] = useState<AddressData>(
    initial?.registeredAddress?.line1 ? initial.registeredAddress : { ...EMPTY_ADDRESS }
  );
  const [commSame, setCommSame] = useState<boolean>(initial?.communicationSameAsRegistered ?? true);
  const [communication, setCommunication] = useState<AddressData>(
    initial?.communicationAddress?.line1 ? initial.communicationAddress : { ...EMPTY_ADDRESS }
  );
  const [hasOperating, setHasOperating] = useState<boolean>(
    initial?.hasDifferentOperatingAddress ?? false
  );
  const [operating, setOperating] = useState<AddressData>(
    initial?.operatingAddress?.line1 ? initial.operatingAddress : { ...EMPTY_ADDRESS }
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const selectedRule = config?.constitutions.find((c) => c.type === constitutionType);
  const states = config?.indianStates || ['Maharashtra', 'Delhi', 'Karnataka', 'Gujarat', 'Tamil Nadu'];

  const handleSave = async (e: React.FormEvent, goNext: boolean) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSaving(true);
    try {
      await apiFetch(`/api/applications/${applicationId}/business`, {
        method: 'PUT',
        body: JSON.stringify({
          legalName,
          tradeName,
          constitutionType,
          pan: pan.toUpperCase(),
          gstin: gstin.toUpperCase(),
          cin: cin.toUpperCase(),
          llpin: llpin.toUpperCase(),
          incorporationDate,
          businessActivity,
          industry,
          turnoverBand,
          employeeCount: employeeCount ? Number(employeeCount) : undefined,
        }),
      });

      await apiFetch(`/api/applications/${applicationId}/addresses`, {
        method: 'PUT',
        body: JSON.stringify({
          registeredAddress: registered,
          communicationSameAsRegistered: commSame,
          communicationAddress: commSame ? undefined : communication,
          hasDifferentOperatingAddress: hasOperating,
          operatingAddress: hasOperating ? operating : undefined,
        }),
      });

      await onSaved();
      if (goNext) onNext();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors || {});
      } else {
        setError('Unable to save business and address details.');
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

      {/* Section A: Business Identity */}
      <div className="space-y-4">
        <div className="border-b border-stone-200 pb-2">
          <h3 className="text-base font-bold text-stone-900">Business Identity</h3>
          <p className="text-xs text-stone-500">
            Select your business type — required identifiers and documents adapt automatically.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="constitutionType" className="block text-sm font-medium text-stone-800">
              Business Constitution <span className="text-red-600">*</span>
            </label>
            <select
              id="constitutionType"
              required
              value={constitutionType}
              onChange={(e) => setConstitutionType(e.target.value as ConstitutionType)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-stone-900"
            >
              {(config?.constitutions || []).map((c) => (
                <option key={c.type} value={c.type}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="legalName" className="block text-sm font-medium text-stone-800">
              Legal Business Name <span className="text-red-600">*</span>
            </label>
            <input
              id="legalName"
              type="text"
              required
              autoComplete="organization"
              value={legalName}
              onChange={(e) => setLegalName(e.target.value)}
              placeholder="As per PAN / Incorporation Certificate"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5"
            />
            {fieldErrors.legalName && <p className="mt-1 text-xs text-red-600">{fieldErrors.legalName}</p>}
          </div>

          <div>
            <label htmlFor="tradeName" className="block text-sm font-medium text-stone-800">
              Trade Name <span className="text-stone-400">(optional)</span>
            </label>
            <input
              id="tradeName"
              type="text"
              value={tradeName}
              onChange={(e) => setTradeName(e.target.value)}
              placeholder="Brand / DBA name if different"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5"
            />
          </div>

          <div>
            <label htmlFor="pan" className="block text-sm font-medium text-stone-800">
              Entity PAN <span className="text-red-600">*</span>
            </label>
            <input
              id="pan"
              type="text"
              required
              maxLength={10}
              value={pan}
              onChange={(e) => setPan(e.target.value.toUpperCase())}
              placeholder="AAACR1234F"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-mono uppercase"
            />
            {fieldErrors.pan && <p className="mt-1 text-xs text-red-600">{fieldErrors.pan}</p>}
          </div>

          <div>
            <label htmlFor="gstin" className="block text-sm font-medium text-stone-800">
              GSTIN <span className="text-stone-400">(optional)</span>
            </label>
            <input
              id="gstin"
              type="text"
              maxLength={15}
              value={gstin}
              onChange={(e) => setGstin(e.target.value.toUpperCase())}
              placeholder="27AAACR1234F1Z5"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-mono uppercase"
            />
            {fieldErrors.gstin && <p className="mt-1 text-xs text-red-600">{fieldErrors.gstin}</p>}
          </div>

          {selectedRule?.requiresCin && (
            <div>
              <label htmlFor="cin" className="block text-sm font-medium text-stone-800">
                CIN <span className="text-red-600">*</span>
              </label>
              <input
                id="cin"
                type="text"
                required
                maxLength={21}
                value={cin}
                onChange={(e) => setCin(e.target.value.toUpperCase())}
                placeholder="U12345MH2020PTC123456"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-mono uppercase"
              />
              {fieldErrors.cin && <p className="mt-1 text-xs text-red-600">{fieldErrors.cin}</p>}
            </div>
          )}

          {selectedRule?.requiresLlpin && (
            <div>
              <label htmlFor="llpin" className="block text-sm font-medium text-stone-800">
                LLPIN <span className="text-red-600">*</span>
              </label>
              <input
                id="llpin"
                type="text"
                required
                maxLength={10}
                value={llpin}
                onChange={(e) => setLlpin(e.target.value.toUpperCase())}
                placeholder="AAA-1234"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-mono uppercase"
              />
              {fieldErrors.llpin && <p className="mt-1 text-xs text-red-600">{fieldErrors.llpin}</p>}
            </div>
          )}

          <div>
            <label htmlFor="incorporationDate" className="block text-sm font-medium text-stone-800">
              Incorporation / Start Date <span className="text-red-600">*</span>
            </label>
            <input
              id="incorporationDate"
              type="date"
              required
              value={incorporationDate}
              onChange={(e) => setIncorporationDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5"
            />
          </div>

          <div>
            <label htmlFor="industry" className="block text-sm font-medium text-stone-800">
              Industry / Sector <span className="text-red-600">*</span>
            </label>
            <input
              id="industry"
              type="text"
              required
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="e.g., Manufacturing, Trading, IT Services"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="businessActivity" className="block text-sm font-medium text-stone-800">
              Primary Business Activity <span className="text-red-600">*</span>
            </label>
            <input
              id="businessActivity"
              type="text"
              required
              value={businessActivity}
              onChange={(e) => setBusinessActivity(e.target.value)}
              placeholder="Brief description of core products or services"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5"
            />
          </div>

          <div>
            <label htmlFor="turnoverBand" className="block text-sm font-medium text-stone-800">
              Annual Turnover Band
            </label>
            <select
              id="turnoverBand"
              value={turnoverBand}
              onChange={(e) => setTurnoverBand(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5"
            >
              <option value="">Select turnover band</option>
              {(config?.turnoverBands || []).map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="employeeCount" className="block text-sm font-medium text-stone-800">
              Team Size <span className="text-stone-400">(optional)</span>
            </label>
            <input
              id="employeeCount"
              type="text"
              inputMode="numeric"
              value={employeeCount}
              onChange={(e) => setEmployeeCount(e.target.value.replace(/\D/g, ''))}
              placeholder="e.g., 25"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5"
            />
          </div>
        </div>
      </div>

      {/* Section B: Registered Office Address */}
      <div className="space-y-4">
        <div className="border-b border-stone-200 pb-2">
          <h3 className="text-base font-bold text-stone-900">Registered Office Address</h3>
          <p className="text-xs text-stone-500">Official business address as per registration records.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="reg-line1" className="block text-sm font-medium text-stone-800">
              Street Address <span className="text-red-600">*</span>
            </label>
            <input
              id="reg-line1"
              type="text"
              required
              autoComplete="address-line1"
              value={registered.line1}
              onChange={(e) => setRegistered({ ...registered, line1: e.target.value })}
              placeholder="Building, Street, Area"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5"
            />
          </div>

          <div>
            <label htmlFor="reg-city" className="block text-sm font-medium text-stone-800">
              City <span className="text-red-600">*</span>
            </label>
            <input
              id="reg-city"
              type="text"
              required
              autoComplete="address-level2"
              value={registered.city}
              onChange={(e) => setRegistered({ ...registered, city: e.target.value })}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5"
            />
          </div>

          <div>
            <label htmlFor="reg-state" className="block text-sm font-medium text-stone-800">
              State / UT <span className="text-red-600">*</span>
            </label>
            <select
              id="reg-state"
              required
              autoComplete="address-level1"
              value={registered.state}
              onChange={(e) => setRegistered({ ...registered, state: e.target.value })}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5"
            >
              <option value="">Select state</option>
              {states.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="reg-pin" className="block text-sm font-medium text-stone-800">
              PIN Code <span className="text-red-600">*</span>
            </label>
            <input
              id="reg-pin"
              type="text"
              inputMode="numeric"
              autoComplete="postal-code"
              pattern="[1-9][0-9]{5}"
              maxLength={6}
              required
              value={registered.pinCode}
              onChange={(e) =>
                setRegistered({ ...registered, pinCode: e.target.value.replace(/\D/g, '').slice(0, 6) })
              }
              placeholder="6-digit PIN"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-mono"
            />
          </div>

          <div>
            <label htmlFor="reg-line2" className="block text-sm font-medium text-stone-800">
              Landmark <span className="text-stone-400">(optional)</span>
            </label>
            <input
              id="reg-line2"
              type="text"
              autoComplete="address-line2"
              value={registered.line2 || ''}
              onChange={(e) => setRegistered({ ...registered, line2: e.target.value })}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5"
            />
          </div>
        </div>

        {/* Compact toggles for additional addresses */}
        <div className="flex flex-col gap-2.5 rounded-xl bg-stone-50 p-4">
          <label className="flex items-center gap-2.5 text-sm text-stone-800">
            <input
              type="checkbox"
              checked={commSame}
              onChange={(e) => setCommSame(e.target.checked)}
            />
            Communication address is the same as Registered Office
          </label>
          <label className="flex items-center gap-2.5 text-sm text-stone-800">
            <input
              type="checkbox"
              checked={hasOperating}
              onChange={(e) => setHasOperating(e.target.checked)}
            />
            Add a different Operating / Branch address
          </label>
        </div>

        {!commSame && (
          <div className="grid gap-3 rounded-xl border border-stone-200 p-4 sm:grid-cols-2">
            <p className="text-xs font-bold uppercase tracking-wide text-stone-500 sm:col-span-2">
              Communication Address
            </p>
            <input
              type="text"
              required
              placeholder="Street Address *"
              value={communication.line1}
              onChange={(e) => setCommunication({ ...communication, line1: e.target.value })}
              className="rounded-xl border border-stone-300 px-3.5 py-2.5 sm:col-span-2"
            />
            <input
              type="text"
              required
              placeholder="City *"
              value={communication.city}
              onChange={(e) => setCommunication({ ...communication, city: e.target.value })}
              className="rounded-xl border border-stone-300 px-3.5 py-2.5"
            />
            <select
              required
              value={communication.state}
              onChange={(e) => setCommunication({ ...communication, state: e.target.value })}
              className="rounded-xl border border-stone-300 bg-white px-3.5 py-2.5"
            >
              <option value="">State *</option>
              {states.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              placeholder="6-digit PIN *"
              value={communication.pinCode}
              onChange={(e) =>
                setCommunication({
                  ...communication,
                  pinCode: e.target.value.replace(/\D/g, '').slice(0, 6),
                })
              }
              className="rounded-xl border border-stone-300 px-3.5 py-2.5 font-mono"
            />
          </div>
        )}

        {hasOperating && (
          <div className="grid gap-3 rounded-xl border border-stone-200 p-4 sm:grid-cols-2">
            <p className="text-xs font-bold uppercase tracking-wide text-stone-500 sm:col-span-2">
              Operating Address
            </p>
            <input
              type="text"
              required
              placeholder="Street Address *"
              value={operating.line1}
              onChange={(e) => setOperating({ ...operating, line1: e.target.value })}
              className="rounded-xl border border-stone-300 px-3.5 py-2.5 sm:col-span-2"
            />
            <input
              type="text"
              required
              placeholder="City *"
              value={operating.city}
              onChange={(e) => setOperating({ ...operating, city: e.target.value })}
              className="rounded-xl border border-stone-300 px-3.5 py-2.5"
            />
            <select
              required
              value={operating.state}
              onChange={(e) => setOperating({ ...operating, state: e.target.value })}
              className="rounded-xl border border-stone-300 bg-white px-3.5 py-2.5"
            >
              <option value="">State *</option>
              {states.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              placeholder="6-digit PIN *"
              value={operating.pinCode}
              onChange={(e) =>
                setOperating({
                  ...operating,
                  pinCode: e.target.value.replace(/\D/g, '').slice(0, 6),
                })
              }
              className="rounded-xl border border-stone-300 px-3.5 py-2.5 font-mono"
            />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-stone-200 pt-5">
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
          {saving ? 'Saving…' : 'Continue to Key People'}
        </button>
      </div>
    </form>
  );
}
