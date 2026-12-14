/**
 * Staff → Task details, on the design system.
 *
 * What would make these fail: the next step for the task's state missing or
 * pointing at the wrong screen; "Complete" offered while a resident's dispute
 * is open; the timeline's progress shown by colour alone; a dispute reason
 * not shown; a photo that cannot be opened full size; light-only colours at
 * night; a task declined with no reason, the reason not reaching the office,
 * the declined task left in My tasks, a failure that loses the reason, or
 * "Can't do this" offered once the work has started.
 */
import 'react-native-gesture-handler/jestSetup';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Linking, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: 't1' }),
  Stack: { Screen: () => null },
}));
const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { post: (...args: unknown[]) => mockPost(...args) },
}));
// Notes go through the offline queue: online it sends (here, via mockPost)
// and a refusal is thrown back; without a signal it is queued (false).
const mockPerform = jest.fn(async (req: { path: string; body?: unknown }) => {
  await mockPost(req.path, req.body);
  return true;
});
jest.mock('../src/lib/offline-queue', () => ({
  performOrQueue: (req: { path: string; body?: unknown }) => mockPerform(req),
}));
jest.mock('../src/lib/permissions', () => ({
  ensurePermission: jest.fn(async () => ({ granted: true })),
}));
const mockCamera = jest.fn();
jest.mock('expo-image-picker', () => ({
  launchCameraAsync: (...args: unknown[]) => mockCamera(...args),
}));
jest.mock('../src/lib/upload', () => ({
  compressImageUnder: jest.fn(async (uri: string) => ({ uri, size: 1 })),
}));
const mockUpload = jest.fn();
jest.mock('../src/lib/photo-upload', () => ({
  uploadMediaAndGetKey: (...args: unknown[]) => mockUpload(...args),
}));
const mockTask: { current: Record<string, unknown> } = { current: {} };
jest.mock('../src/hooks/useTask', () => ({
  ...jest.requireActual('../src/hooks/useTask'),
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

let client: QueryClient;
const renderDetail = () => {
  client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <TaskDetailScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
};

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

it('says who asked, from which flat, and what is wrong, with a way to call them', () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  mockTask.current = task('ASSIGNED');
  renderDetail();
  expect(screen.getByText('Asha Rao · Flat B-204')).toBeTruthy();
  expect(screen.getByText('Kitchen tap is leaking')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Call Asha Rao' }));
  expect(openURL).toHaveBeenCalledWith('tel:+919800000001');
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

describe("Can't do this", () => {
  const openSheet = () => {
    fireEvent.press(screen.getByRole('button', { name: "Can't do this" }));
    return screen.getByTestId('decline-sheet');
  };
  const send = () => screen.getByRole('button', { name: 'Send to the office' });

  it('asks why before an assigned task can be sent back', () => {
    mockTask.current = task('ASSIGNED');
    renderDetail();
    const sheet = openSheet();
    for (const reason of ['Not my area', 'Need materials', 'Resident not available', 'Other']) {
      expect(within(sheet).getByRole('radio', { name: reason })).toBeTruthy();
    }
    expect(send()).toBeDisabled();
    fireEvent.press(within(sheet).getByRole('radio', { name: 'Not my area' }));
    expect(send()).toBeEnabled();
  });

  it('needs a few words when the reason is Other', () => {
    mockTask.current = task('ASSIGNED');
    renderDetail();
    const sheet = openSheet();
    fireEvent.press(within(sheet).getByRole('radio', { name: 'Other' }));
    expect(send()).toBeDisabled();
    fireEvent.changeText(within(sheet).getByLabelText('Tell the office why'), 'Ok');
    expect(send()).toBeDisabled();
    fireEvent.changeText(
      within(sheet).getByLabelText('Tell the office why'),
      'Resident asked me to come tomorrow',
    );
    expect(send()).toBeEnabled();
  });

  it('sends the reason, takes the task out of My tasks and goes back', async () => {
    mockTask.current = task('ASSIGNED');
    mockPost.mockResolvedValue({ id: 't1', status: 'PENDING' });
    renderDetail();
    const invalidate = jest.spyOn(client, 'invalidateQueries');
    const sheet = openSheet();
    fireEvent.press(within(sheet).getByRole('radio', { name: 'Need materials' }));
    fireEvent.changeText(
      within(sheet).getByLabelText('Anything the office should know (optional)'),
      '  Need a half-inch washer  ',
    );
    fireEvent.press(send());
    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith('/service-requests/t1/reject', {
        reason: 'Need materials: Need a half-inch washer',
      }),
    );
    expect(await screen.findByText('Sent back to the office')).toBeTruthy();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['my-tasks'] });
    expect(router.back).toHaveBeenCalled();
  });

  it('sends Other as the guard’s own words', async () => {
    mockTask.current = task('ASSIGNED');
    mockPost.mockResolvedValue({});
    renderDetail();
    const sheet = openSheet();
    fireEvent.press(within(sheet).getByRole('radio', { name: 'Other' }));
    fireEvent.changeText(
      within(sheet).getByLabelText('Tell the office why'),
      'Resident asked me to come tomorrow',
    );
    fireEvent.press(send());
    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith('/service-requests/t1/reject', {
        reason: 'Resident asked me to come tomorrow',
      }),
    );
  });

  it('keeps the reason and says so when sending fails', async () => {
    mockTask.current = task('ASSIGNED');
    mockPost.mockRejectedValue(new Error('No network'));
    renderDetail();
    const sheet = openSheet();
    fireEvent.press(within(sheet).getByRole('radio', { name: 'Resident not available' }));
    fireEvent.press(send());
    expect(await within(sheet).findByText('Not sent')).toBeTruthy();
    expect(within(sheet).getByText('No network')).toBeTruthy();
    expect(
      within(sheet).getByRole('radio', { name: 'Resident not available' }).props.accessibilityState,
    ).toMatchObject({ checked: true });
    expect(router.back).not.toHaveBeenCalled();
  });

  it.each(['IN_PROGRESS', 'COMPLETED', 'PENDING'])('is not offered on a %s task', (status) => {
    mockTask.current = task(status);
    renderDetail();
    expect(screen.queryByRole('button', { name: "Can't do this" })).toBeNull();
  });
});

describe('notes', () => {
  const noteField = () => screen.getByLabelText('Add a note');
  const addButton = () => screen.getByRole('button', { name: 'Add note' });

  it('shows each note with who wrote it and when, in India time', () => {
    mockTask.current = task('IN_PROGRESS', {
      notes: [
        {
          id: 'n1',
          body: 'Waiting for the washer',
          createdAt: '2026-12-14T15:35:00Z',
          staffId: 'sm-1',
          staff: { user: { name: 'Ramesh Kumar' } },
        },
        { id: 'n2', body: 'Fixed', createdAt: '2026-12-14T16:00:00Z', staffId: 'sm-9' },
      ],
    });
    renderDetail();
    expect(screen.getByText('Ramesh Kumar · Mon 14 Dec · 9:05 pm')).toBeTruthy();
    expect(screen.getByText('Mon 14 Dec · 9:30 pm')).toBeTruthy();
  });

  it('the person on the task adds a note, and it joins the list', async () => {
    mockTask.current = task('IN_PROGRESS');
    mockPost.mockResolvedValue({ id: 'n3', body: 'Resident not home' });
    renderDetail();
    const invalidate = jest.spyOn(client, 'invalidateQueries');
    expect(addButton()).toBeDisabled();
    fireEvent.changeText(noteField(), '  Resident not home  ');
    fireEvent.press(addButton());
    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith('/service-requests/t1/notes', {
        body: 'Resident not home',
      }),
    );
    expect(await screen.findByText('Note added')).toBeTruthy();
    expect(noteField().props.value).toBe('');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['task', 't1'] });
  });

  it('keeps the note when the server refuses it', async () => {
    mockTask.current = task('ASSIGNED');
    mockPost.mockRejectedValue(Object.assign(new Error('This task is closed'), { status: 409 }));
    renderDetail();
    fireEvent.changeText(noteField(), 'Resident not home');
    fireEvent.press(addButton());
    expect(await screen.findByText('Note not added')).toBeTruthy();
    expect(screen.getByText('This task is closed')).toBeTruthy();
    expect(noteField().props.value).toBe('Resident not home');
  });

  it('with no signal, keeps the note to send later and says so', async () => {
    mockTask.current = task('IN_PROGRESS');
    mockPerform.mockResolvedValueOnce(false);
    renderDetail();
    fireEvent.changeText(noteField(), 'Resident not home');
    fireEvent.press(addButton());
    expect(
      await screen.findByText('No signal. Your note will be sent when you’re back online.'),
    ).toBeTruthy();
    expect(mockPerform).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'POST',
        path: '/service-requests/t1/notes',
        body: { body: 'Resident not home' },
        label: 'Your note “Resident not home”',
      }),
    );
    expect(noteField().props.value).toBe('');
    expect(screen.queryByText('Note added')).toBeNull();
  });

  it.each(['COMPLETED', 'CLOSED', 'PENDING'])('has no note box on a %s task', (status) => {
    mockTask.current = task(status);
    renderDetail();
    expect(screen.queryByLabelText('Add a note')).toBeNull();
  });
});

