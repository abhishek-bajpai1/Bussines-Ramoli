'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogOut, LayoutDashboard, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';

export function Navbar() {
  const { user, logout, config } = useAuth();
  const router = useRouter();

  const handleLogout = async () => {
    await logout();
    router.push('/');
  };

  return (
    <header className="sticky top-0 z-30 border-b border-amber-900/10 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2.5 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-3 hover:opacity-95">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/ramoli-logo.png"
            alt="Ramoli Dealers Private Limited"
            className="h-11 w-auto object-contain sm:h-12"
          />
          <span className="hidden border-l border-amber-900/15 pl-3 text-xs font-medium text-stone-600 md:inline-block">
            Business Customer Onboarding
          </span>
        </Link>

        <nav aria-label="Primary navigation" className="flex items-center gap-2 sm:gap-4">
          {config?.support?.phone && (
            <span className="hidden items-center gap-1.5 text-xs text-stone-600 lg:inline-flex">
              <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              Helpdesk: {config.support.phone}
            </span>
          )}

          {user ? (
            <>
              <Link
                href="/dashboard"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-amber-900/20 bg-amber-50/60 px-3 py-1.5 text-sm font-medium text-stone-800 hover:bg-amber-100/70"
              >
                <LayoutDashboard className="h-4 w-4 text-amber-700" aria-hidden="true" />
                <span>My Applications</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-stone-600 hover:bg-stone-100 hover:text-stone-900"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </>
          ) : (
            <Link
              href="/auth"
              className="inline-flex min-h-[40px] items-center rounded-lg bg-[#b8860b] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#9a6f06]"
            >
              Sign in / Start
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
