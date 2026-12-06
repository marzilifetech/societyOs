/**
 * The shared loading / failed / loaded frame for staff detail screens, and the
 * task summary card at the top of every task screen.
 *
 * What would make these fail: a failed load shown as an endless spinner (no
 * reason, no retry); loading not announced; the loaded screen not rendered;
 * the resident's flat or call button missing from the task summary; either
 * frame drawn in light-only colours at night.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';

import type { ServiceRequest } from '@societyos/api-client';

const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

import { DesignSystemRoot } from '../src/components/DesignSystemRoot';
import { QueryScreen } from '../src/components/QueryScreen';
import { TaskSummaryCard } from '../src/components/task/TaskSummaryCard';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const wrap = (ui: React.ReactElement) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DesignSystemRoot fontsReady>{ui}</DesignSystemRoot>
    </SafeAreaProvider>,
  );

type Q = {
  data: { name: string } | undefined;
  isError: boolean;
  error: Error | null;
  refetch: jest.Mock;
  isRefetching: boolean;
};

const query = (over: Partial<Q> = {}): Q => ({
  data: undefined,
  isError: false,
  error: null,
  refetch: jest.fn(),
  isRefetching: false,
  ...over,
});

beforeEach(() => {
  mockScheme.colorScheme = 'light';
});

describe('QueryScreen', () => {
  it('announces loading', () => {
    wrap(
      <QueryScreen query={query()} title="Task">
        {(d) => <Text>{d.name}</Text>}
      </QueryScreen>,
    );
    expect(screen.getByLabelText('Loading')).toBeTruthy();
    expect(screen.getByText('Task')).toBeTruthy();
  });

  it('shows why a load failed, with a retry', () => {
    const q = query({ isError: true, error: new Error('Network Error') });
    wrap(
      <QueryScreen query={q} title="Task">
        {(d) => <Text>{d.name}</Text>}
      </QueryScreen>,
    );
    expect(screen.getByText('Network Error')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: /Try again/ }));
    expect(q.refetch).toHaveBeenCalled();
  });

  it('renders the screen once the data is there', () => {
    wrap(
      <QueryScreen query={query({ data: { name: 'Leaking tap' } })} title="Task">
        {(d) => <Text>{d.name}</Text>}
      </QueryScreen>,
    );
    expect(screen.getByText('Leaking tap')).toBeTruthy();
  });

  it('draws from the dark palette at night', () => {
    mockScheme.colorScheme = 'dark';
    wrap(
      <QueryScreen query={query()} title="Task">
        {(d) => <Text>{d.name}</Text>}
      </QueryScreen>,
    );
    const bg = StyleSheet.flatten(screen.getByTestId('query-screen').props.style).backgroundColor;
    expect(bg).toBe(palettes.dark.background);
  });
});

describe('TaskSummaryCard', () => {
  const task = {
    id: 't1',
    category: 'Plumbing',
    description: 'Kitchen tap is leaking',
    status: 'ASSIGNED',
    resident: {
      user: { name: 'Asha Rao', phone: '+919800000001' },
      flat: { block: 'B', number: '204', floor: 2 },
    },
  } as unknown as ServiceRequest;

  it('says who, where and what, with a named call button', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    wrap(<TaskSummaryCard task={task} />);
    expect(screen.getByText('Asha Rao · Flat B-204')).toBeTruthy();
    expect(screen.getByText('Floor 2')).toBeTruthy();
    expect(screen.getByText('Kitchen tap is leaking')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Call Asha Rao' }));
    expect(open).toHaveBeenCalledWith('tel:+919800000001');
  });

  it('can leave the call button out', () => {
    wrap(<TaskSummaryCard task={task} showCall={false} />);
    expect(screen.queryByRole('button', { name: 'Call Asha Rao' })).toBeNull();
  });

  it('sits on a card from the dark palette at night', () => {
    mockScheme.colorScheme = 'dark';
    wrap(<TaskSummaryCard task={task} />);
    const bg = StyleSheet.flatten(screen.getByTestId('task-summary').props.style).backgroundColor;
    expect(bg).toBe(palettes.dark.card);
  });
});
