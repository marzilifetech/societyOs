/**
 * Staff → Tasks, on the design system.
 *
 * What would make these fail: a filter that shows the wrong statuses, or is
 * forgotten between visits (older builds stored the English chip label);
 * Start work or Mark complete changing the status straight from the list,
 * which skipped the proof-of-work photos, instead of opening those screens;
 * a closed job shown as "Pending"; light-only colours at night.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';

let mockTasks: unknown[] = [];
jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({
    data: mockTasks,
    isLoading: false,
    isRefetching: false,
    refetch: jest.fn(),
  }),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      (opts?.defaultValue as string | undefined) ?? key,
    i18n: { language: 'en' },
  }),
  initReactI18next: { type: '3rdParty', init: jest.fn() },
}));

const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

import TasksScreen from '../app/(tabs)/tasks';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

async function renderTasks() {
  const utils = render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DesignSystemRoot fontsReady>
        <TasksScreen />
      </DesignSystemRoot>
    </SafeAreaProvider>,
  );
  // Let the stored filter load.
  await act(async () => {});
  return utils;
}

const task = (id: string, status: string) => ({
  id,
  status,
  category: `Job ${id}`,
  description: `Fix ${id}`,
  createdAt: '2026-12-01T09:00:00.000Z',
});

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockScheme.colorScheme = 'light';
  mockTasks = [task('a', 'ASSIGNED'), task('b', 'IN_PROGRESS'), task('c', 'CLOSED')];
});

it('filters by status and remembers the choice', async () => {
  await renderTasks();
  expect(screen.getByText('Job c')).toBeTruthy();

  fireEvent.press(screen.getByRole('radio', { name: 'tasks.filters.inProgress' }));
  expect(screen.getByText('Job b')).toBeTruthy();
  expect(screen.queryByText('Job a')).toBeNull();
  expect(screen.queryByText('Job c')).toBeNull();
  await waitFor(async () =>
    expect(await AsyncStorage.getItem('staff:tasks:filter')).toBe('inProgress'),
  );
});

it('reads a filter an older build stored as its English label', async () => {
  await AsyncStorage.setItem('staff:tasks:filter', 'Completed');
  await renderTasks();
  expect(screen.getByText('Job c')).toBeTruthy();
  expect(screen.queryByText('Job a')).toBeNull();
});

it('opens the photo screens to start or finish work, never changing status from the list', async () => {
  await renderTasks();
  fireEvent.press(screen.getByRole('button', { name: 'tasks.startWork' }));
  expect(router.push).toHaveBeenCalledWith('/tasks/a/start');
  fireEvent.press(screen.getByRole('button', { name: 'tasks.markComplete' }));
  expect(router.push).toHaveBeenCalledWith('/tasks/b/complete');
});

it('opens a task from its details', async () => {
  await renderTasks();
  fireEvent.press(screen.getByRole('button', { name: /Job c/ }));
  expect(router.push).toHaveBeenCalledWith('/tasks/c');
});

it('labels a closed job Closed, not Pending', async () => {
  await renderTasks();
  expect(screen.getByText('tasks.status.CLOSED')).toBeTruthy();
});

it('draws from the dark palette at night', async () => {
  mockScheme.colorScheme = 'dark';
  await renderTasks();
  const bg = StyleSheet.flatten(screen.getByTestId('staff-tasks').props.style).backgroundColor;
  expect(bg).toBe(palettes.dark.background);
});
