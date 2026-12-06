/**
 * Home, action first (plan §5): what needs the resident comes before what
 * they might browse. Open requests sit above the quick actions; then what is
 * coming up in the society; then Marzi's own events, as on the website.
 *
 * What would make these fail: the requests sliding back under the tile grid,
 * a past event listed as coming up, the Marzi rail drawing an empty or broken
 * band when Marzi is unreachable, or its "See all" going nowhere.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('../src/lib/api', () => ({
  api: { get: jest.fn(), post: jest.fn(), patch: jest.fn() },
}));
jest.mock('../src/lib/care-portal', () => ({ openCarePortal: jest.fn() }));

type QueryState = { data?: unknown; isPending: boolean; isError?: boolean };
const mockQueries: Record<string, QueryState> = {};
jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    ...(mockQueries[queryKey[0]] ?? { data: undefined, isPending: false }),
    refetch: jest.fn(),
  }),
  useMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
  QueryClient: jest.fn(() => ({ clear: jest.fn() })),
}));

import HomeScreen from '../app/(tabs)';
import { useAuthStore } from '../src/store/auth.store';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY).toISOString();

function marziEvent(id: string, title: string) {
  return {
    id,
    title,
    tagline: 'An evening of old songs',
    imageUrl: 'https://example.test/e.jpg',
    startsAt: inDays(5),
    city: 'Bengaluru',
    venue: 'Town Hall',
    priceRupees: null,
    free: true,
    tiered: false,
    seatsLeft: 20,
    soldOut: false,
    booked: false,
    badge: null,
    eyebrow: null,
    bookingUrl: `https://marzi.life/events/${id}/register`,
  };
}

function renderHome() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <HomeScreen />
    </SafeAreaProvider>,
  );
}

const headers = () => screen.getAllByRole('header').map((h) => String(h.props.children));

beforeEach(() => {
  Object.keys(mockQueries).forEach((k) => delete mockQueries[k]);
  (router.push as jest.Mock).mockClear();
  useAuthStore.setState({
    user: { id: 'u1', phone: '+91', role: 'RESIDENT', status: 'ACTIVE', name: 'Asha Rao' },
  });
  mockQueries['resident-profile'] = {
    isPending: false,
    data: { user: { name: 'Asha' }, flat: { block: 'A', number: '101' } },
  };
  mockQueries['my-service-requests'] = {
    isPending: false,
    data: [{ id: 'r1', category: 'plumbing', description: 'Leaking tap', status: 'IN_PROGRESS' }],
  };
});

it('puts open requests before the quick actions', () => {
  renderHome();
  const order = headers();
  expect(order.indexOf('Your requests')).toBeGreaterThanOrEqual(0);
  expect(order.indexOf('Your requests')).toBeLessThan(order.indexOf('What would you like to do?'));
  expect(screen.getByText('Plumbing')).toBeTruthy();
});

it('names a request in words and dates it in India time', () => {
  mockQueries['my-service-requests'] = {
    isPending: false,
    data: [
      {
        id: 'r2',
        category: 'PEST_CONTROL',
        description: 'Ants in the kitchen',
        status: 'PENDING',
        createdAt: '2025-10-26T03:44:00.000Z',
      },
    ],
  };
  renderHome();
  expect(screen.getByText('Pest control')).toBeTruthy();
  // 03:44 UTC is 9:14 am in India, whatever zone the phone is in.
  expect(screen.getByText('26 Oct 2025, 9:14 am')).toBeTruthy();
});

it('keeps the SOS button on Home', () => {
  renderHome();
  expect(screen.getByLabelText('Emergency SOS - alert security and responders')).toBeTruthy();
});

describe('coming up in the society', () => {
  it('lists upcoming events soonest first and leaves past ones out', () => {
    mockQueries.events = {
      isPending: false,
      data: [
        { id: 'e0', title: 'Diwali Mela', category: 'FESTIVAL', eventDate: inDays(-3) },
        { id: 'e1', title: 'Yoga in the park', category: 'SPORTS', eventDate: inDays(2) },
        { id: 'e2', title: 'Book club', category: 'SOCIAL', eventDate: inDays(9) },
      ],
    };
    renderHome();
    expect(headers()).toContain('Coming up');
    expect(screen.getByText('Yoga in the park')).toBeTruthy();
    expect(screen.getByText('Book club')).toBeTruthy();
    expect(screen.queryByText('Diwali Mela')).toBeNull();
  });

  it('opens the event when tapped', () => {
    mockQueries.events = {
      isPending: false,
      data: [{ id: 'e1', title: 'Yoga in the park', category: 'SPORTS', eventDate: inDays(2) }],
    };
    renderHome();
    fireEvent.press(screen.getByText('Yoga in the park'));
    expect(router.push).toHaveBeenCalledWith('/events/e1');
  });

  it('is left out when nothing is coming up', () => {
    mockQueries.events = {
      isPending: false,
      data: [{ id: 'e0', title: 'Diwali Mela', category: 'FESTIVAL', eventDate: inDays(-3) }],
    };
    renderHome();
    expect(headers()).not.toContain('Coming up');
  });
});

describe('From Marzi', () => {
  it("shows Marzi's events with a way to all of them", () => {
    mockQueries['marzi-events'] = {
      isPending: false,
      data: {
        events: [marziEvent('m1', 'Antakshari night'), marziEvent('m2', 'Heritage walk')],
        page: 1,
        hasNext: true,
      },
    };
    renderHome();
    expect(headers()).toContain('From Marzi');
    expect(screen.getByText('Antakshari night')).toBeTruthy();
    expect(screen.getByText('Heritage walk')).toBeTruthy();

    fireEvent.press(screen.getByText('See all Marzi events'));
    expect(router.push).toHaveBeenCalledWith('/(tabs)/marzi');

    fireEvent.press(screen.getByText('Antakshari night'));
    expect(router.push).toHaveBeenCalledWith('/marzi-events/m1');
  });

  it('stays out of the way when Marzi cannot be reached', () => {
    mockQueries['marzi-events'] = { isPending: false, isError: true };
    renderHome();
    expect(headers()).not.toContain('From Marzi');
  });

  it('stays out of the way when Marzi has nothing on', () => {
    mockQueries['marzi-events'] = {
      isPending: false,
      data: { events: [], page: 1, hasNext: false },
    };
    renderHome();
    expect(headers()).not.toContain('From Marzi');
  });
});
