'use client';

import { HeartPulse, AlertCircle } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';

import { Button, Heading, Spinner, Text } from '@marzi/ui-web';

import { CARE_API_BASE } from '@/lib/care-api';
import { returnToResidentApp, useInResidentApp } from '@/lib/care-shell';
import { useCareAuth, type CareUser } from '@/store/care-auth.store';

/**
 * Seamless entry from the mobile app. The app mints a one-time handoff token
 * (POST /auth/care-handoff) and opens this page with it; we exchange it for a
 * real resident session and drop straight into /care — no second OTP.
 *
 * Uses a raw fetch (not careApi) so a bad/expired token shows a friendly
 * "reopen from the app" screen instead of the client's silent 401→login bounce.
 */
function EnterInner() {
  const router = useRouter();
  const inApp = useInResidentApp();
  const params = useSearchParams();
  const setAuth = useCareAuth((s) => s.setAuth);
  const [error, setError] = useState<string | null>(null);
  const ran = useRef(false);

  const token = params.get('t') ?? params.get('token') ?? '';

  useEffect(() => {
    if (ran.current) return; // exchange is one-shot — never fire twice
    ran.current = true;

    // Resilience: if a session already exists (e.g. the WebView reloaded this
    // URL after the token was consumed), don't re-exchange — just go in.
    if (typeof window !== 'undefined' && localStorage.getItem('care_token')) {
      router.replace('/care');
      return;
    }

    if (!token) {
      setError('This link is missing its sign-in code. Please reopen it from the app.');
      return;
    }

    (async () => {
      try {
        const res = await fetch(`${CARE_API_BASE}/auth/care-handoff/exchange`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        });
        const json = await res.json().catch(() => ({}));
        const data = (json?.data ?? json) as {
          accessToken?: string;
          refreshToken?: string;
          user?: Partial<CareUser>;
        };
        if (!res.ok || !data?.accessToken || !data?.refreshToken || !data?.user?.id) {
          const msg =
            json?.error?.message || 'This sign-in link has expired. Please reopen it from the app.';
          throw new Error(msg);
        }
        setAuth(data.accessToken, data.refreshToken, {
          id: data.user.id!,
          name: data.user.name ?? '',
          phone: data.user.phone ?? '',
          role: data.user.role ?? 'RESIDENT',
          status: data.user.status ?? 'ACTIVE',
          societyId: data.user.societyId ?? '',
          societyName: data.user.societyName,
        });
        router.replace('/care');
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not sign you in. Please try again.');
      }
    })();
  }, [token, setAuth, router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-primary px-8 text-center text-primary-foreground">
      <div
        aria-hidden="true"
        className="flex size-14 items-center justify-center rounded-card bg-primary-foreground/15 [&_svg]:size-7"
      >
        {error ? <AlertCircle /> : <HeartPulse />}
      </div>
      {!error ? (
        <>
          <Text variant="headline">Signing you in…</Text>
          <Spinner label="Signing you in" className="text-primary-foreground" />
        </>
      ) : (
        <>
          <Heading level={1} className="text-headline text-primary-band-foreground">
            We couldn’t sign you in
          </Heading>
          <Text variant="body" className="max-w-xs text-primary-foreground/80">
            {error}
          </Text>
          <div className="mt-2 flex w-full max-w-xs flex-col gap-3">
            <Button
              tone="inverse"
              size="lg"
              fullWidth
              onPress={() => router.replace('/care/login')}
            >
              Sign in with a code instead
            </Button>
            {inApp && (
              <Button
                tone="ghost"
                size="lg"
                fullWidth
                onPress={returnToResidentApp}
                className="text-primary-foreground hover:bg-primary-foreground/10"
              >
                Back to the app
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default function CareEnterPage() {
  return (
    <Suspense fallback={null}>
      <EnterInner />
    </Suspense>
  );
}
