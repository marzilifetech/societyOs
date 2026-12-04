import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';

// The design-system variables (light, dark, senior) and the reduced-motion
// rule. Nothing on the existing pages reads them yet; @marzi/ui-web does.
import '@marzi/tokens/css';
import './globals.css';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { ToastProvider } from '@/components/ui/ToastProvider';

import { Providers } from './providers';

// F3: refreshed sans face — Plus Jakarta Sans has the same weight range as
// Inter but a more contemporary feel, matching the rebrand on mobile apps.
const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-sans',
});

export const metadata: Metadata = {
  title: 'SocietyOS Admin',
  description: 'Society management dashboard',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={jakarta.variable}>
      <body className={`${jakarta.className} bg-gray-50 text-gray-900 antialiased`}>
        <OfflineBanner />
        <Providers>{children}</Providers>
        <ToastProvider />
      </body>
    </html>
  );
}
