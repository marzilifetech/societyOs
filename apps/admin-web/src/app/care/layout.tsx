'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Toaster } from 'sonner';

import { CARE_SCALE_KEY, careScale, type CareScale } from '@/lib/care-scale';
import { useCareAuth } from '@/store/care-auth.store';

/**
 * Resident "Care" portal shell. Renders a phone-width frame (mobile-first,
 * centered on larger screens) and gates every route except /care/login behind
 * a resident session. Kept entirely separate from the admin (authed) layout —
 * no sidebar, no admin chrome.
 */
export default function CareLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const token = useCareAuth((s) => s.token);
  const [mounted, setMounted] = useState(false);
  const [scale, setScale] = useState<CareScale>('default');

  // Public routes that must render WITHOUT a session: the OTP login and the
  // app→web seamless-entry handoff (which establishes the session itself).
  const isPublic = pathname === '/care/login' || pathname === '/care/enter';

  useEffect(() => setMounted(true), []);

  // The app's senior mode, from ?scale= on the way in and remembered after.
  // Read on every page: the query string is only on the first.
  useEffect(() => {
    try {
      const next = careScale(
        new URLSearchParams(window.location.search).get('scale'),
        localStorage.getItem(CARE_SCALE_KEY),
      );
      localStorage.setItem(CARE_SCALE_KEY, next);
      setScale(next);
    } catch (err) {
      // Storage refused (private mode): the scale still applies to this page.
      console.warn('[care] could not remember the display scale', err);
    }
  }, [pathname]);

  useEffect(() => {
    if (!mounted) return;
    if (!token && !isPublic) {
      router.replace('/care/login');
    }
  }, [mounted, token, isPublic, router]);

  // Until the persisted store has hydrated we don't know auth state; render a
  // neutral frame to avoid a flash of the wrong screen.
  const gateReady = mounted && (isPublic || !!token);

  return (
    // The frame is the app's: ivory canvas, phone width, on the website's
    // parchment when a wider screen shows round it. data-scale="senior" swaps
    // in the senior palette (tokens.css).
    <div data-scale={scale} className="min-h-screen bg-band-subtle text-foreground">
      <div className="relative mx-auto min-h-screen max-w-md bg-background shadow-card">
        {gateReady ? children : <div className="min-h-screen bg-background" />}
      </div>
      <Toaster position="top-center" richColors closeButton />
    </div>
  );
}
