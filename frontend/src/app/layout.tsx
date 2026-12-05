import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/lib/auth-context';
import { Navbar } from '@/components/layout/Navbar';

export const metadata: Metadata = {
  title: 'Ramoli Dealers Private Limited | Business Customer Onboarding Portal',
  description:
    'Complete your Ramoli Finance business customer onboarding online — submit business details, directors, signatories, ownership, and supporting KYC documents securely.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <AuthProvider>
          <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="flex-1">{children}</main>
            <footer className="border-t border-amber-900/10 bg-white py-6 text-center text-xs text-stone-500">
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                Ramoli Dealers Private Limited · Business Customer Onboarding Portal · Secure Customer Self-Service (India)
              </div>
            </footer>
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}
