/**
 * apps/resident-app/src/components/ErrorCard.tsx — the "couldn't load" card
 * 26 resident screens show when a load fails: a design-system card around
 * ui-native's ErrorState.
 *
 * What would make these fail: a screen's own reassurance ("your requests are
 * safe") replaced by generic copy; no way to try again; the offline case
 * blamed on the app instead of the connection; the office hint dropped.
 */

import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { STATE_COPY } from '@marzi/ui-core';

import { ErrorCard } from '../src/components/ErrorCard';

afterEach(() => {
  act(() => onlineManager.setOnline(true));
});

describe('ErrorCard', () => {
  it('says the load failed, and reassures by default', () => {
    const { getByText } = render(<ErrorCard />);
    expect(getByText(STATE_COPY.error.title)).toBeTruthy();
    expect(getByText(/Something didn't load/)).toBeTruthy();
  });

  it('shows the screen’s own message', () => {
    const { getByText } = render(<ErrorCard message="Your requests couldn't be loaded." />);
    expect(getByText("Your requests couldn't be loaded.")).toBeTruthy();
  });

  it('says who to contact if it keeps happening', () => {
    const { getByText } = render(<ErrorCard />);
    expect(getByText(/If this keeps happening/)).toBeTruthy();
  });

  it('offers Try again when it can retry, and retries', () => {
    const onRetry = jest.fn();
    const { getByText } = render(<ErrorCard onRetry={onRetry} />);
    fireEvent.press(getByText(STATE_COPY.retry));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('offers nothing to press when it cannot retry', () => {
    const { queryByText } = render(<ErrorCard />);
    expect(queryByText(STATE_COPY.retry)).toBeNull();
  });

  it('blames the connection, not the app, while the phone is offline', () => {
    act(() => onlineManager.setOnline(false));
    const { getByText, queryByText } = render(
      <ErrorCard message="Your requests couldn't be loaded." onRetry={jest.fn()} />,
    );
    expect(getByText(STATE_COPY.offline.title)).toBeTruthy();
    expect(queryByText(STATE_COPY.error.title)).toBeNull();
    expect(getByText(STATE_COPY.retry)).toBeTruthy();
  });

  it('snapshot without retry button', () => {
    const tree = render(<ErrorCard message="Oops" />).toJSON();
    expect(tree).toMatchSnapshot();
  });

  it('snapshot with retry button', () => {
    const tree = render(<ErrorCard message="Oops" onRetry={jest.fn()} />).toJSON();
    expect(tree).toMatchSnapshot();
  });
});
