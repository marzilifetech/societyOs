'use client';

import { ChevronLeft, Home, Stethoscope, HeartPulse } from 'lucide-react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';

import { Text, cn } from '@marzi/ui-web';

/**
 * Mobile-first app bar. `back` shows a chevron that pops the router; `right`
 * renders an optional trailing action. Sticky so it stays put while the page
 * scrolls under it.
 */
export function CareHeader({
  title,
  subtitle,
  back = false,
  right,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  right?: React.ReactNode;
}) {
  const router = useRouter();
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur">
      <div className="flex min-h-16 items-center gap-3 px-4">
        {back && <BackButton onClick={() => router.back()} label="Back" />}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-headline text-foreground">{title}</h1>
          {subtitle && <p className="truncate text-caption text-muted-foreground">{subtitle}</p>}
        </div>
        {right}
      </div>
    </header>
  );
}

/**
 * Circular bordered chevron — mirrors the native app's back button (40px white
 * circle, hairline border) so the portal feels identical. The circle sits in a
 * 48px hit area: the touch-target floor for this audience.
 */
export function BackButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="group -ml-2 flex size-12 shrink-0 items-center justify-center rounded-pill focus-visible:outline-none"
    >
      <span className="flex size-10 items-center justify-center rounded-pill border border-card-border bg-card text-foreground shadow-card transition-colors group-focus-visible:ring-2 group-focus-visible:ring-ring group-active:bg-muted">
        <ChevronLeft className="h-5 w-5" aria-hidden />
      </span>
    </button>
  );
}

const TABS = [
  { href: '/care', label: 'Home', icon: Home, match: (p: string) => p === '/care' },
  {
    href: '/care/medical',
    label: 'Medical',
    icon: Stethoscope,
    match: (p: string) => p.startsWith('/care/medical'),
  },
  {
    href: '/care/health',
    label: 'Health',
    icon: HeartPulse,
    match: (p: string) => p.startsWith('/care/health'),
  },
];

/** Fixed bottom tab bar. Mounted by the care layout on the main sections. */
export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Care sections"
      className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md border-t border-border bg-card pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="grid grid-cols-3">
        {TABS.map((t) => {
          const active = t.match(pathname);
          return (
            <li key={t.href}>
              {/* 12px at least, and the current tab bold and announced — not
                  marked by colour alone. */}
              <Link
                href={t.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-14 flex-col items-center justify-center gap-0.5 text-caption transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                  active
                    ? 'font-bold text-primary-ink'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <t.icon aria-hidden className="size-6" />
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Consistent page scroll region that clears the bottom nav. */
export function CareBody({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <main className={cn('px-4 pb-28 pt-4', className)}>{children}</main>;
}

/**
 * The bar that holds a screen's main action, pinned above the home indicator.
 * Screens with one use it instead of the bottom tabs.
 */
export function CareFooter({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 flex flex-col gap-2 border-t border-border bg-card/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur">
      {children}
    </div>
  );
}

/** A large labelled shortcut: icon on a role colour, title, one line of help. */
export function CareTile({
  href,
  title,
  desc,
  icon: Icon,
  tint,
}: {
  href: string;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  /** A surface + ink pair, e.g. `bg-tone-info text-tone-info-ink`. */
  tint: string;
}) {
  return (
    <Link
      href={href}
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
          tint,
        )}
      >
        <Icon />
      </span>
      <span className="flex flex-col gap-0.5">
        <Text as="span" variant="bodyStrong">
          {title}
        </Text>
        <Text as="span" variant="caption" tone="muted">
          {desc}
        </Text>
      </span>
    </Link>
  );
}
