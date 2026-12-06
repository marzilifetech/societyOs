/**
 * Behaviour test for the redesigned Medical SOS screen (2026 Figma).
 * Validates the Emergency Alert (form) phase rendering + a11y, that "Send Alert"
 * enters the 5-second countdown, and that the history affordance navigates.
 */

import { render, fireEvent, act } from '@testing-library/react-native';
import React from 'react';

jest.mock('../src/store/accessibility.store', () => ({
  useAccessibilityStore: (sel: any) =>
    sel({ seniorMode: false, toggleSeniorMode: jest.fn(), setSeniorMode: jest.fn() }),
}));

// The shared setup's haptics mock lacks selectionAsync and returns no promises.
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn().mockResolvedValue(undefined),
  impactAsync: jest.fn().mockResolvedValue(undefined),
  notificationAsync: jest.fn().mockResolvedValue(undefined),
  ImpactFeedbackStyle: { Light: 'Light', Medium: 'Medium', Heavy: 'Heavy' },
  NotificationFeedbackType: { Success: 'Success', Warning: 'Warning', Error: 'Error' },
}));

jest.mock('../src/lib/sentry', () => ({
  Sentry: { captureException: jest.fn(), init: jest.fn(), setUser: jest.fn() },
}));

const mockBack = jest.fn();
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockCanGoBack = jest.fn(() => true);
jest.mock('expo-router', () => ({
  useSegments: () => [],
  router: {
    back: () => mockBack(),
    push: (...a: any[]) => mockPush(...a),
    replace: (...a: any[]) => mockReplace(...a),
    canGoBack: () => mockCanGoBack(),
  },
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: mockBack }),
  useLocalSearchParams: () => ({}),
  Link: ({ children }: any) => children,
}));

// The shared setup answers every query with null; this one can hand the
// screen the society's emergency contacts.
let mockContacts: unknown = null;
jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    data: queryKey[0] === 'emergency-contacts' ? mockContacts : null,
    isLoading: false,
    error: null,
  }),
  useMutation: () => ({ mutate: jest.fn(), isPending: false }),
}));

const mockPost = jest.fn().mockResolvedValue({ id: 'sos-test-id' });
jest.mock('../src/lib/api', () => ({
  api: {
    get: jest.fn().mockResolvedValue(null),
    post: (...a: any[]) => mockPost(...a),
    patch: jest.fn().mockResolvedValue({}),
  },
}));

jest.mock('socket.io-client', () => ({
  io: () => ({
    auth: {},
    connect: jest.fn(),
    disconnect: jest.fn(),
    on: jest.fn(),
    off: jest.fn(),
  }),
}));

jest.mock('../src/store/auth.store', () => ({
  useAuthStore: Object.assign(() => null, {
    getState: () => ({ token: 'test-token', user: { name: 'Rajesh Kumar' } }),
  }),
}));

import SosScreen from '../app/medical/sos';

describe('SosScreen (2026 redesign)', () => {
  beforeEach(() => {
    mockBack.mockClear();
    mockPush.mockClear();
    mockReplace.mockClear();
  });

  it('renders the emergency alert form phase', () => {
    const { getByText, getByLabelText, queryByText } = render(<SosScreen />);

    // Header, title and subtitle
    expect(getByText('Emergency SOS')).toBeTruthy();
    expect(getByText('Emergency alert')).toBeTruthy();
    expect(getByText('Send an instant alert to security and nearby responders.')).toBeTruthy();

    // Who the alert goes to
    expect(getByText('Alerts go to')).toBeTruthy();
    expect(getByText('Help desk')).toBeTruthy();
    expect(getByText('First responders')).toBeTruthy();
    expect(getByText('Security gate')).toBeTruthy();

    // Optional details + send action
    expect(getByText('Additional details (optional)')).toBeTruthy();
    expect(getByLabelText('Send alert')).toBeTruthy();

    // Active-phase-only action is absent in the form phase
    expect(queryByText('Mark as resolved')).toBeNull();
  });

  // Faking microtasks/nextTick as well hangs React's scheduler, so only the
  // timer functions are faked.
  const fakeTimers = () =>
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });

  it('Send alert enters the 5-second sending countdown', () => {
    fakeTimers();
    try {
      const { getByLabelText, getByText } = render(<SosScreen />);
      fireEvent.press(getByLabelText('Send alert'));
      expect(getByText('Sending alert')).toBeTruthy();
      expect(getByLabelText('Cancel alert')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  const runCountdown = async () => {
    for (let i = 0; i < 8; i++) {
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
    }
  };

  it('sends after the countdown, without waiting for a GPS fix', async () => {
    fakeTimers();
    try {
      mockPost.mockClear();
      // Permission granted, but the GPS fix never arrives.
      const Location = jest.requireMock('expo-location');
      Location.getForegroundPermissionsAsync = jest.fn().mockResolvedValue({ status: 'granted' });
      Location.getLastKnownPositionAsync = jest.fn().mockResolvedValue(null);
      Location.getCurrentPositionAsync = jest.fn(() => new Promise(() => {}));
      const { getByLabelText } = render(<SosScreen />);
      fireEvent.press(getByLabelText('Send alert'));
      await runCountdown();
      expect(mockPost).toHaveBeenCalledTimes(1);
      expect(mockPost).toHaveBeenCalledWith('/sos/trigger', {});
    } finally {
      jest.useRealTimers();
    }
  });

  it('cancelling during the countdown sends nothing', async () => {
    fakeTimers();
    try {
      mockPost.mockClear();
      const { getByLabelText, getByText } = render(<SosScreen />);
      fireEvent.press(getByLabelText('Send alert'));
      fireEvent.press(getByLabelText('Cancel alert'));
      await runCountdown();
      expect(getByText('Emergency alert')).toBeTruthy();
      expect(mockPost).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  // A failed send must stay on screen (an alert dialog is gone with one tap)
  // and offer the society's security number when there is one.
  it('a failed send stays on screen and says to call security', async () => {
    fakeTimers();
    try {
      mockPost.mockClear();
      mockPost.mockRejectedValueOnce(new Error('Network down'));
      const { getByLabelText, getByText } = render(<SosScreen />);
      fireEvent.press(getByLabelText('Send alert'));
      await runCountdown();
      expect(getByText('SOS not sent')).toBeTruthy();
      expect(getByText('Network down. Please call security directly.')).toBeTruthy();
      // Back on the form, so a second press can try again.
      expect(getByLabelText('Send alert')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('a failed send offers a call to the society security number', async () => {
    fakeTimers();
    mockContacts = {
      config: { emergencyContacts: [{ label: 'Security desk', phone: '98450 00000' }] },
    };
    try {
      mockPost.mockClear();
      mockPost.mockRejectedValueOnce(new Error('Network down'));
      const { getByLabelText, getByText } = render(<SosScreen />);
      fireEvent.press(getByLabelText('Send alert'));
      await runCountdown();
      expect(getByText('Network down')).toBeTruthy();
      expect(getByText('Call Security desk')).toBeTruthy();
    } finally {
      mockContacts = null;
      jest.useRealTimers();
    }
  });

  it('history affordance navigates to SOS history', () => {
    const { getByLabelText } = render(<SosScreen />);
    fireEvent.press(getByLabelText('View SOS alert history'));
    expect(mockPush).toHaveBeenCalledWith('/medical/sos-history');
  });
});
