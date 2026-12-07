/**
 * The "No internet connection" strip on the web, and the hook that decides
 * when it shows.
 *
 * What would make these fail: the strip losing its status role (a screen
 * reader would not hear that the page went offline); the warning colour
 * becoming the only signal (no words, or the icon read aloud as noise); the
 * hook missing an `offline` or `online` event, or ignoring the browser's
 * state at mount (a page opened offline would show nothing); the hook
 * reading `navigator` during a server render (Next.js renders it first).
 */
import { act, render, renderHook, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ComponentContract, OfflineBannerProps } from '@marzi/ui-core';

import { OfflineBanner, useOnlineStatus } from './OfflineBanner';

const contract: ComponentContract<OfflineBannerProps> = OfflineBanner;
void contract;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('OfflineBanner', () => {
  it('says the connection is gone, in words, as a status message', () => {
    render(<OfflineBanner />);
    const strip = screen.getByRole('status');
    expect(strip).toHaveTextContent(/no internet connection/i);
    expect(strip).toHaveAttribute('data-testid', 'network-banner');
  });

  it('draws in the warning tone, and keeps its icon out of the spoken text', () => {
    render(<OfflineBanner />);
    const strip = screen.getByRole('status');
    expect(strip.className).toMatch(/\bbg-tone-warning\b/);
    expect(strip.className).toMatch(/\btext-tone-warning-ink\b/);
    const icon = strip.querySelector('svg');
    expect(icon).not.toBeNull();
    expect(icon).toHaveAttribute('aria-hidden', 'true');
  });

  it('takes a placement from the app', () => {
    render(<OfflineBanner className="fixed inset-x-0 top-0" testID="offline" />);
    expect(screen.getByTestId('offline').className).toMatch(/\bfixed\b/);
  });
});

describe('useOnlineStatus', () => {
  it('follows the browser going offline and coming back', () => {
    const { result } = renderHook(() => useOnlineStatus());
    expect(result.current).toBe(true);

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(result.current).toBe(false);

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(result.current).toBe(true);
  });

  it('is offline from the start when the page opens without a connection', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const { result } = renderHook(() => useOnlineStatus());
    expect(result.current).toBe(false);
  });

  it('counts as online during a server render, so no strip flashes at everyone', () => {
    function Probe() {
      return <span>{useOnlineStatus() ? 'online' : 'offline'}</span>;
    }
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(renderToString(<Probe />)).toContain('online');
  });
});
