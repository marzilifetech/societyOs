'use client';

import { ChevronLeft, Home, Stethoscope, HeartPulse } from 'lucide-react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';

import { cn } from '@/components/primitives';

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
    <header className="sticky top-0 z-20 border-b border-gray-100 bg-white/95 backdrop-blur">
      <div className="flex h-14 items-center gap-3 px-4">
        {back && <BackButton onClick={() => router.back()} label="Back" />}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[16px] font-semibold leading-tight text-gray-950">
            {title}
          </h1>
          {subtitle && <p className="truncate text-[12px] text-gray-500">{subtitle}</p>}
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
      className="group -ml-2 flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-full border border-black/[0.07] bg-white text-gray-900 shadow-sm transition-colors group-active:bg-gray-50">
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
    <nav className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md border-t border-gray-100 bg-white pb-[env(safe-area-inset-bottom)]">
      <ul className="grid grid-cols-3">
        {TABS.map((t) => {
          const active = t.match(pathname);
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                className={cn(
                  'flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium transition-colors',
                  active ? 'text-primary-700' : 'text-gray-400 hover:text-gray-600',
                )}
              >
                <t.icon className="h-5 w-5" />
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
