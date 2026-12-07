/**
 * Voting in a notice-board poll.
 *
 * What would make these fail: a vote sent for an answer other than the one
 * chosen, or a vote that did not go through left unreported — or reported in
 * a blocking Alert, which ignores senior mode and has to be dismissed.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { ToastHost } from '@marzi/ui-native';

// The suite-wide setup stubs react-query; voting needs the real client.
jest.mock('@tanstack/react-query', () => jest.requireActual('@tanstack/react-query'));

const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { post: (...args: unknown[]) => mockPost(...args) },
}));

import { PollCard } from '../src/components/notices/PollCard';

const poll = {
  id: 'p1',
  question: 'Should the gym open at 5 AM?',
  totalVotes: 3,
  votedOptionId: null,
  options: [
    { id: 'o-yes', label: 'Yes', votes: 2 },
    { id: 'o-no', label: 'No', votes: 1 },
  ],
};

function renderPoll() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastHost>
        <PollCard poll={poll} />
      </ToastHost>
    </QueryClientProvider>,
  );
}

let alert: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => alert.mockRestore());

it('sends the answer that was chosen', async () => {
  mockPost.mockResolvedValue({});
  renderPoll();

  fireEvent.press(screen.getByText('No'));
  fireEvent.press(screen.getByText('Submit my vote'));

  await waitFor(() =>
    expect(mockPost).toHaveBeenCalledWith('/notices/polls/p1/vote', { optionId: 'o-no' }),
  );
  expect(await screen.findByText('Vote submitted')).toBeTruthy();
});

it('says in a toast when a vote did not go through', async () => {
  mockPost.mockRejectedValue(new Error('Voting has closed'));
  renderPoll();

  fireEvent.press(screen.getByText('Yes'));
  fireEvent.press(screen.getByText('Submit my vote'));

  expect(await screen.findByText('Your vote wasn’t submitted. Voting has closed')).toBeTruthy();
  expect(alert).not.toHaveBeenCalled();
});
