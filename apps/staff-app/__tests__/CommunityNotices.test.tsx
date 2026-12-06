/**
 * Staff → Community → Notices, on the design system.
 *
 * What would make these fail: a pinned notice marked by an emoji and colour
 * only; a notice whose expanded state a screen reader cannot hear; an
 * attachment listed by name with no way to open it (it was plain text);
 * the category filter not filtering, or an empty filter reading as "no
 * notices at all"; light-only colours at night (the community header was
 * hard-coded white).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  Stack: { Screen: () => null },
}));
const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));
const mockGet = jest.fn();
jest.mock('../src/lib/api', () => ({ api: { get: (...a: unknown[]) => mockGet(...a) } }));

import NoticesScreen from '../app/community/notices';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderNotices() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <NoticesScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const future = new Date(Date.now() + 86_400_000).toISOString();
const NOTICES = [
  {
    id: 'n1',
    title: 'Fire drill',
    body: 'Assemble at gate 2 at 10 am.',
    category: 'SAFETY',
    publishedAt: '2026-12-04T09:00:00.000Z',
    pinnedUntil: future,
    attachments: [{ url: 'https://cdn/drill.pdf', name: 'Drill plan.pdf' }],
  },
  {
    id: 'n2',
    title: 'Uniform policy',
    body: 'Wear the new jacket from Monday.',
    category: 'POLICY',
    publishedAt: '2026-12-03T09:00:00.000Z',
  },
];

beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
  mockGet.mockResolvedValue(NOTICES);
});

it('says a notice is pinned in words, and opens attachments once expanded', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  renderNotices();
  expect(await screen.findByText('Pinned')).toBeTruthy();
  const card = screen.getByRole('button', { name: /^Fire drill/ });
  expect(card.props.accessibilityState).toMatchObject({ expanded: false });
  fireEvent.press(card);
  expect(
    screen.getByRole('button', { name: /^Fire drill/ }).props.accessibilityState,
  ).toMatchObject({ expanded: true });
  fireEvent.press(screen.getByRole('link', { name: 'Drill plan.pdf' }));
  await waitFor(() => expect(open).toHaveBeenCalledWith('https://cdn/drill.pdf'));
});

it('filters by category, and an empty filter says which', async () => {
  mockGet.mockResolvedValue([NOTICES[1]]);
  renderNotices();
  await screen.findByText('Uniform policy');
  fireEvent.press(screen.getByRole('radio', { name: 'Safety' }));
  expect(screen.queryByText('Uniform policy')).toBeNull();
  expect(screen.getByText('No safety notices')).toBeTruthy();
});

it('draws from the dark palette at night', async () => {
  mockScheme.colorScheme = 'dark';
  renderNotices();
  await screen.findByText('Fire drill');
  const bg = StyleSheet.flatten(screen.getByTestId('staff-notices').props.style).backgroundColor;
  expect(bg).toBe(palettes.dark.background);
});
