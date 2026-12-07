/**
 * The gate-approval card that floats over every tab while someone waits at
 * the gate for this household.
 *
 * What would make these fail: the visitor's kind (guest or a delivery, and
 * from whom) carried by colour and capitals instead of words; the buttons
 * saying something different from the review screen for the same choice; a
 * delivery without the "leave it at security" option, or a guest with it;
 * the outcome never confirmed, or a failure shown as a pop-up; "+N more"
 * too small to hear or hit; the arrival pulse ignoring Reduce Motion; the
 * card drawn when nobody is waiting; no word of when they arrived.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, Animated } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

// The setup file stubs react-query; this card's behaviour IS its query and
// mutation, so it runs against the real one.
jest.unmock('@tanstack/react-query');
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn().mockResolvedValue(undefined),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
const mockReduced = { value: false };
jest.mock('@marzi/ui-native', () => ({
  ...jest.requireActual('@marzi/ui-native'),
  useReducedMotion: () => mockReduced.value,
}));
const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

import { DesignSystemRoot } from '../src/components/DesignSystemRoot';
import { PendingVisitorsPill } from '../src/components/PendingVisitorsPill';
import { useAuthStore } from '../src/store/auth.store';
import { decisionToast } from '../src/utils/visitor';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderCard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <PendingVisitorsPill />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const guest = {
  id: 'v1',
  name: 'Ravi Kumar',
  phone: '98765 43210',
  type: 'GUEST',
  approvalStatus: 'PENDING',
  createdAt: '2026-12-07T05:00:00.000Z',
};
const delivery = {
  id: 'v2',
  name: 'Suresh',
  type: 'DELIVERY',
  deliveryPartner: 'Amazon',
  approvalStatus: 'PENDING',
  createdAt: '2026-12-07T05:01:00.000Z',
};
const settled = { ...guest, id: 'v0', name: 'Old visitor', approvalStatus: 'APPROVED' };

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockReduced.value = false;
  useAuthStore.setState({ token: 'token' });
  mockGet.mockResolvedValue([guest, settled]);
  mockPost.mockResolvedValue({ decision: 'APPROVED', applied: true });
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

it('says who is waiting in words, and the details are one labelled tap away', async () => {
  renderCard();
  expect(await screen.findByText('Guest at the gate')).toBeTruthy();
  expect(screen.queryByText('Old visitor')).toBeNull();
  fireEvent.press(
    screen.getByRole('button', {
      name: /^Ravi Kumar, 98765 43210\. Arrived .+\. Opens full details\.$/,
    }),
  );
  expect(router.push).toHaveBeenCalledWith('/visitor/review/v1');
});

/*
 * A prompt can sit unanswered for a long time; answering one from two hours
 * ago lets in someone who may have gone. The card says when they came.
 */
it('says when they arrived and how long they have waited, to the eye and to a reader', async () => {
  const threeMinutesAgo = new Date(Date.now() - 3 * 60_000).toISOString();
  mockGet.mockResolvedValue([{ ...guest, createdAt: threeMinutesAgo }]);
  renderCard();
  expect(await screen.findByText(/^Arrived .+ · 3 min ago$/)).toBeTruthy();
  expect(
    screen.getByRole('button', {
      name: /^Ravi Kumar, 98765 43210\. Arrived .+, 3 min ago\. Opens full details\.$/,
    }),
  ).toBeTruthy();
});

it('approving says what happened in a toast, never a pop-up', async () => {
  renderCard();
  const approve = await screen.findByRole('button', { name: 'Let Ravi Kumar in' });
  await act(async () => {
    fireEvent.press(approve);
  });
  expect(mockPost).toHaveBeenCalledWith('/visitors/v1/decision', { action: 'APPROVE' });
  const { message } = decisionToast({ decision: 'APPROVED', applied: true });
  expect(await screen.findByText(message)).toBeTruthy();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('a failed answer is said in a toast, and the choice can be made again', async () => {
  mockPost.mockRejectedValueOnce(new Error('Network Error'));
  renderCard();
  const deny = await screen.findByRole('button', { name: 'Turn Ravi Kumar away' });
  await act(async () => {
    fireEvent.press(deny);
  });
  expect(mockPost).toHaveBeenCalledWith('/visitors/v1/decision', { action: 'REJECT' });
  expect(await screen.findByText('Network Error')).toBeTruthy();
  expect(alertSpy).not.toHaveBeenCalled();
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Turn Ravi Kumar away' }).props.accessibilityState,
    ).toMatchObject({ disabled: false }),
  );
});

it('a delivery names its sender and can be left at security; a guest cannot', async () => {
  mockGet.mockResolvedValue([delivery]);
  mockPost.mockResolvedValue({ decision: 'LEFT_AT_SECURITY', applied: true });
  renderCard();
  expect(await screen.findByText('Amazon delivery')).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Leave it at security' }));
  });
  expect(mockPost).toHaveBeenCalledWith('/visitors/v2/decision', {
    action: 'LEAVE_AT_SECURITY',
  });
});

it('a guest is not offered "leave it at security"', async () => {
  renderCard();
  await screen.findByText('Guest at the gate');
  expect(screen.queryByRole('button', { name: 'Leave it at security' })).toBeNull();
});

it('when more are waiting, says how many and leads to all of them', async () => {
  mockGet.mockResolvedValue([guest, delivery]);
  renderCard();
  fireEvent.press(await screen.findByRole('button', { name: 'See all 2 visitors waiting' }));
  expect(router.push).toHaveBeenCalledWith('/(tabs)/visitors');
});

it('keeps still for a reader who asked the phone to reduce motion', async () => {
  mockReduced.value = true;
  const timing = jest.spyOn(Animated, 'timing');
  renderCard();
  await screen.findByText('Guest at the gate');
  expect(timing).not.toHaveBeenCalled();
  timing.mockRestore();
});

it('draws nothing when nobody is waiting', async () => {
  mockGet.mockResolvedValue([settled]);
  renderCard();
  await waitFor(() => expect(mockGet).toHaveBeenCalledWith('/visitors/my'));
  expect(screen.queryByRole('button')).toBeNull();
});
