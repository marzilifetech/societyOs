/**
 * The full-screen takeover a delivery push opens while the app is in use:
 * the courier's photo and three choices. It cannot be swiped or backed away;
 * the resident decides, or leaves it for the Visitors tab.
 *
 * What would make these fail: the choices worded differently from the
 * review screen and the floating card for the same decision; the courier
 * named only in 12px capitals; a failure shown as a pop-up (a toast would
 * also be wrong: it draws beneath a native modal, where nobody sees it);
 * "Try again" sending a different answer; no way to put it off once sending
 * fails; the outcome not confirmed; Android's back button dismissing it.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, Modal } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn().mockResolvedValue(undefined),
  notificationAsync: jest.fn().mockResolvedValue(undefined),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));
const mockInvalidate = jest.fn();
jest.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: mockInvalidate }),
}));
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { post: (...args: unknown[]) => mockPost(...args) },
}));

import {
  DeliveryApprovalModal,
  type DeliveryPayload,
} from '../src/components/DeliveryApprovalModal';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';
import { decisionToast } from '../src/utils/visitor';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const PAYLOAD: DeliveryPayload = {
  visitId: 'd1',
  visitorName: 'Suresh',
  deliveryPartner: 'Swiggy',
  photoUrl: null,
};

function renderModal(payload: DeliveryPayload | null = PAYLOAD) {
  const onResolved = jest.fn();
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DesignSystemRoot fontsReady>
        <ToastHost>
          <DeliveryApprovalModal payload={payload} onResolved={onResolved} />
        </ToastHost>
      </DesignSystemRoot>
    </SafeAreaProvider>,
  );
  return onResolved;
}

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockPost.mockResolvedValue({ decision: 'APPROVED', applied: true });
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

it('names the courier in words and offers the review screen’s three choices', () => {
  renderModal();
  expect(screen.getByText('Delivery at the gate')).toBeTruthy();
  expect(screen.getByText('Swiggy')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Let Suresh in' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Leave it at security' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Turn Suresh away' })).toBeTruthy();
});

it('approving sends the answer, closes, and confirms it in a toast', async () => {
  const onResolved = renderModal();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Let Suresh in' }));
  });
  expect(mockPost).toHaveBeenCalledWith('/visitors/d1/decision', { action: 'APPROVE' });
  expect(onResolved).toHaveBeenCalledTimes(1);
  const { message } = decisionToast({ decision: 'APPROVED', applied: true });
  expect(await screen.findByText(message)).toBeTruthy();
  expect(mockInvalidate).toHaveBeenCalledWith({ queryKey: ['my-visitors'] });
});

it('a failure is said inside the modal, and "Try again" resends the same answer', async () => {
  mockPost.mockRejectedValueOnce(new Error('Network Error'));
  mockPost.mockResolvedValueOnce({ decision: 'REJECTED', applied: true });
  const onResolved = renderModal();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Turn Suresh away' }));
  });
  expect(await screen.findByText(/Network Error/)).toBeTruthy();
  expect(onResolved).not.toHaveBeenCalled();
  expect(alertSpy).not.toHaveBeenCalled();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  });
  expect(mockPost).toHaveBeenCalledTimes(2);
  expect(mockPost).toHaveBeenLastCalledWith('/visitors/d1/decision', { action: 'REJECT' });
  expect(onResolved).toHaveBeenCalledTimes(1);
});

it('after a failure it can be left for the Visitors tab', async () => {
  mockPost.mockRejectedValueOnce(new Error('Network Error'));
  const onResolved = renderModal();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Leave it at security' }));
  });
  fireEvent.press(await screen.findByRole('button', { name: 'Answer later from Visitors' }));
  expect(onResolved).toHaveBeenCalledTimes(1);
  expect(mockPost).toHaveBeenCalledTimes(1);
});

it('Android’s back button does not dismiss it', () => {
  const onResolved = renderModal();
  act(() => screen.UNSAFE_getByType(Modal).props.onRequestClose());
  expect(onResolved).not.toHaveBeenCalled();
  expect(screen.getByText('Delivery at the gate')).toBeTruthy();
});

it('shows nothing without a delivery', () => {
  renderModal(null);
  expect(screen.queryByText('Delivery at the gate')).toBeNull();
});
