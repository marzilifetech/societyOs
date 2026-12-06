/**
 * Asking the office for a document, and getting it.
 *
 * What would make these fail: a request with no document chosen, or
 * "Something else" with no word of what; the "needed by" date the server
 * keeps never being sent; a comment field the server throws away; DELIVERED
 * (the only finished status the office writes) not read as finished; a
 * download offered with no file; a turned-down request with no reason; a
 * rating sent as nothing; an alert.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: {
    push: (...a: unknown[]) => mockPush(...a),
    back: jest.fn(),
    replace: (...a: unknown[]) => mockReplace(...a),
    canGoBack: () => true,
  },
  useSegments: () => [],
  useFocusEffect: () => {},
  useLocalSearchParams: () => mockParams,
}));
const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));
// The native date picker cannot be driven here: a text field stands in.
jest.mock('../src/components/common/DateField', () => {
  const { createElement } = jest.requireActual('react');
  const { TextField } = jest.requireActual('@marzi/ui-native');
  return {
    DateField: (p: { label: string; value: string; onChange: (v: string) => void }) =>
      createElement(TextField, { label: p.label, value: p.value ?? '', onChangeText: p.onChange }),
  };
});

import DocumentsScreen from '../app/documents';
import DocumentDetailScreen from '../app/documents/[id]';
import NewDocumentScreen from '../app/documents/new';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

type Req = Record<string, unknown>;
const pending: Req = {
  id: 'd1',
  type: 'NOC',
  status: 'PENDING',
  requestedAt: '2026-12-04T09:00:00.000Z',
  notes: 'For the bank loan',
  url: null,
};
const ready: Req = {
  id: 'd2',
  type: 'Maintenance Receipt',
  status: 'DELIVERED',
  requestedAt: '2026-11-20T09:00:00.000Z',
  url: 'https://files.example/receipt.pdf',
  rating: null,
};
const refused: Req = {
  id: 'd3',
  type: 'Possession Letter',
  status: 'REJECTED',
  requestedAt: '2026-11-10T09:00:00.000Z',
  adminNotes: 'We need a copy of the sale deed first.',
};
let requests: Req[];

function renderScreen(Screen: () => React.JSX.Element) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <Screen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

let alertSpy: jest.SpyInstance;
let openSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  openSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  jest.useFakeTimers({
    now: new Date('2026-12-07T07:00:00.000Z'),
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'hrtime',
      'performance',
    ],
  });
  mockParams = {};
  requests = [pending, ready, refused];
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/document-requests/my') return requests;
    const one = path.match(/^\/document-requests\/(\w+)$/);
    if (one) {
      const found = requests.find((r) => r.id === one[1]);
      if (!found) throw Object.assign(new Error('Document request not found'), { status: 404 });
      return found;
    }
    if (path === '/document-requests/d2/download') return { url: 'https://signed.example/r.pdf' };
    throw new Error(`unexpected ${path}`);
  });
  mockPost.mockResolvedValue({});
});
afterEach(() => {
  jest.useRealTimers();
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
  openSpy.mockRestore();
});

describe('your requests', () => {
  it('lists each with where it stands, in words, and opens one', async () => {
    renderScreen(DocumentsScreen);

    const noc = await screen.findByRole('button', { name: /^NOC, Requested,/ });
    expect(screen.getByRole('button', { name: /^Maintenance Receipt, Ready,/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Possession Letter, Turned down,/ })).toBeTruthy();

    fireEvent.press(noc);
    expect(mockPush).toHaveBeenCalledWith('/documents/d1');
  });

  it('leads to a request when there is none', async () => {
    requests = [];
    renderScreen(DocumentsScreen);

    expect(await screen.findByText('No document requests yet')).toBeTruthy();
    fireEvent.press(screen.getAllByRole('button', { name: 'Request a document' })[0]);
    expect(mockPush).toHaveBeenCalledWith('/documents/new');
  });
});

describe('asking for one', () => {
  it('sends the document, what it is for and when it is needed', async () => {
    renderScreen(NewDocumentScreen);

    fireEvent.press(screen.getByRole('radio', { name: 'Ownership certificate' }));
    fireEvent.changeText(screen.getByLabelText('What is it for? (optional)'), ' Bank loan ');
    fireEvent.changeText(screen.getByLabelText('Needed by (optional)'), '2026-12-15');
    expect(screen.queryByLabelText(/comment/i)).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Send request' }));

    expect(await screen.findByText('Request sent: Ownership certificate.')).toBeTruthy();
    expect(mockPost).toHaveBeenCalledWith('/document-requests', {
      type: 'Ownership Certificate',
      notes: 'Bank loan',
      requiredBy: '2026-12-15',
    });
    expect(mockReplace).toHaveBeenCalledWith('/documents');
  });

  it('asks which document, and with "Something else", which one', async () => {
    renderScreen(NewDocumentScreen);

    fireEvent.press(screen.getByRole('button', { name: 'Send request' }));
    expect(screen.getByText('Choose a document.')).toBeTruthy();

    fireEvent.press(screen.getByRole('radio', { name: 'Something else' }));
    fireEvent.press(screen.getByRole('button', { name: 'Send request' }));
    expect(screen.getByText('Say which document you need.')).toBeTruthy();
    expect(mockPost).not.toHaveBeenCalled();
  });
});

describe('one request', () => {
  it('opens the office’s file', async () => {
    mockParams = { id: 'd2' };
    renderScreen(DocumentDetailScreen);

    expect(await screen.findByText('Maintenance Receipt')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Open the document' }));
    await waitFor(() => expect(openSpy).toHaveBeenCalledWith('https://signed.example/r.pdf'));
  });

  it('offers no file when the office attached none, and says where to collect it', async () => {
    requests = [{ ...ready, url: null }];
    mockParams = { id: 'd2' };
    renderScreen(DocumentDetailScreen);

    expect(await screen.findByText('Ready at the office')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open the document' })).toBeNull();
  });

  it('rates a finished request with a star chosen', async () => {
    mockParams = { id: 'd2' };
    renderScreen(DocumentDetailScreen);

    fireEvent.press(await screen.findByRole('button', { name: 'Send rating' }));
    expect(screen.getByText('Choose a rating first.')).toBeTruthy();
    expect(mockPost).not.toHaveBeenCalled();

    fireEvent.press(screen.getByRole('radio', { name: '4 stars, Very good' }));
    fireEvent.press(screen.getByRole('button', { name: 'Send rating' }));

    expect(await screen.findByText('Thank you for rating it.')).toBeTruthy();
    expect(mockPost).toHaveBeenCalledWith('/document-requests/d2/rating', { rating: 4 });
  });

  it('says why the office turned it down', async () => {
    mockParams = { id: 'd3' };
    renderScreen(DocumentDetailScreen);

    expect(await screen.findByText('The office turned this down')).toBeTruthy();
    expect(screen.getByText('We need a copy of the sale deed first.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Send rating' })).toBeNull();
  });

  it('says when it is no longer listed', async () => {
    mockParams = { id: 'gone' };
    renderScreen(DocumentDetailScreen);

    expect(await screen.findByText('This request is no longer listed')).toBeTruthy();
  });
});
