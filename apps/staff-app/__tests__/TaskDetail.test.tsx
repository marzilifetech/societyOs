/**
 * Staff → Task details, on the design system.
 *
 * What would make these fail: the next step for the task's state missing or
 * pointing at the wrong screen; "Complete" offered while a resident's dispute
 * is open; the timeline's progress shown by colour alone; a dispute reason
 * not shown; a photo that cannot be opened full size; light-only colours at
 * night.
 */
import 'react-native-gesture-handler/jestSetup';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: 't1' }),
  Stack: { Screen: () => null },
}));
const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));
const mockTask: { current: Record<string, unknown> } = { current: {} };
jest.mock('../src/hooks/useTask', () => ({
  useTask: () => ({
    data: mockTask.current,
    isError: false,
    error: null,
    refetch: jest.fn(),
    isRefetching: false,
  }),
}));

import TaskDetailScreen from '../app/tasks/[id]';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const renderDetail = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DesignSystemRoot fontsReady>
        <TaskDetailScreen />
      </DesignSystemRoot>
    </SafeAreaProvider>,
  );

const task = (status: string, extra: Record<string, unknown> = {}) => ({
  id: 't1',
  category: 'Plumbing',
  description: 'Kitchen tap is leaking',
  status,
  resident: {
    user: { name: 'Asha Rao', phone: '+919800000001' },
    flat: { block: 'B', number: '204' },
  },
  photos: [],
  notes: [],
  createdAt: '2026-12-01T10:00:00.000Z',
  ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
});

it('offers to start a task that is waiting', () => {
  mockTask.current = task('ASSIGNED');
  renderDetail();
  expect(within(screen.getByTestId('app-header')).getByText('Assigned')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Accept and start' }));
  expect(router.push).toHaveBeenCalledWith('/tasks/t1/start');
  expect(screen.queryByRole('button', { name: 'Complete work' })).toBeNull();
});

it('marks the timeline in words, not colour alone', () => {
  mockTask.current = task('IN_PROGRESS');
  renderDetail();
  expect(screen.getByLabelText('Assigned: done')).toBeTruthy();
  expect(screen.getByLabelText('In progress: now')).toBeTruthy();
  expect(screen.getByLabelText('Completed: to do')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Complete work' }));
  expect(router.push).toHaveBeenCalledWith('/tasks/t1/complete');
});

it('puts an open dispute first, and holds completion until it is answered', () => {
  mockTask.current = task('IN_PROGRESS', { disputeReason: 'Tap still drips at night' });
  renderDetail();
  expect(screen.getByText('Tap still drips at night')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Complete work' })).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Respond to dispute' }));
  expect(router.push).toHaveBeenCalledWith('/tasks/t1/dispute');
});

it('shows the scheduled arrival and notes', () => {
  mockTask.current = task('ASSIGNED', {
    scheduledTime: '2026-12-08T05:30:00.000Z',
    notes: [{ id: 'n1', body: 'Bring a 15mm washer', createdAt: '2026-12-07T09:00:00.000Z' }],
  });
  renderDetail();
  expect(screen.getByText('Scheduled arrival')).toBeTruthy();
  expect(screen.getByText('Bring a 15mm washer')).toBeTruthy();
});

it('opens a photo full size', () => {
  mockTask.current = task('IN_PROGRESS', {
    photos: [{ id: 'p1', phase: 'BEFORE', url: 'https://cdn.example/p1.jpg' }],
  });
  renderDetail();
  fireEvent.press(screen.getByRole('button', { name: 'Open photo 1, before' }));
  expect(screen.getByRole('button', { name: 'Close photo' })).toBeTruthy();
});

it('draws from the dark palette at night', () => {
  mockScheme.colorScheme = 'dark';
  mockTask.current = task('ASSIGNED');
  renderDetail();
  const bg = StyleSheet.flatten(
    screen.getByTestId('staff-task-detail').props.style,
  ).backgroundColor;
  expect(bg).toBe(palettes.dark.background);
});
