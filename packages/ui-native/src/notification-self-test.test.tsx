/**
 * NotificationSelfTest — "Test my notifications". The copy arrives final from
 * mobile-core; this pins how it is laid out for a reader who may be using a
 * screen reader, large text, or both.
 *
 * What would make these fail:
 *  - a second test sent while one runs (the button must be busy, not just
 *    look it);
 *  - a phone's advice cut off — at senior scale a two-line clamp hid the one
 *    sentence that says what to do;
 *  - a phone's result readable only from its colour, or a row a screen reader
 *    reads as fragments instead of "This phone. Not sent. <advice>";
 *  - the outcome's action not reachable.
 */

import { fireEvent, render, screen } from '@testing-library/react-native';

import type { ComponentContract, NotificationSelfTestProps } from '@marzi/ui-core';

import { NotificationSelfTest } from './NotificationSelfTest';
import { TokensProvider } from './useTokens';

const contract: ComponentContract<NotificationSelfTestProps> = NotificationSelfTest;
void contract;

const LONG_ADVICE =
  "This phone's registration had expired. Close Marzi completely, open it again, and then send another test so we can check it reaches you.";

const failedRun: Omit<NotificationSelfTestProps, 'onRun'> = {
  runLabel: 'Send another test',
  running: false,
  outcome: {
    tone: 'danger',
    title: 'Not sent to this phone',
    body: 'Close Marzi completely and open it again.',
    action: { label: 'Open notification settings', onPress: jest.fn() },
  },
  phones: [
    {
      key: 'abc123',
      label: 'This phone',
      status: 'Not sent',
      tone: 'danger',
      advice: LONG_ADVICE,
      code: 'fcm:registration-token-not-registered',
    },
    { key: 'zzz999', label: 'Your iPhone', status: 'Sent', tone: 'success' },
  ],
};

describe('NotificationSelfTest', () => {
  it('before the first run: one button, and nothing claiming a result', () => {
    const onRun = jest.fn();
    render(
      <NotificationSelfTest
        runLabel="Send a test notification"
        running={false}
        outcome={null}
        phones={[]}
        onRun={onRun}
      />,
    );
    fireEvent.press(screen.getByRole('button', { name: 'Send a test notification' }));
    expect(onRun).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/sent/i)).toBeNull();
  });

  it('while running: the button is busy and a second press sends nothing', () => {
    const onRun = jest.fn();
    render(
      <NotificationSelfTest
        runLabel="Sending a test notification"
        running
        outcome={null}
        phones={[]}
        onRun={onRun}
      />,
    );
    const button = screen.getByRole('button', { name: 'Sending a test notification' });
    expect(button.props.accessibilityState).toEqual(
      expect.objectContaining({ busy: true, disabled: true }),
    );
    fireEvent.press(button);
    expect(onRun).not.toHaveBeenCalled();
  });

  it('shows the outcome, and its action works', () => {
    const action = jest.fn();
    render(
      <NotificationSelfTest
        {...failedRun}
        outcome={{ ...failedRun.outcome!, action: { label: 'Open settings', onPress: action } }}
        onRun={jest.fn()}
      />,
    );
    expect(screen.getByText('Not sent to this phone')).toBeTruthy();
    expect(screen.getByText('Close Marzi completely and open it again.')).toBeTruthy();
    fireEvent.press(screen.getByText('Open settings'));
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('each phone says its result in words, with its advice whole and its code', () => {
    render(<NotificationSelfTest {...failedRun} onRun={jest.fn()} />);
    expect(screen.getByText('Not sent')).toBeTruthy();
    expect(screen.getByText('Sent')).toBeTruthy();
    const advice = screen.getByText(LONG_ADVICE);
    expect(advice.props.numberOfLines).toBeUndefined();
    expect(screen.getByText('fcm:registration-token-not-registered')).toBeTruthy();
  });

  it('a screen reader hears each phone as one sentence: name, result, what to do', () => {
    render(<NotificationSelfTest {...failedRun} onRun={jest.fn()} />);
    expect(screen.getByLabelText(`This phone. Not sent. ${LONG_ADVICE}`)).toBeTruthy();
    expect(screen.getByLabelText('Your iPhone. Sent')).toBeTruthy();
  });

  it('the advice grows with senior mode', () => {
    const size = () => {
      const node = screen.getByText(LONG_ADVICE);
      const style = [node.props.style].flat(Infinity).filter(Boolean);
      return Object.assign({}, ...style).fontSize as number;
    };
    const { unmount } = render(<NotificationSelfTest {...failedRun} onRun={jest.fn()} />);
    const regular = size();
    unmount();
    render(
      <TokensProvider scale="senior">
        <NotificationSelfTest {...failedRun} onRun={jest.fn()} />
      </TokensProvider>,
    );
    expect(size()).toBeGreaterThan(regular);
  });
});
