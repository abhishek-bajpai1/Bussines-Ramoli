'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowLeft,
  Bell,
  FileText,
  Send,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { TrackingResponse } from '@/lib/types';
import { StatusBadge } from '@/components/ui/StatusBadge';

function TrackingContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const justSubmitted = searchParams.get('submitted') === '1';

  const [data, setData] = useState<TrackingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [submittingReq, setSubmittingReq] = useState<string | null>(null);

  const loadTracking = useCallback(async () => {
    if (!params?.id) return;
    try {
      setLoading(true);
      const res = await apiFetch<TrackingResponse>(`/api/applications/${params.id}/tracking`);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load tracking details.');
    } finally {
      setLoading(false);
    }
  }, [params?.id]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/auth');
      return;
    }
    if (user) {
      loadTracking();
    }
  }, [user, authLoading, router, loadTracking]);

  const handleRespond = async (reqId: string) => {
    const text = (responses[reqId] || '').trim();
    if (text.length < 5) {
      setError('Please enter a brief explanation of your update before submitting.');
      return;
    }
    setError(null);
    setSubmittingReq(reqId);
    try {
      await apiFetch(`/api/applications/${params.id}/requests/${reqId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ customerResponse: text }),
      });
      await loadTracking();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to submit response.');
    } finally {
      setSubmittingReq(null);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 text-center text-sm text-stone-500">
        Loading application status…
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
          {error || 'Application not found.'}
        </div>
      </div>
    );
  }

  const { application, consent, requests, notifications } = data;
  const openRequests = requests.filter((r) => r.status === 'OPEN');

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-stone-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to My Applications
      </Link>

      {justSubmitted && (
        <div
          role="status"
          className="mt-5 flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950"
        >
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold">Application Submitted Successfully!</h2>
            <p className="mt-1 text-sm">
              Your application reference is{' '}
              <span className="font-mono font-bold">{application.referenceNumber}</span>. You can
              bookmark this page or sign in anytime to track progress.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Status Header Card */}
      <section className="mt-6 rounded-2xl border border-amber-900/15 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs font-semibold text-stone-500">
              APPLICATION REFERENCE: {application.referenceNumber}
            </p>
            <h1 className="mt-1 font-serif text-2xl font-bold text-stone-900">
              {application.businessName}
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-stone-600">
              {application.statusDescription}
            </p>
          </div>
          <StatusBadge status={application.status} label={application.statusLabel} />
        </div>

        <dl className="mt-6 grid gap-4 border-t border-stone-100 pt-5 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-stone-500">Submitted On</dt>
            <dd className="font-medium text-stone-900">
              {application.submittedAt
                ? new Date(application.submittedAt).toLocaleString('en-IN')
                : 'Not yet submitted'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">Declaration Signatory</dt>
            <dd className="font-medium text-stone-900">
              {consent ? `${consent.signatoryName} (${consent.declarationVersion})` : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">Last Updated</dt>
            <dd className="font-medium text-stone-900">
              {new Date(application.updatedAt).toLocaleString('en-IN')}
            </dd>
          </div>
        </dl>
      </section>

      {/* Action Required Requests */}
      {openRequests.length > 0 && (
        <section className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 p-6">
          <div className="flex items-center gap-2 text-amber-950">
            <AlertTriangle className="h-5 w-5 text-amber-700" aria-hidden="true" />
            <h2 className="text-lg font-bold">Action Required from You ({openRequests.length})</h2>
          </div>

          <div className="mt-4 space-y-4">
            {openRequests.map((reqItem) => (
              <div key={reqItem.id} className="rounded-xl border border-amber-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-stone-900">{reqItem.title}</h3>
                  {reqItem.requestType === 'DOCUMENT' && (
                    <Link
                      href={`/applications/${application.id}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#b8860b] underline"
                    >
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      Upload / Replace Document
                    </Link>
                  )}
                </div>
                <p className="mt-1.5 text-sm text-stone-600">{reqItem.description}</p>

                <div className="mt-4">
                  <label htmlFor={`resp-${reqItem.id}`} className="block text-xs font-semibold text-stone-700">
                    Your Response / Confirmation
                  </label>
                  <textarea
                    id={`resp-${reqItem.id}`}
                    rows={2}
                    value={responses[reqItem.id] || ''}
                    onChange={(e) =>
                      setResponses((prev) => ({ ...prev, [reqItem.id]: e.target.value }))
                    }
                    placeholder="Describe the update or confirm the replacement document has been uploaded..."
                    className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
                  />
                  <button
                    type="button"
                    disabled={submittingReq === reqItem.id}
                    onClick={() => handleRespond(reqItem.id)}
                    className="mt-2 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#b8860b] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9a6f06] disabled:opacity-60"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    {submittingReq === reqItem.id ? 'Submitting…' : 'Submit Response'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Status Timeline & Notifications */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-amber-900/10 bg-white p-6 shadow-2xs">
          <h2 className="flex items-center gap-2 text-base font-bold text-stone-900">
            <Clock className="h-4 w-4 text-[#b8860b]" aria-hidden="true" />
            Application Timeline
          </h2>
          <ol className="mt-5 space-y-4 border-l-2 border-amber-200 pl-4">
            {[...application.statusHistory].reverse().map((entry, idx) => (
              <li key={idx} className="relative">
                <span className="absolute -left-[23px] top-1 h-3 w-3 rounded-full border-2 border-white bg-[#b8860b]" />
                <p className="text-sm font-semibold text-stone-900">{entry.label}</p>
                <p className="mt-0.5 text-xs text-stone-600">{entry.message}</p>
                <p className="mt-1 text-[11px] text-stone-400">
                  {new Date(entry.occurredAt).toLocaleString('en-IN')}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section className="rounded-2xl border border-amber-900/10 bg-white p-6 shadow-2xs">
          <h2 className="flex items-center gap-2 text-base font-bold text-stone-900">
            <Bell className="h-4 w-4 text-[#b8860b]" aria-hidden="true" />
            Customer Notifications
          </h2>
          {notifications.length === 0 ? (
            <p className="mt-4 text-xs text-stone-500">No notifications recorded yet.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {notifications.map((n, idx) => (
                <li key={idx} className="rounded-xl border border-stone-100 bg-stone-50 p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-stone-900">{n.subject}</span>
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                      {n.channel}
                    </span>
                  </div>
                  <p className="mt-1 text-stone-600">{n.bodyPreview}</p>
                  <p className="mt-1 text-[11px] text-stone-400">
                    {new Date(n.sentAt).toLocaleString('en-IN')}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

export default function ApplicationTrackingPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-stone-500">Loading tracking…</div>}>
      <TrackingContent />
    </Suspense>
  );
}
