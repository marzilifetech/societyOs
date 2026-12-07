import Link from 'next/link';
import type { ReactNode } from 'react';

/**
 * Branded, login-free shell for the public legal pages (Privacy Policy +
 * Account Deletion). Lives OUTSIDE the (authed) route group, so it is reachable
 * without authentication — required by the App Store / Play Store, which crawl
 * these URLs anonymously.
 */
export function LegalShell({
  title,
  subtitle,
  updated,
  children,
}: {
  title: string;
  subtitle?: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-5 py-4">
          <span
            aria-hidden="true"
            className="inline-flex size-8 items-center justify-center rounded-control bg-primary font-bold text-primary-foreground"
          >
            M
          </span>
          <span className="text-bodyStrong">Marzi · SocietyOS</span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-10">
        <h1 className="text-title-1">{title}</h1>
        {subtitle ? <p className="mt-2 text-body text-muted-foreground">{subtitle}</p> : null}
        <p className="mt-1 text-caption text-muted-foreground">Last updated: {updated}</p>

        <div className="mt-8 space-y-8">{children}</div>

        <footer className="mt-14 border-t border-border pt-6 text-caption text-muted-foreground">
          <p>
            Questions? Email{' '}
            <a
              href="mailto:support@marzi.in"
              className="font-semibold text-link underline-offset-2 hover:text-link-hover hover:underline"
            >
              support@marzi.in
            </a>
            .
          </p>
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
            <Link href="/support" className="text-link hover:underline">
              Support
            </Link>
            <Link href="/privacy-policy" className="text-link hover:underline">
              Privacy Policy
            </Link>
            <Link href="/account-deletion" className="text-link hover:underline">
              Delete Account
            </Link>
          </p>
          <p className="mt-3">© 2026 Marzi. All rights reserved.</p>
        </footer>
      </main>
    </div>
  );
}

/** Section heading used inside the legal pages. */
export function H2({ children }: { children: ReactNode }) {
  return <h2 className="text-headline">{children}</h2>;
}

/** Body paragraph. */
export function P({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-body text-foreground">{children}</p>;
}

/** Bulleted list. */
export function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="mt-3 list-disc space-y-2 pl-5 text-body text-foreground marker:text-muted-foreground">
      {items.map((it, i) => (
        <li key={i}>{it}</li>
      ))}
    </ul>
  );
}
