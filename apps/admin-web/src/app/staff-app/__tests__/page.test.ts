import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { StaffAppDownload } from '@/components/staff-app/StaffAppDownload';
import { PLAY_STORE_URL, STAFF_APK_REVALIDATE_S, type LatestResult } from '@/lib/staff-app-release';

// The real page is rendered below with no download configured, whatever the
// committed constant says — so this test never reaches the network.
vi.mock('@/lib/staff-app-release', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  STAFF_APK_LATEST_URL: null,
}));

// The public download page guards and housekeeping staff install the staff
// app from (the direct APK; Play is the alternative). What would make these
// fail: the big button pointing at anything but the arm64 file; the version,
// size or checksum not shown; a broken latest.json leaving a staff member on
// a blank page with no way to the app; the page moving behind the admin login.

const MB = 1024 * 1024;
const ARM64 = 'https://downloads.example.in/staff/1.0.12-15/marzi-staff-1.0.12-15-arm64-v8a.apk';
const ARMV7 = 'https://downloads.example.in/staff/1.0.12-15/marzi-staff-1.0.12-15-armeabi-v7a.apk';
const QR = '<svg data-testid="qr" viewBox="0 0 10 10"><path d="M0 0h1v1H0z"/></svg>';

const READY: LatestResult = {
  ok: true,
  release: {
    versionName: '1.0.12',
    versionCode: 15,
    publishedAt: '2026-12-13T12:00:00.000Z',
    arm64: { url: ARM64, bytes: 24 * MB, sha256: 'a'.repeat(64) },
    armv7: { url: ARMV7, bytes: 21 * MB, sha256: 'b'.repeat(64) },
  },
};

function render(result: LatestResult, qrSvg: string | null = QR): string {
  return renderToStaticMarkup(createElement(StaffAppDownload, { result, qrSvg }));
}

function anchor(html: string, href: string): string | undefined {
  return html.match(new RegExp(`<a[^>]*href="${href.replace(/[.?]/g, '\\$&')}"[^>]*>.*?</a>`))?.[0];
}

describe('StaffAppDownload', () => {
  it('renders version, size and checksum from latest.json', () => {
    const html = render(READY);
    expect(html).toContain('1.0.12');
    expect(html).toContain('24.0 MB');
    expect(html).toContain('a'.repeat(64));
  });

  it('the primary button is the arm64 file', () => {
    const html = render(READY);
    const button = anchor(html, ARM64);
    expect(button).toContain('Download for Android');
    // The first download link on the page is the arm64 one.
    expect(html.indexOf(ARM64)).toBeLessThan(html.indexOf(ARMV7));
  });

  it('shows the older-phone link to the armv7 file', () => {
    expect(anchor(render(READY), ARMV7)).toMatch(/Older phone/);
  });

  it('no older-phone link when latest.json has no armv7 file', () => {
    const { armv7: _omit, ...arm64Only } = READY.ok ? READY.release : ({} as never);
    const html = render({ ok: true, release: arm64Only });
    expect(html).not.toMatch(/Older phone/);
  });

  it('a failed or invalid latest.json shows "Download unavailable" and the Play link', () => {
    const html = render({ ok: false, reason: 'HTTP 404' });
    expect(html).toContain('Download unavailable');
    expect(anchor(html, PLAY_STORE_URL)).toBeDefined();
    expect(html).not.toContain('Download for Android');
    expect(html).not.toContain('HTTP 404'); // the reason is for logs, not for a guard
  });

  it('offers Play as the alternative when the download is available too', () => {
    expect(anchor(render(READY), PLAY_STORE_URL)).toBeDefined();
  });

  it('tells a Play user to uninstall once first', () => {
    expect(render(READY)).toMatch(/Installed from Play\?[\s\S]*Uninstall it once first/);
  });

  it('lists the install steps', () => {
    const steps = render(READY).match(/<ol[^>]*>([\s\S]*?)<\/ol>/)?.[1] ?? '';
    expect(steps.match(/<li/g)).toHaveLength(3);
  });

  it('renders a QR code for the page, labelled for screen readers', () => {
    const html = render(READY);
    expect(html).toContain('data-testid="qr"');
    expect(html).toMatch(/role="img"[^>]*aria-label="QR code[^"]*"/);
  });

  it('without a QR code, the page still renders', () => {
    expect(render(READY, null)).toContain('Download for Android');
  });
});

describe('/staff-app route', () => {
  const app = fileURLToPath(new URL('../..', import.meta.url));

  it('is public — outside the (authed) group, which signs a visitor in', () => {
    expect(existsSync(`${app}/staff-app/page.tsx`)).toBe(true);
    expect(existsSync(`${app}/(authed)/staff-app`)).toBe(false);
  });

  it('revalidates on the same 5-minute clock as fetchLatest', async () => {
    const page = await import('../page');
    expect(page.revalidate).toBe(STAFF_APK_REVALIDATE_S);
  });

  it('with no download configured, the real page says "Download unavailable" and draws a QR code', async () => {
    const { default: StaffAppPage } = await import('../page');
    const html = renderToStaticMarkup(await StaffAppPage());
    expect(html).toContain('Download unavailable');
    expect(anchor(html, PLAY_STORE_URL)).toBeDefined();
    expect(html).toMatch(/role="img"[^>]*><svg[^>]*viewBox/);
  });
});
