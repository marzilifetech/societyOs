/**
 * Rating a canteen dish: one to five stars and an optional review.
 *
 * What would make these fail: stars a screen reader cannot tell are chosen;
 * a Submit that is silently disabled until a star is picked; an empty review
 * sent as a blank comment; a failure shown in an alert; staying on a
 * "Thanks" page that needs its own Done.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: (...a: unknown[]) => mockBack(...a),
    replace: jest.fn(),
    canGoBack: () => true,
  },
  useSegments: () => [],
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ dishId: 'd2' }),
}));
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { post: (...args: unknown[]) => mockPost(...args) },
}));

import RateDishScreen from '../app/canteen/rate';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

/** Renders, then lets the screen's mount-time effects settle. */
async function renderRate() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <RateDishScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
  await act(async () => {});
}

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockPost.mockResolvedValue({ id: 'rating-1' });
});
afterEach(() => {
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

it('names each star and says which is chosen', async () => {
  await renderRate();

  const four = screen.getByRole('radio', { name: '4 stars, Very good' });
  expect(four).not.toBeChecked();
  fireEvent.press(four);
  expect(four).toBeChecked();
  expect(screen.getByRole('radio', { name: '1 star, Poor' })).not.toBeChecked();
});

it('asks for a rating rather than sitting disabled', async () => {
  await renderRate();

  fireEvent.press(screen.getByRole('button', { name: 'Submit rating' }));
  expect(screen.getByText('Choose a rating first.')).toBeTruthy();
  expect(mockPost).not.toHaveBeenCalled();
});

it('saves the rating and review, says so and goes back', async () => {
  await renderRate();

  fireEvent.press(screen.getByRole('radio', { name: '5 stars, Excellent' }));
  fireEvent.changeText(screen.getByLabelText('Your review (optional)'), '  Lovely and hot.  ');
  fireEvent.press(screen.getByRole('button', { name: 'Submit rating' }));

  expect(await screen.findByText('Thank you. Your rating is saved.')).toBeTruthy();
  expect(mockPost).toHaveBeenCalledWith('/canteen/dishes/d2/rate', {
    rating: 5,
    comment: 'Lovely and hot.',
  });
  expect(mockBack).toHaveBeenCalled();
});

it('sends no comment when the review is left empty', async () => {
  await renderRate();

  fireEvent.press(screen.getByRole('radio', { name: '3 stars, Good' }));
  fireEvent.changeText(screen.getByLabelText('Your review (optional)'), '   ');
  fireEvent.press(screen.getByRole('button', { name: 'Submit rating' }));

  await screen.findByText('Thank you. Your rating is saved.');
  expect(mockPost).toHaveBeenCalledWith('/canteen/dishes/d2/rate', { rating: 3 });
});

it('says when the rating was not saved, and stays', async () => {
  mockPost.mockRejectedValueOnce(new Error('Network down'));
  await renderRate();

  fireEvent.press(screen.getByRole('radio', { name: '2 stars, Fair' }));
  fireEvent.press(screen.getByRole('button', { name: 'Submit rating' }));

  expect(await screen.findByText('Not saved')).toBeTruthy();
  expect(screen.getByText('Network down Please try again.')).toBeTruthy();
  expect(mockBack).not.toHaveBeenCalled();
});
