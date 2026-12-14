import { Card, Text } from '@marzi/ui-web';

import { formatMb, PLAY_STORE_URL, type LatestResult } from '@/lib/staff-app-release';

// The pill look of @marzi/ui-web's Button, for a link. Button is a client
// module, so a Server Component cannot call its buttonClasses(); these are
// the same token classes (48px target, 56px for the main action).
const PILL =
  'inline-flex items-center justify-center gap-2 rounded-pill text-center text-label ' +
  'transition duration-fast ease-out-marzi motion-safe:active:scale-press ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';
const PRIMARY = `${PILL} min-h-14 w-full px-8 bg-primary text-primary-foreground shadow-cta hover:bg-emphasis`;
const OUTLINE = `${PILL} min-h-12 px-6 border-2 border-primary-ink text-primary-ink hover:bg-primary/5`;
const LINK = 'text-link underline underline-offset-4 min-h-12 inline-flex items-center';

/**
 * The public staff-app download page's body: the big Download button (the
 * arm64 APK), an "Older phone?" link (armv7), version, size and SHA-256,
 * three install steps, the uninstall-from-Play note, a QR code of the page,
 * and Google Play as the alternative. When latest.json is missing or invalid
 * it says "Download unavailable" and offers Play — never a blank page.
 */
export function StaffAppDownload({
  result,
  qrSvg,
}: {
  result: LatestResult;
  /** The page URL as an SVG QR code, rendered on the server; null if it failed. */
  qrSvg: string | null;
}) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-5 py-4">
          <span
            aria-hidden="true"
            className="inline-flex size-8 items-center justify-center rounded-control bg-primary font-bold text-primary-foreground"
          >
            M
          </span>
          <Text as="span" variant="bodyStrong">
            Marzi Staff
          </Text>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-8 px-5 py-10">
        <section className="space-y-2">
          <Text variant="overline" tone="primary">
            For staff at Marzi communities
          </Text>
          <h1 className="text-title-1">The Marzi Staff app</h1>
          <Text tone="muted">
            Attendance, your tasks, the gate and your shifts — for guards, housekeeping and doctors.
          </Text>
        </section>

        {result.ok ? <Available release={result.release} /> : <Unavailable />}

        {qrSvg ? (
          <section className="flex items-center gap-5">
            <div
              role="img"
              aria-label="QR code for this page — scan it with a phone camera"
              className="size-32 shrink-0 rounded-control border border-border bg-card p-2"
              // Generated on the server from a constant URL by `qrcode`.
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
            <Text tone="muted">
              On a computer? Scan this with the phone you want to install the app on.
            </Text>
          </section>
        ) : null}

        <section className="space-y-3 border-t border-border pt-8">
          <h2 className="text-title-3">Prefer Google Play?</h2>
          <a href={PLAY_STORE_URL} className={OUTLINE} rel="noopener noreferrer">
            Get it on Google Play
          </a>
        </section>

        <Text variant="caption" tone="muted">
          Need help? Ask your society office, or email support@marzi.in.
        </Text>
      </main>
    </div>
  );
}

function Available({ release }: { release: Extract<LatestResult, { ok: true }>['release'] }) {
  const { arm64, armv7 } = release;
  return (
    <>
      <Card padding="lg" className="space-y-4">
        <a href={arm64.url} className={PRIMARY}>
          Download for Android
        </a>
        <Text variant="caption" tone="muted">
          Version {release.versionName} · {formatMb(arm64.bytes)} · Android 7 or later
        </Text>
        {armv7 ? (
          <a href={armv7.url} className={LINK}>
            Older phone? Download this version instead ({formatMb(armv7.bytes)})
          </a>
        ) : null}
        <details className="text-caption text-muted-foreground">
          <summary className="min-h-12 cursor-pointer py-3">Check the file (SHA-256)</summary>
          <code className="block break-all rounded-control bg-muted p-3 font-mono">
            {arm64.sha256}
          </code>
        </details>
      </Card>

      <section className="space-y-3">
        <h2 className="text-title-3">Install in three steps</h2>
        <ol className="list-decimal space-y-2 pl-6 text-body">
          <li>
            Tap <strong>Download for Android</strong>. If your phone warns that the file might be
            harmful, tap <strong>Download anyway</strong>.
          </li>
          <li>
            Open the downloaded file. If asked, allow your browser to install apps, then go back.
          </li>
          <li>
            Tap <strong>Install</strong>, open <strong>Marzi Staff</strong>, and sign in with the
            number your society office registered.
          </li>
        </ol>
      </section>

      <Card variant="tinted" tint="warning" padding="md">
        <Text variant="bodyStrong">Installed from Play? Uninstall it once first.</Text>
        <Text tone="muted">
          Android will not update a Play install from this page. Uninstall Marzi Staff, install it
          from here, and sign in again — your work and attendance are kept on the server.
        </Text>
      </Card>
    </>
  );
}

function Unavailable() {
  return (
    <Card variant="tinted" tint="warning" padding="lg" className="space-y-2">
      <h2 className="text-title-3">Download unavailable</h2>
      <Text>
        The download is not available right now. Install the app from Google Play below, or ask your
        society office.
      </Text>
    </Card>
  );
}
