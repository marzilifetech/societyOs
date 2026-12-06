'use client';

import { CalendarDays, FileText, HeartPulse, Home, LogOut, Pill, Stethoscope } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { Banner, Button, Heading, IconButton, Text, cn } from '@marzi/ui-web';

import { BottomNav, CareBody } from '@/components/care/chrome';
import { returnToResidentApp, useInResidentApp } from '@/lib/care-shell';
import { useCareAuth } from '@/store/care-auth.store';

/** Each tile's icon circle takes a role, so the five read apart without hex. */
const QUICK = [
  {
    href: '/care/medical',
    title: 'Medical',
    desc: 'Doctors and appointments',
    icon: Stethoscope,
    tint: 'bg-band text-primary-ink',
  },
  {
    href: '/care/health',
    title: 'Health',
    desc: 'Vitals, medicines and records',
    icon: HeartPulse,
    tint: 'bg-tone-success text-tone-success-ink',
  },
  {
    href: '/care/medical/appointments',
    title: 'My appointments',
    desc: 'Upcoming and past visits',
    icon: CalendarDays,
    tint: 'bg-tone-info text-tone-info-ink',
  },
  {
    href: '/care/health/medications',
    title: 'Medicines',
    desc: 'Today’s reminders',
    icon: Pill,
    tint: 'bg-tone-warning text-tone-warning-ink',
  },
  {
    href: '/care/health/records',
    title: 'Records',
    desc: 'Reports and documents',
    icon: FileText,
    tint: 'bg-tone-neutral text-tone-neutral-ink',
  },
];

export default function CareHome() {
  const router = useRouter();
  const user = useCareAuth((s) => s.user);
  const clearAuth = useCareAuth((s) => s.clearAuth);
  const pending = user && user.status && user.status !== 'ACTIVE';
  // Inside the resident app this is the portal's first screen, and the session
  // came from the app's own sign-in, so the header action is "go back to the
  // app's Home", not "sign out" — signing out of Care alone left residents on a
  // login page with no way back. A plain browser keeps "Sign out".
  const inApp = useInResidentApp();

  return (
    <>
      {/* Slim, generic top bar — no personal name/society, just the wordmark. */}
      <header className="sticky top-0 z-10 flex min-h-16 items-center justify-between border-b border-border bg-card/95 px-4 backdrop-blur">
        <Text as="span" variant="headline" className="text-primary-ink">
          Marzi Care
        </Text>
        {inApp ? (
          <Button
            tone="ghost"
            size="sm"
            icon={<Home />}
            onPress={returnToResidentApp}
            accessibilityLabel="Back to Home"
            className="-mr-2"
          >
            Home
          </Button>
        ) : (
          <IconButton
            icon={<LogOut />}
            accessibilityLabel="Sign out"
            className="-mr-2"
            onPress={() => {
              clearAuth();
              router.replace('/care/login');
            }}
          />
        )}
      </header>

      <CareBody className="flex flex-col gap-4">
        <Heading level={1} className="text-title-2">
          How can we help?
        </Heading>

        {pending && (
          <Banner
            tone="warning"
            title="Waiting for approval"
            body="Your society admin needs to approve your account before you can book appointments or log health readings."
          />
        )}

        <ul className="grid grid-cols-2 gap-3">
          {QUICK.map((q) => (
            <li key={q.href}>
              <Link
                href={q.href}
                className={cn(
                  'flex h-full flex-col gap-3 rounded-card border border-card-border bg-card p-4 text-card-foreground shadow-card',
                  'transition duration-fast ease-out-marzi hover:shadow-card-raised motion-safe:active:scale-press',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-12 items-center justify-center rounded-control [&_svg]:size-6',
                    q.tint,
                  )}
                >
                  <q.icon />
                </span>
                <span className="flex flex-col gap-0.5">
                  <Text as="span" variant="bodyStrong">
                    {q.title}
                  </Text>
                  <Text as="span" variant="caption" tone="muted">
                    {q.desc}
                  </Text>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </CareBody>

      <BottomNav />
    </>
  );
}
