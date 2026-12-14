/**
 * Work queued offline and later refused by the server (the task closed in
 * the meantime, say) is dropped from the queue — and the person is told,
 * wherever they are in the app.
 *
 * What would make these fail: a refusal dropped silently; the toast not
 * naming what was lost or why; a listener left behind after unmount.
 */
import { act, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.mock('nativewind', () => ({ useColorScheme: () => ({ colorScheme: 'light' }) }));

type Listener = (r: { label?: string; message: string }) => void;
const mockListeners = new Set<Listener>();
jest.mock('../src/lib/offline-queue', () => ({
  onQueueRejected: (l: Listener) => {
    mockListeners.add(l);
    return () => mockListeners.delete(l);
  },
}));

import { QueueRejectionToaster } from '../src/components/QueueRejectionToaster';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const renderToaster = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DesignSystemRoot fontsReady>
        <ToastHost>
          <QueueRejectionToaster />
        </ToastHost>
      </DesignSystemRoot>
    </SafeAreaProvider>,
  );

const reject = (r: { label?: string; message: string }) =>
  act(() => {
    for (const l of mockListeners) l(r);
  });

it('says what was not sent, and why', () => {
  renderToaster();
  reject({ label: 'Your note “Resident not home”', message: 'This task is closed' });
  expect(
    screen.getByText('Your note “Resident not home” wasn’t sent: This task is closed'),
  ).toBeTruthy();
});

it('still says something when the request had no label', () => {
  renderToaster();
  reject({ message: 'Not found' });
  expect(screen.getByText('Something you did offline wasn’t sent: Not found')).toBeTruthy();
});

it('stops listening when it goes away', () => {
  const { unmount } = renderToaster();
  expect(mockListeners.size).toBe(1);
  unmount();
  expect(mockListeners.size).toBe(0);
});
