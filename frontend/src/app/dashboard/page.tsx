'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PlusCircle, ArrowRight, FileText, Eye, AlertCircle } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { ApplicationListItem } from '@/lib/types';
import { StatusBadge } from '@/components/ui/StatusBadge';

export default function DashboardPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [items, setItems] = useState<ApplicationListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadApplications = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiFetch<{ items: ApplicationListItem[] }>('/api/applications?limit=20');
      setItems(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load your applications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/auth');
      return;
    }
    if (user) {
      loadApplications();
    }
  }, [user, authLoading, router, loadApplications]);

  const handleStartNew = async () => {
    setError(null);
    setCreating(true);
    try {
      const res = await apiFetch<{ application: { id: string } }>('/api/applications', {
        method: 'POST',
      });
      router.push(`/applications/${res.application.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create application.');
      setCreating(false);
    }
  };

  if (authLoading || (!user && loading)) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 text-center text-sm text-slate-500">
        Loading your customer portal…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome, {user?.fullName || 'Customer'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your business onboarding applications, resume saved drafts, or track submitted
            applications.
          </p>
        </div>

        <button
          type="button"
          onClick={handleStartNew}
          disabled={creating}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#b8860b] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#9a6f06] disabled:opacity-60"
        >
          <PlusCircle className="h-4 w-4" aria-hidden="true" />
          {creating ? 'Creating Draft…' : 'Start New Application'}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {[1, 2].map((n) => (
            <div key={n} className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white p-6" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <FileText className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900">No applications yet</h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            Start a new business onboarding application. You can save your progress at any step and
            return whenever you are ready.
          </p>
          <button
            type="button"
            onClick={handleStartNew}
            disabled={creating}
            className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#b8860b] px-6 py-3 text-sm font-semibold text-white hover:bg-[#9a6f06]"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Start Your First Application
          </button>
        </div>
      ) : (
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {items.map((item) => {
            const isDraft = item.status === 'DRAFT';
            const isActionRequired = item.status === 'ACTION_REQUIRED';
            const progressPct = isDraft
              ? Math.min(100, Math.round((item.completedSteps.length / 8) * 100))
              : 100;

            return (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-blue-300"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-500">
                      {item.referenceNumber}
                    </span>
                    <StatusBadge status={item.status} label={item.statusLabel} />
                  </div>

                  <h2 className="mt-3 text-lg font-bold text-slate-900">{item.businessName}</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.constitutionLabel || 'Constitution not selected yet'} · Last updated{' '}
                    {new Date(item.updatedAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </p>

                  {isDraft && (
                    <div className="mt-4">
                      <div className="flex justify-between text-xs font-medium text-slate-600">
                        <span>Completion progress</span>
                        <span>{progressPct}%</span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-[#b8860b] transition-all"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-6 flex flex-wrap gap-2.5 border-t border-slate-100 pt-4">
                  {isDraft ? (
                    <Link
                      href={`/applications/${item.id}`}
                      className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#b8860b] px-4 py-2 text-sm font-semibold text-white hover:bg-[#9a6f06]"
                    >
                      Resume Application
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  ) : (
                    <>
                      <Link
                        href={`/applications/${item.id}/track`}
                        className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white ${
                          isActionRequired
                            ? 'bg-amber-600 hover:bg-amber-700'
                            : 'bg-slate-900 hover:bg-slate-800'
                        }`}
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                        {isActionRequired ? 'Respond to Action Required' : 'Track Application'}
                      </Link>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
