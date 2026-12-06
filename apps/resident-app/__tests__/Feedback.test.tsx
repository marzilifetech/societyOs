/**
 * Telling the society office something, and seeing what became of it.
 *
 * What would make these fail: feedback sent with no topic, no subject or no
 * words; "without my name" never reaching the server, which already keeps
 * the author from the office; the office's reply never shown; statuses in
 * the server's own words; a history that fails to load blocking a new
 * message; an alert, where a toast or a field's own message will do.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useSegments: () => [],
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({}),
}));
const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

import FeedbackScreen from '../app/feedback';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

type Item = Record<string, unknown>;
const mine: Item[] = [
  {
    id: 'f1',
    category: 'Cleanliness',
    subject: 'Stairwell lights',
    status: 'ACTIONED',
    submittedAt: '2026-11-28T09:00:00.000Z',
    adminReply: 'The lights were fixed on Monday.',
    isAnonymous: false,
  },
  {
    id: 'f2',
    category: 'SUGGESTION',
    subject: 'A reading corner in the clubhouse',
    status: 'RECEIVED',
    submittedAt: '2026-12-02T09:00:00.000Z',
    adminReply: null,
    isAnonymous: true,
  },
];
let history: Item[] | Error;

function renderScreen() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <FeedbackScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

function fill() {
  fireEvent.press(screen.getByRole('radio', { name: 'Cleanliness' }));
  fireEvent.changeText(screen.getByLabelText('What is it about?'), ' Lift lobby ');
  fireEvent.changeText(
    screen.getByLabelText('Your feedback'),
    ' The lobby floor is mopped at 9, when everyone is going out. ',
  );
}

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  history = mine;
  mockGet.mockImplementation(async (path: string) => {
    if (path !== '/feedback/my') throw new Error(`unexpected ${path}`);
    if (history instanceof Error) throw history;
    return history;
  });
  mockPost.mockResolvedValue({ id: 'new' });
});
afterEach(() => {
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

describe('sending feedback', () => {
  it('sends the topic, what it is about, the words and a rating, then clears the form', async () => {
    renderScreen();
    await screen.findByText('Stairwell lights');

    fill();
    fireEvent.press(screen.getByRole('radio', { name: '4 stars, Very good' }));
    fireEvent.press(screen.getByRole('button', { name: 'Send feedback' }));

    expect(await screen.findByText('Thank you. The office has your feedback.')).toBeTruthy();
    expect(mockPost).toHaveBeenCalledWith('/feedback', {
      category: 'Cleanliness',
      subject: 'Lift lobby',
      message: 'The lobby floor is mopped at 9, when everyone is going out.',
      rating: 4,
      isAnonymous: false,
    });
    expect(screen.getByLabelText('What is it about?').props.value).toBe('');
    expect(screen.getByLabelText('Your feedback').props.value).toBe('');
  });

  it('can be sent without the sender’s name, and no rating', async () => {
    renderScreen();
    await screen.findByText('Stairwell lights');

    fill();
    fireEvent.press(screen.getByRole('switch', { name: 'Send without my name' }));
    fireEvent.press(screen.getByRole('button', { name: 'Send feedback' }));

    await waitFor(() => expect(mockPost).toHaveBeenCalled());
    expect(mockPost.mock.calls[0][1]).toEqual(
      expect.objectContaining({ isAnonymous: true, category: 'Cleanliness' }),
    );
    expect(mockPost.mock.calls[0][1]).not.toHaveProperty('rating');
  });

  it('says what is missing, on the field itself', async () => {
    renderScreen();
    await screen.findByText('Stairwell lights');

    fireEvent.press(screen.getByRole('button', { name: 'Send feedback' }));

    expect(screen.getByText('Choose a topic.')).toBeTruthy();
    expect(screen.getByText('Say what it is about.')).toBeTruthy();
    expect(screen.getByText('Write your feedback.')).toBeTruthy();
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('keeps what was written when it could not be sent', async () => {
    mockPost.mockRejectedValue(new Error('No connection.'));
    renderScreen();
    await screen.findByText('Stairwell lights');

    fill();
    fireEvent.press(screen.getByRole('button', { name: 'Send feedback' }));

    expect(await screen.findByText('Not sent')).toBeTruthy();
    expect(screen.getByLabelText('What is it about?').props.value).toBe(' Lift lobby ');
  });
});

describe('what you have sent', () => {
  it('says where each stands, in words, with the office’s reply', async () => {
    renderScreen();

    expect(await screen.findByText('Stairwell lights')).toBeTruthy();
    expect(screen.getByText('Acted on')).toBeTruthy();
    expect(screen.getByText('The lights were fixed on Monday.')).toBeTruthy();
    expect(screen.getByText('A reading corner in the clubhouse')).toBeTruthy();
    expect(screen.getByText('Received')).toBeTruthy();
    expect(screen.getByText('Suggestion')).toBeTruthy();
    expect(screen.getByText('Sent without your name')).toBeTruthy();
    expect(screen.queryByText('ACTIONED')).toBeNull();
    expect(screen.queryByText('SUGGESTION')).toBeNull();
  });

  it('a history that will not load does not stop a new message', async () => {
    history = new Error('Server error');
    renderScreen();

    expect(await screen.findByText('Your earlier feedback could not be loaded.')).toBeTruthy();
    fill();
    fireEvent.press(screen.getByRole('button', { name: 'Send feedback' }));
    expect(await screen.findByText('Thank you. The office has your feedback.')).toBeTruthy();
  });
});
