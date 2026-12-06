/**
 * Society meetings and voting on their resolutions.
 *
 * What would make these fail: a vote sent on one tap with no way back (the
 * server takes one ballot only); the running tally shown before you vote;
 * a closed resolution still offering buttons; "Your vote: FOR"; an alert
 * when a vote is refused; a meeting that is gone shown as a load failure.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), replace: jest.fn() },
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

import AgmScreen from '../app/agm';
import AgmMeetingScreen from '../app/agm/[meetingId]';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

type Res = Record<string, unknown>;
const open: Res = {
  id: 'res-1',
  title: 'Repaint the building',
  description: 'Exterior repaint before the monsoon.',
  votingDeadline: '2026-12-10T12:30:00.000Z',
  myVote: null,
  forCount: 2,
  againstCount: 1,
  abstainCount: 0,
};
const voted: Res = {
  id: 'res-2',
  title: 'New security agency',
  description: 'Change the agency from January.',
  votingDeadline: '2026-12-10T12:30:00.000Z',
  myVote: 'AGAINST',
  forCount: 2,
  againstCount: 1,
  abstainCount: 0,
};
const closed: Res = {
  id: 'res-3',
  title: 'Gym timings',
  description: 'Open the gym at 5 am.',
  votingDeadline: '2026-12-01T12:30:00.000Z',
  myVote: null,
  forCount: 4,
  againstCount: 0,
  abstainCount: 1,
};
let meetings: unknown[];
let failLoad: boolean;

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
beforeEach(() => {
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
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
  failLoad = false;
  meetings = [
    {
      id: 'm1',
      title: 'Annual general meeting',
      date: '2026-12-20T12:30:00.000Z',
      status: 'UPCOMING',
      resolutions: [open, voted, closed],
    },
  ];
  mockGet.mockImplementation(async (path: string) => {
    if (path !== '/agm/meetings') throw new Error(`unexpected ${path}`);
    if (failLoad) throw new Error('Could not reach the server.');
    return meetings;
  });
  mockPost.mockResolvedValue({});
});
afterEach(() => {
  jest.useRealTimers();
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

describe('meetings', () => {
  it('says when each is, and how many resolutions still need your vote', async () => {
    renderScreen(AgmScreen);

    expect(await screen.findByText('Annual general meeting')).toBeTruthy();
    expect(screen.getByText('Sun, 20 Dec, 6:00 pm')).toBeTruthy();
    expect(screen.getByText('Upcoming')).toBeTruthy();
    expect(screen.getByText('3 resolutions · 1 needs your vote')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Vote on 1 resolution' }));
    expect(mockPush).toHaveBeenCalledWith('/agm/m1');
  });

  it('says plainly when there are none', async () => {
    meetings = [];
    renderScreen(AgmScreen);

    expect(await screen.findByText('No meetings yet')).toBeTruthy();
  });

  it('offers a retry when they did not load', async () => {
    failLoad = true;
    renderScreen(AgmScreen);

    const retry = await screen.findByRole('button', { name: 'Try again' });
    failLoad = false;
    fireEvent.press(retry);
    expect(await screen.findByText('Annual general meeting')).toBeTruthy();
  });
});

describe('a meeting', () => {
  beforeEach(() => {
    mockParams = { meetingId: 'm1' };
  });

  it('asks before sending a vote, which cannot be changed', async () => {
    renderScreen(AgmMeetingScreen);

    const card = await screen.findByTestId('resolution-res-1');
    expect(within(card).getByText('Voting closes Thu, 10 Dec, 6:00 pm')).toBeTruthy();
    // No running tally before you have voted.
    expect(within(card).queryByText(/^For 2/)).toBeNull();

    fireEvent.press(within(card).getByRole('button', { name: 'For' }));
    expect(mockPost).not.toHaveBeenCalled();
    fireEvent.press(
      within(screen.getByTestId('vote-dialog')).getByRole('button', { name: 'Vote For' }),
    );

    expect(await screen.findByText('Your vote is in: For.')).toBeTruthy();
    expect(mockPost).toHaveBeenCalledWith('/agm/resolutions/res-1/vote', { vote: 'FOR' });
  });

  it('shows your vote in words and the count so far, with no buttons', async () => {
    renderScreen(AgmMeetingScreen);

    const card = await screen.findByTestId('resolution-res-2');
    expect(within(card).getByText('You voted Against')).toBeTruthy();
    expect(within(card).getByText('For 2 · Against 1 · Abstain 0')).toBeTruthy();
    expect(within(card).queryByRole('button', { name: 'For' })).toBeNull();
  });

  it('says a resolution has closed, with its result, and offers no vote', async () => {
    renderScreen(AgmMeetingScreen);

    const card = await screen.findByTestId('resolution-res-3');
    expect(within(card).getByText('Voting has closed')).toBeTruthy();
    expect(within(card).getByText('For 4 · Against 0 · Abstain 1')).toBeTruthy();
    expect(within(card).queryByRole('button', { name: 'For' })).toBeNull();
  });

  it('says why a vote was not counted', async () => {
    mockPost.mockRejectedValueOnce(new Error('Voting has closed for this resolution'));
    renderScreen(AgmMeetingScreen);

    const card = await screen.findByTestId('resolution-res-1');
    fireEvent.press(within(card).getByRole('button', { name: 'Against' }));
    fireEvent.press(
      within(screen.getByTestId('vote-dialog')).getByRole('button', { name: 'Vote Against' }),
    );

    expect(
      await screen.findByText('Not counted. Voting has closed for this resolution'),
    ).toBeTruthy();
  });

  it('says when the meeting is no longer listed', async () => {
    meetings = [];
    renderScreen(AgmMeetingScreen);

    expect(await screen.findByText('This meeting is no longer listed')).toBeTruthy();
  });
});
