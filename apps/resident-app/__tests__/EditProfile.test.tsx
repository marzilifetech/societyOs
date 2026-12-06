/**
 * Profile → Personal details: the resident's name and email.
 *
 * What would make these fail: a Save button greyed out with no word on why
 * (a one-letter name); an email like "ravi@" saved, since the server takes
 * any string; a cleared email silently kept (an empty field was sent as
 * "no change"); a blocking alert after a save, or a failed save that only
 * pops one; an empty form offered over a profile that did not load, which
 * would save blanks over the real name.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: () => mockBack(), replace: jest.fn(), canGoBack: () => true },
  useSegments: () => [],
}));
const mockGet = jest.fn();
const mockPatch = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    patch: (...args: unknown[]) => mockPatch(...args),
  },
}));

import EditProfileScreen from '../app/profile/edit';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';
import { useAuthStore } from '../src/store/auth.store';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const PROFILE = { user: { name: 'Asha Rao', email: 'asha@example.com', phone: '+919800000001' } };

function renderEdit() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <EditProfileScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const field = (label: string) => screen.getByLabelText(label);
const save = async () => {
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
  });
};

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue(PROFILE);
  mockPatch.mockResolvedValue(PROFILE);
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  useAuthStore.setState({ user: { id: 'u1', name: 'Asha Rao' } as never });
});

it('fills the form from the profile, and shows the phone as fixed', async () => {
  renderEdit();
  expect((await screen.findByLabelText('Full name')).props.value).toBe('Asha Rao');
  expect(field('Email (optional)').props.value).toBe('asha@example.com');
  expect(screen.getByText('+919800000001')).toBeTruthy();
});

it('a too-short name is said so under the field, and nothing is sent', async () => {
  renderEdit();
  fireEvent.changeText(await screen.findByLabelText('Full name'), 'A');
  await save();
  expect(screen.getByText(/at least 2 letters/)).toBeTruthy();
  expect(mockPatch).not.toHaveBeenCalled();
});

it('an email that is not one is caught before it is saved', async () => {
  renderEdit();
  fireEvent.changeText(await screen.findByLabelText('Email (optional)'), 'asha@');
  await save();
  expect(screen.getByText(/full email address/)).toBeTruthy();
  expect(mockPatch).not.toHaveBeenCalled();
});

it('saves the trimmed details, updates the signed-in name, says so and goes back', async () => {
  renderEdit();
  fireEvent.changeText(await screen.findByLabelText('Full name'), '  Asha R Rao ');
  await save();
  expect(mockPatch).toHaveBeenCalledWith('/residents/me', {
    name: 'Asha R Rao',
    email: 'asha@example.com',
  });
  expect(useAuthStore.getState().user?.name).toBe('Asha R Rao');
  expect(await screen.findByText(/Saved/)).toBeTruthy();
  expect(mockBack).toHaveBeenCalled();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('clearing the email removes it, rather than keeping the old one', async () => {
  renderEdit();
  fireEvent.changeText(await screen.findByLabelText('Email (optional)'), '  ');
  await save();
  expect(mockPatch).toHaveBeenCalledWith('/residents/me', { name: 'Asha Rao', email: null });
});

it('a failed save says so on the screen and keeps what was typed', async () => {
  mockPatch.mockRejectedValueOnce(new Error('Network Error'));
  renderEdit();
  fireEvent.changeText(await screen.findByLabelText('Full name'), 'Asha Kumari');
  await save();
  expect(await screen.findByText('Your details were not saved')).toBeTruthy();
  expect(field('Full name').props.value).toBe('Asha Kumari');
  expect(mockBack).not.toHaveBeenCalled();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('a profile that did not load gets a retry, never an empty form to save', async () => {
  mockGet.mockRejectedValue(new Error('Network Error'));
  renderEdit();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(screen.queryByLabelText('Full name')).toBeNull();
});
