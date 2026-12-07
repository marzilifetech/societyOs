/**
 * Screen states on the web: loading, empty, error, offline, stale, and the
 * messages around them (Banner, Toast).
 *
 * The rules being pinned: a failed load is never shown as an empty list
 * (AUDIT R-45); a failed refresh keeps the last good data on screen; every
 * state change is announced politely from ONE persistent status region (a
 * fresh element is not reliably read); an empty state offers the next step;
 * a banner never relies on colour alone; a toast is announced and stays at
 * least 4 s, longer for longer text.
 */

import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  MIN_TOAST_MS,
  STATE_COPY,
  toastDurationMs,
  type AsyncStateProps,
  type BannerProps,
  type ComponentContract,
  type EmptyStateProps,
  type ErrorStateProps,
  type SkeletonProps,
} from '@marzi/ui-core';

import { AsyncState } from './AsyncState';
import { Banner } from './Banner';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { Skeleton } from './Skeleton';
import { ToastHost, showToast, useToast } from './Toast';

const contracts: [
  ComponentContract<AsyncStateProps>,
  ComponentContract<BannerProps>,
  ComponentContract<EmptyStateProps>,
  ComponentContract<ErrorStateProps>,
  ComponentContract<SkeletonProps>,
] = [AsyncState, Banner, EmptyState, ErrorState, Skeleton];
void contracts;

const empty = { title: 'No visitors yet', body: 'Visitors you approve will show here.' };

/** The words on screen, not their copy in the screen-reader status line. */
const shown = (text: string) =>
  screen.getByText(text, { ignore: '[role="status"], script, style' });
const notShown = (text: string) =>
  screen.queryByText(text, { ignore: '[role="status"], script, style' });

function List() {
  return <ul aria-label="Visitors">{/* rows */}</ul>;
}

