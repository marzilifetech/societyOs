/**
 * Staff → Recognition (BRD 4.6 "recognition / shoutout board: admin can
 * highlight good performers").
 *
 * What would make these fail: a failed load shown as "no recognitions" (the
 * old screen turned every error into an empty board); "For you" filtered on
 * the phone with a fallback id that matched nobody; the sender offered
 * themselves as a colleague; kudos sent before a colleague and a real message
 * are chosen; the old pop-up promising an admin review that does not exist;
 * a refused kudos losing what was typed.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

import RecognitionScreen from '../app/community/recognition';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderBoard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <RecognitionScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const ME = { id: 'sm-me', user: { name: 'Meena Iyer' } };
const FOR_RAVI = {
  id: 'r-1',
  staffId: 'sm-ravi',
  staffName: 'Ravi Kumar',
  awardedByName: 'Priya Nair',
  message: 'Stayed late to help with the fire drill',
  createdAt: '2026-12-12T06:00:00.000Z',
};
const FOR_ME = {
  id: 'r-2',
  staffId: 'sm-me',
  staffName: 'Meena Iyer',
  awardedByName: null,
  message: 'Spotless lobby all week',
  createdAt: '2026-12-10T06:00:00.000Z',
};
const BOARD = '/staff/community/recognition';
const COLLEAGUES = [
  { id: 'sm-me', name: 'Meena Iyer' },
  { id: 'sm-ravi', name: 'Ravi Kumar' },
  { id: 'sm-sunil', name: 'Sunil Das' },
];

/** Routes GETs by path; `board` answers the recognition list. */
function serve(board: () => Promise<unknown>) {
  mockGet.mockImplementation((path: string) => {
    if (path === '/staff/profile') return Promise.resolve(ME);
    if (path === '/staff/community/staff-list') return Promise.resolve(COLLEAGUES);
    if (path.startsWith(BOARD)) return board();
    return Promise.reject(new Error(`unexpected ${path}`));
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
});

it('shows placeholders while it loads, not an empty board', () => {
  serve(() => new Promise(() => undefined));
  renderBoard();
  expect(screen.getByTestId('recognition-loading')).toBeTruthy();
  expect(screen.queryByText('No kudos yet')).toBeNull();
});

it('says when the board could not be loaded, and Try again asks again', async () => {
  let fail = true;
  serve(() =>
    fail ? Promise.reject(new Error('Network request failed')) : Promise.resolve([FOR_RAVI]),
  );
  renderBoard();
  expect(await screen.findByText('Could not load recognition.')).toBeTruthy();
  expect(screen.queryByText('No kudos yet')).toBeNull();
  fail = false;
  fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Ravi Kumar')).toBeTruthy();
});

it('says so when nobody has been thanked yet', async () => {
  serve(() => Promise.resolve([]));
  renderBoard();
  expect(await screen.findByText('No kudos yet')).toBeTruthy();
});

it('shows who was thanked, by whom, when and why; the office when no colleague sent it', async () => {
  serve(() => Promise.resolve([FOR_RAVI, FOR_ME]));
  renderBoard();
  expect(await screen.findByText('Ravi Kumar')).toBeTruthy();
  expect(screen.getByText('From Priya Nair · 12 Dec')).toBeTruthy();
  expect(screen.getByText('“Stayed late to help with the fire drill”')).toBeTruthy();
  expect(screen.getByText('From the office · 10 Dec')).toBeTruthy();
});

it('marks kudos for the person reading, in words', async () => {
  serve(() => Promise.resolve([FOR_RAVI, FOR_ME]));
  renderBoard();
  const mine = await screen.findByTestId('kudos-r-2');
  expect(within(mine).getByText('For you')).toBeTruthy();
  expect(within(screen.getByTestId('kudos-r-1')).queryByText('For you')).toBeNull();
});

it('For you asks the server for kudos to this staff member, and says when there are none', async () => {
  serve(() => Promise.resolve([FOR_RAVI]));
  renderBoard();
  await screen.findByText('Ravi Kumar');
  serve(() => Promise.resolve([]));
  fireEvent.press(screen.getByRole('tab', { name: 'For you' }));
  await waitFor(() => expect(mockGet).toHaveBeenCalledWith(`${BOARD}?staffId=sm-me`));
  expect(await screen.findByText('No kudos for you yet')).toBeTruthy();
});

describe('Send kudos', () => {
  async function openSheet() {
    serve(() => Promise.resolve([FOR_RAVI]));
    renderBoard();
    await screen.findByText('Ravi Kumar');
    fireEvent.press(screen.getByRole('button', { name: 'Send kudos' }));
    return screen.findByTestId('kudos-sheet');
  }

  it('offers colleagues only, never the sender', async () => {
    const sheet = await openSheet();
    expect(await within(sheet).findByRole('radio', { name: 'Ravi Kumar' })).toBeTruthy();
    expect(within(sheet).getByRole('radio', { name: 'Sunil Das' })).toBeTruthy();
    expect(within(sheet).queryByRole('radio', { name: 'Meena Iyer' })).toBeNull();
  });

  it('says it goes on the board for everyone, not to an admin review', async () => {
    const sheet = await openSheet();
    expect(
      within(sheet).getByText('It goes on this board, for every colleague to see.'),
    ).toBeTruthy();
    expect(within(sheet).queryByText(/admin review/i)).toBeNull();
  });

  it('waits for a colleague and a few words, then posts them and says so', async () => {
    mockPost.mockResolvedValueOnce({ id: 'r-9' });
    const sheet = await openSheet();
    const post = within(sheet).getByRole('button', { name: 'Post kudos' });
    expect(post.props.accessibilityState).toMatchObject({ disabled: true });

    fireEvent.press(await within(sheet).findByRole('radio', { name: 'Sunil Das' }));
    fireEvent.changeText(within(sheet).getByLabelText('What did they do well?'), 'ok');
    expect(post.props.accessibilityState).toMatchObject({ disabled: true });

    fireEvent.changeText(
      within(sheet).getByLabelText('What did they do well?'),
      '  Fixed the gate motor in the rain  ',
    );
    expect(post.props.accessibilityState).toMatchObject({ disabled: false });
    fireEvent.press(post);

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith(BOARD, {
        staffId: 'sm-sunil',
        message: 'Fixed the gate motor in the rain',
      }),
    );
    expect(await screen.findByText('Kudos posted for Sunil Das')).toBeTruthy();
    expect(screen.queryByTestId('kudos-sheet')).toBeNull();
  });

  it('search finds a colleague by name', async () => {
    const sheet = await openSheet();
    await within(sheet).findByRole('radio', { name: 'Ravi Kumar' });
    fireEvent.changeText(within(sheet).getByLabelText('Find a colleague'), 'sun');
    expect(within(sheet).queryByRole('radio', { name: 'Ravi Kumar' })).toBeNull();
    expect(within(sheet).getByRole('radio', { name: 'Sunil Das' })).toBeTruthy();
  });

  it('a refused kudos keeps what was typed and says why', async () => {
    mockPost.mockRejectedValueOnce(
      new Error('That colleague is not on the staff of this society.'),
    );
    const sheet = await openSheet();
    fireEvent.press(await within(sheet).findByRole('radio', { name: 'Ravi Kumar' }));
    fireEvent.changeText(within(sheet).getByLabelText('What did they do well?'), 'Great teamwork');
    fireEvent.press(within(sheet).getByRole('button', { name: 'Post kudos' }));
    expect(
      await within(sheet).findByText('That colleague is not on the staff of this society.'),
    ).toBeTruthy();
    expect(within(sheet).getByLabelText('What did they do well?').props.value).toBe(
      'Great teamwork',
    );
  });
});

it('draws from the dark palette at night', async () => {
  mockScheme.colorScheme = 'dark';
  serve(() => Promise.resolve([FOR_RAVI]));
  renderBoard();
  await screen.findByText('Ravi Kumar');
  const bg = StyleSheet.flatten(
    screen.getByTestId('staff-recognition').props.style,
  ).backgroundColor;
  expect(bg).toBe(palettes.dark.background);
});
