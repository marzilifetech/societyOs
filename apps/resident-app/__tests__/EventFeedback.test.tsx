/**
 * Saying how an event went.
 *
 * What would make these fail: three of the four ratings asked for again
 * (the server keeps only one — venue, organisation and content were thrown
 * away); feedback sent with no rating, which the server stores as 0; the
 * words sent under a name the server does not read; an alert.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: (...a: unknown[]) => mockBack(...a),
    replace: jest.fn(),
    canGoBack: () => true,
  },
  useSegments: () => [],
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ id: 'e1' }),
}));
const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

import EventFeedbackScreen from '../app/events/[id]/feedback';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderScreen() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <EventFeedbackScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/events/e1') return { id: 'e1', title: 'Diwali music evening' };
    throw new Error(`unexpected ${path}`);
  });
  mockPost.mockResolvedValue({ id: 'fb1' });
});
afterEach(() => {
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

it('asks one thing, and sends the rating and the words', async () => {
  renderScreen();

  expect(await screen.findByText('Diwali music evening')).toBeTruthy();
  expect(screen.queryByText(/venue/i)).toBeNull();
  expect(screen.queryByText(/organi[sz]ation/i)).toBeNull();

  fireEvent.press(screen.getByRole('radio', { name: '5 stars, Excellent' }));
  fireEvent.changeText(screen.getByLabelText('Anything to add? (optional)'), ' Lovely music ');
  fireEvent.press(screen.getByRole('button', { name: 'Send feedback' }));

  expect(await screen.findByText('Thank you for your feedback.')).toBeTruthy();
  expect(mockPost).toHaveBeenCalledWith('/events/e1/feedback', {
    rating: 5,
    comment: 'Lovely music',
  });
  expect(mockBack).toHaveBeenCalled();
});

it('asks for a rating first', async () => {
  renderScreen();
  await screen.findByText('Diwali music evening');

  fireEvent.press(screen.getByRole('button', { name: 'Send feedback' }));

  expect(screen.getByText('Choose a rating first.')).toBeTruthy();
  expect(mockPost).not.toHaveBeenCalled();
});

it('says when it was not sent, and stays', async () => {
  mockPost.mockRejectedValue(new Error('No connection.'));
  renderScreen();
  await screen.findByText('Diwali music evening');

  fireEvent.press(screen.getByRole('radio', { name: '3 stars, Good' }));
  fireEvent.press(screen.getByRole('button', { name: 'Send feedback' }));

  expect(await screen.findByText('Not sent')).toBeTruthy();
  await waitFor(() => expect(mockBack).not.toHaveBeenCalled());
});