describe('AsyncState', () => {
  it('never shows a failed load as an empty list', async () => {
    const onRetry = vi.fn();
    render(
      <AsyncState state="error" empty={empty} onRetry={onRetry}>
        <List />
      </AsyncState>,
    );
    expect(shown(STATE_COPY.error.title)).toBeInTheDocument();
    expect(notShown(empty.title)).toBeNull();
    expect(screen.queryByRole('list')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: STATE_COPY.retry }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('says “offline” when that is the reason, not that something broke', () => {
    render(
      <AsyncState state="offline" empty={empty}>
        <List />
      </AsyncState>,
    );
    expect(shown(STATE_COPY.offline.title)).toBeInTheDocument();
    expect(notShown(STATE_COPY.error.title)).toBeNull();
  });

  it('shows the skeleton it is given while loading, and is busy', () => {
    render(
      <AsyncState state="loading" empty={empty} loading={<p>Skeleton rows</p>} testID="async">
        <List />
      </AsyncState>,
    );
    expect(screen.getByText('Skeleton rows')).toBeInTheDocument();
    expect(screen.getByTestId('async')).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('keeps the last good data on screen when a refresh fails, and says so', async () => {
    const onRetry = vi.fn();
    render(
      <AsyncState state="stale" empty={empty} onRetry={onRetry}>
        <List />
      </AsyncState>,
    );
    expect(screen.getByRole('list', { name: 'Visitors' })).toBeInTheDocument();
    expect(shown(STATE_COPY.stale)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: STATE_COPY.retry }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('never blanks content while it refreshes', () => {
    render(
      <AsyncState state="refreshing" empty={empty} testID="async">
        <List />
      </AsyncState>,
    );
    expect(screen.getByRole('list', { name: 'Visitors' })).toBeInTheDocument();
    expect(screen.getByTestId('async')).toHaveAttribute('aria-busy', 'true');
  });

  it('offers the next step when there is genuinely nothing', async () => {
    const onPress = vi.fn();
    render(
      <AsyncState state="empty" empty={{ ...empty, action: { label: 'Invite a guest', onPress } }}>
        <List />
      </AsyncState>,
    );
    expect(shown(empty.title)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Invite a guest' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('announces each change from one persistent status region', () => {
    const { rerender } = render(
      <AsyncState state="loading" empty={empty}>
        <List />
      </AsyncState>,
    );
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent(STATE_COPY.loading);

    rerender(
      <AsyncState state="error" empty={empty}>
        <List />
      </AsyncState>,
    );
    // The SAME element: a newly inserted region is not reliably read out.
    expect(screen.getByRole('status')).toBe(status);
    expect(status).toHaveTextContent(STATE_COPY.error.title);

    rerender(
      <AsyncState state="ready" empty={empty}>
        <List />
      </AsyncState>,
    );
    expect(screen.getByRole('status')).toBe(status);
    expect(status).toBeEmptyDOMElement();
    expect(screen.getByRole('list', { name: 'Visitors' })).toBeInTheDocument();
  });
});

describe('EmptyState and ErrorState', () => {
  it('an empty state says what is missing, and its picture is decorative', () => {
    render(<EmptyState title="No notices" body="New notices will appear here." />);
    expect(screen.getByText('No notices')).toBeInTheDocument();
    expect(screen.getByText('New notices will appear here.')).toBeInTheDocument();
    expect(document.querySelector('svg')?.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  // A dense page (the admin dashboard) has many sections; a 64 px picture in
  // each empty one turned a new society's first screen into blank space.
  it('a compact empty state is one row, and keeps its words, its action and a decorative icon', async () => {
    const onPress = vi.fn();
    render(
      <EmptyState
        compact
        testID="quiet"
        title="No service requests yet"
        body="Requests from residents appear here."
        action={{ label: 'Open requests', onPress }}
      />,
    );
    const root = screen.getByTestId('quiet');
    expect(root.className).toMatch(/\bflex-row\b/);
    expect(root.className).not.toMatch(/\bpy-8\b/);
    expect(screen.getByText('No service requests yet')).toBeInTheDocument();
    expect(screen.getByText('Requests from residents appear here.')).toBeInTheDocument();
    expect(root.querySelector('svg')?.closest('[aria-hidden="true"]')).not.toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Open requests' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('AsyncState passes a compact empty state through', () => {
    render(
      <AsyncState state="empty" empty={{ title: 'Nothing yet', compact: true, testID: 'e' }}>
        <List />
      </AsyncState>,
    );
    expect(screen.getByTestId('e').className).toMatch(/\bflex-row\b/);
  });

  it('an error state takes the screen’s own words when it has them', () => {
    render(<ErrorState title="Couldn’t load your bills" body="Pull down to try again." />);
    expect(screen.getByText('Couldn’t load your bills')).toBeInTheDocument();
    expect(screen.getByText('Pull down to try again.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('Banner', () => {
  it('carries an icon as well as a colour, and announces politely', () => {
    render(<Banner tone="success" title="Payment received" body="Thank you." />);
    const banner = screen.getByRole('status');
    expect(banner).toHaveTextContent('Payment received');
    expect(banner).toHaveClass('bg-tone-success', 'text-tone-success-ink');
    expect(banner.querySelector('svg')?.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('interrupts only for danger', () => {
    render(<Banner tone="danger" title="SOS could not be sent" />);
    expect(screen.getByRole('alert')).toHaveTextContent('SOS could not be sent');
  });

  it('offers its action and a named dismiss', async () => {
    const onPress = vi.fn();
    const onDismiss = vi.fn();
    render(
      <Banner
        tone="info"
        title="New version available"
        action={{ label: 'Update now', onPress }}
        onDismiss={onDismiss}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Update now' }));
    await userEvent.click(screen.getByRole('button', { name: STATE_COPY.dismiss }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('Skeleton', () => {
  it('is shaped like the content, and hidden from screen readers', () => {
    render(<Skeleton width="60%" height={20} testID="bone" />);
    const bone = screen.getByTestId('bone');
    expect(bone).toHaveAttribute('aria-hidden', 'true');
    expect(bone).toHaveStyle({ width: '60%', height: '20px' });
    expect(bone).toHaveClass('bg-skeleton');
  });
});

describe('Toast', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function SaveButton({ message }: { message: string }) {
    const toast = useToast();
    return (
      <button type="button" onClick={() => toast.show({ message, tone: 'success' })}>
        Save
      </button>
    );
  }

  it('is announced, and stays at least 4 s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(
      <ToastHost>
        <SaveButton message="Saved" />
      </ToastHost>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const message = await screen.findByText('Saved');
    expect(message.closest('[aria-live="polite"]')).not.toBeNull();

    await act(async () => {
      vi.advanceTimersByTime(MIN_TOAST_MS - 500);
    });
    expect(screen.getByText('Saved')).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    await vi.waitFor(() => expect(screen.queryByText('Saved')).toBeNull());
  });

  it('stays longer for a longer message', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const long =
      'Your request has been sent to the society office. Someone will call you back today.';
    render(<ToastHost />);
    act(() => showToast({ message: long }));
    await screen.findByText(long);

    await act(async () => {
      vi.advanceTimersByTime(MIN_TOAST_MS + 500);
    });
    expect(screen.getByText(long)).toBeInTheDocument();
    expect(toastDurationMs({ message: long })).toBeGreaterThan(MIN_TOAST_MS + 500);
  });

  it('offers its action as a real button', async () => {
    const onPress = vi.fn();
    render(<ToastHost />);
    act(() => showToast({ message: 'Visitor approved', action: { label: 'Undo', onPress } }));
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
