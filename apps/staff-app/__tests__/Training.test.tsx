/**
 * Staff → Training (BRD 4.6 "training materials and how-to guides uploaded by
 * admin").
 *
 * What would make these fail: a failed load shown as "no training" (the old
 * screen turned every error into an empty list); the category filtered on the
 * phone instead of by the server; a file opened from its bare storage key
 * instead of the signed link the API sends (it never opened); a society's
 * guide handed to Google's document viewer; a file with no link that does
 * nothing when tapped.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));
jest.mock('expo-video', () => {
  const { View } = jest.requireActual('react-native');
  return {
    useVideoPlayer: (source: string) => ({ source, play: jest.fn() }),
    VideoView: ({ player }: { player: { source: string } }) => (
      <View testID="training-video" accessibilityLabel={player.source} />
    ),
  };
});

const mockGet = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { get: (...args: unknown[]) => mockGet(...args) },
}));

import TrainingScreen from '../app/community/training';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderTraining() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <TrainingScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const FIRE = {
  id: 'm-1',
  title: 'Fire drill',
  description: 'Where to gather, who to call',
  fileUrl: 'training/fire-drill.pdf',
  signedUrl: 'https://cdn.example/training/fire-drill.pdf?sig=abc',
  category: 'Safety',
};
const GREETING = {
  id: 'm-2',
  title: 'Greeting residents',
  fileUrl: 'training/greeting.mp4',
  signedUrl: 'https://cdn.example/training/greeting.mp4?sig=def',
  category: 'Soft Skills',
};
const ALL = '/staff/community/training';

let openURL: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

it('shows placeholders while it loads, not an empty message', () => {
  mockGet.mockReturnValue(new Promise(() => undefined));
  renderTraining();
  expect(screen.getByTestId('training-loading')).toBeTruthy();
  expect(screen.queryByText('No training yet')).toBeNull();
});

it('says when the list could not be loaded, and Try again asks again', async () => {
  mockGet.mockRejectedValueOnce(new Error('Network request failed'));
  renderTraining();
  expect(await screen.findByText('Could not load training.')).toBeTruthy();
  expect(screen.queryByText('No training yet')).toBeNull();
  mockGet.mockResolvedValueOnce([FIRE]);
  fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Fire drill')).toBeTruthy();
});

it('says so when the office has uploaded nothing', async () => {
  mockGet.mockResolvedValueOnce([]);
  renderTraining();
  expect(await screen.findByText('No training yet')).toBeTruthy();
});

it('lists each guide with what it is and its topic', async () => {
  mockGet.mockResolvedValueOnce([FIRE, GREETING]);
  renderTraining();
  expect(await screen.findByRole('button', { name: 'Fire drill, Document · Safety' })).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'Greeting residents, Video · Soft Skills' }),
  ).toBeTruthy();
  expect(mockGet).toHaveBeenCalledWith(ALL);
});

it('asks the server for a topic when one is picked, and says when it has none', async () => {
  mockGet.mockResolvedValueOnce([FIRE, GREETING]);
  renderTraining();
  await screen.findByText('Fire drill');
  mockGet.mockResolvedValueOnce([]);
  fireEvent.press(screen.getByRole('radio', { name: 'Safety' }));
  await waitFor(() => expect(mockGet).toHaveBeenLastCalledWith(`${ALL}?category=Safety`));
  expect(await screen.findByText('No Safety training yet')).toBeTruthy();
});

it('search narrows the list by title, and says when nothing matches', async () => {
  mockGet.mockResolvedValueOnce([FIRE, GREETING]);
  renderTraining();
  await screen.findByText('Fire drill');
  fireEvent.changeText(screen.getByLabelText('Search training'), 'greet');
  expect(screen.queryByText('Fire drill')).toBeNull();
  expect(screen.getByText('Greeting residents')).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('Search training'), 'plumbing');
  expect(screen.getByText('Nothing matches “plumbing”')).toBeTruthy();
});

it('opens a document from its signed link on the phone — never the bare key, never a third-party viewer', async () => {
  mockGet.mockResolvedValueOnce([FIRE]);
  renderTraining();
  fireEvent.press(await screen.findByRole('button', { name: 'Fire drill, Document · Safety' }));
  await waitFor(() => expect(openURL).toHaveBeenCalledWith(FIRE.signedUrl));
  expect(openURL).not.toHaveBeenCalledWith(expect.stringContaining('docs.google.com'));
});

it('plays a video in the app from its signed link, with a way out', async () => {
  mockGet.mockResolvedValueOnce([GREETING]);
  renderTraining();
  fireEvent.press(
    await screen.findByRole('button', { name: 'Greeting residents, Video · Soft Skills' }),
  );
  expect(await screen.findByLabelText(GREETING.signedUrl)).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Close video' }));
  await waitFor(() => expect(screen.queryByTestId('training-video')).toBeNull());
  expect(openURL).not.toHaveBeenCalled();
});

it('a guide with no link says it cannot be opened, instead of doing nothing', async () => {
  mockGet.mockResolvedValueOnce([{ ...FIRE, signedUrl: null }]);
  renderTraining();
  fireEvent.press(await screen.findByRole('button', { name: 'Fire drill, Document · Safety' }));
  expect(
    await screen.findByText('This guide cannot be opened. Ask the office to upload it again.'),
  ).toBeTruthy();
  expect(openURL).not.toHaveBeenCalled();
});

it('says so when the phone cannot open the document', async () => {
  openURL.mockRejectedValueOnce(new Error('No app to open it'));
  mockGet.mockResolvedValueOnce([FIRE]);
  renderTraining();
  fireEvent.press(await screen.findByRole('button', { name: 'Fire drill, Document · Safety' }));
  expect(
    await screen.findByText('Could not open the guide. Install a PDF viewer, or try again.'),
  ).toBeTruthy();
});

it('draws from the dark palette at night', async () => {
  mockScheme.colorScheme = 'dark';
  mockGet.mockResolvedValueOnce([FIRE]);
  renderTraining();
  await screen.findByText('Fire drill');
  const bg = StyleSheet.flatten(screen.getByTestId('staff-training').props.style).backgroundColor;
  expect(bg).toBe(palettes.dark.background);
});