describe('progress photos', () => {
  const addButton = () => screen.getByRole('button', { name: 'Add progress photo' });

  it('an in-progress task takes a photo and attaches it as During', async () => {
    mockTask.current = task('IN_PROGRESS');
    mockCamera.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///shot.jpg' }] });
    mockUpload.mockResolvedValue('https://cdn.example/d1.jpg');
    mockPost.mockResolvedValue({ id: 'p9' });
    renderDetail();
    const invalidate = jest.spyOn(client, 'invalidateQueries');
    fireEvent.press(addButton());
    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith('/service-requests/t1/photos', {
        key: 'https://cdn.example/d1.jpg',
        phase: 'DURING',
        takenAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      }),
    );
    expect(mockUpload).toHaveBeenCalledWith('file:///shot.jpg', expect.anything());
    expect(await screen.findByText('Progress photo added')).toBeTruthy();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['task', 't1'] });
  });

  it('adds nothing when the camera is closed without a photo', async () => {
    mockTask.current = task('IN_PROGRESS');
    mockCamera.mockResolvedValue({ canceled: true, assets: [] });
    renderDetail();
    fireEvent.press(addButton());
    await waitFor(() => expect(mockCamera).toHaveBeenCalled());
    expect(mockUpload).not.toHaveBeenCalled();
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('says so when the upload fails, and attaches nothing', async () => {
    mockTask.current = task('IN_PROGRESS');
    mockCamera.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///shot.jpg' }] });
    mockUpload.mockRejectedValue(new Error('Upload timed out'));
    renderDetail();
    fireEvent.press(addButton());
    expect(await screen.findByText('Photo not added. Upload timed out')).toBeTruthy();
    expect(mockPost).not.toHaveBeenCalled();
  });

  it.each(['ASSIGNED', 'COMPLETED'])('is not offered on a %s task', (status) => {
    mockTask.current = task(status);
    renderDetail();
    expect(screen.queryByRole('button', { name: 'Add progress photo' })).toBeNull();
  });

  it('shows the photos Before, During, After in that order', () => {
    mockTask.current = task('COMPLETED', {
      photos: [
        { id: 'a', phase: 'AFTER', url: 'https://cdn.example/a.jpg' },
        { id: 'd', phase: 'DURING', url: 'https://cdn.example/d.jpg' },
        { id: 'b', phase: 'BEFORE', url: 'https://cdn.example/b.jpg' },
      ],
    });
    renderDetail();
    expect(screen.getByRole('button', { name: 'Open photo 1, before' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open photo 2, during' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open photo 3, after' })).toBeTruthy();
  });
});
