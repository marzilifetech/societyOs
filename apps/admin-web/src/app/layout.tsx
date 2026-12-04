import type { Metadata } from 'next';
import { Bricolage_Grotesque } from 'next/font/google';

// The design-system variables (light, dark, senior) and the reduced-motion
// rule: the canvas, ink, ring and @marzi/ui-web all read them.
import '@marzi/tokens/css';
import './globals.css';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { ToastProvider } from '@/components/ui/ToastProvider';

import { Providers } from './providers';

// Design system v2: Bricolage Grotesque, the website's face, for every role.
// A variable font, so one file covers every weight the console uses.
const bricolage = Bricolage_Grotesque({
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
    <html lang="en" className={bricolage.variable}>
      <body className={`${bricolage.className} bg-background text-foreground antialiased`}>
        <OfflineBanner />
        <Providers>{children}</Providers>
        <ToastProvider />
      </body>
    </html>
  );
}
