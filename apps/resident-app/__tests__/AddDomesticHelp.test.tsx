/**
 * Adding a cook, maid or driver.
 *
 * What would make these fail: a missing name or role reported by blocking
 * alerts instead of under the field; a role chooser a screen reader reads as
 * plain text; a failed registration (or photo upload) that only pops an
 * alert; the request body changing shape (the API takes the role label).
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
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { post: (...args: unknown[]) => mockPost(...args) },
}));
const mockPick = jest.fn();
const mockUpload = jest.fn();
jest.mock('../src/lib/photo-upload', () => ({
  pickImageFromLibrary: () => mockPick(),
  uploadViaMedia: (...a: unknown[]) => mockUpload(...a),
}));

import AddDomesticHelpScreen from '../app/domestic-help/add';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderAdd() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <AddDomesticHelpScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const register = async () => {
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Register helper' }));
  });
};

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockPost.mockResolvedValue({ id: 'h9' });
  mockPick.mockResolvedValue('file:///photo.jpg');
  mockUpload.mockResolvedValue({ publicUrl: 'https://media.example/h.jpg', s3Key: 'k' });
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

it('a missing name and role are said under their fields, and nothing is sent', async () => {
  renderAdd();
  await register();
  expect(screen.getByText(/Enter their name/)).toBeTruthy();
  expect(screen.getByText(/Choose what they do/)).toBeTruthy();
  expect(mockPost).not.toHaveBeenCalled();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('registers with the role label the API takes, then says so and goes back', async () => {
  renderAdd();
  fireEvent.changeText(screen.getByLabelText('Full name'), ' Lakshmi Devi ');
  fireEvent.press(screen.getByRole('radio', { name: 'Cook' }));
  fireEvent.changeText(screen.getByLabelText('Phone (optional)'), '9800000002');
  fireEvent.press(screen.getByRole('switch', { name: 'Gate access' }));
  await register();
  expect(mockPost).toHaveBeenCalledWith('/domestic-help', {
    name: 'Lakshmi Devi',
    role: 'Cook',
    phone: '9800000002',
    gateAccess: true,
    photoUrl: undefined,
  });
  expect(await screen.findByText(/Lakshmi Devi is registered/)).toBeTruthy();
  expect(mockBack).toHaveBeenCalled();
});

it('sends the uploaded photo', async () => {
  renderAdd();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: /Add a photo/ }));
  });
  fireEvent.changeText(screen.getByLabelText('Full name'), 'Ramesh Kumar');
  fireEvent.press(screen.getByRole('radio', { name: 'Driver' }));
  await register();
  expect(mockPost).toHaveBeenCalledWith(
    '/domestic-help',
    expect.objectContaining({ photoUrl: 'https://media.example/h.jpg' }),
  );
});

it('a photo that did not upload says so, without an alert', async () => {
  mockUpload.mockRejectedValueOnce(new Error('Upload failed'));
  renderAdd();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: /Add a photo/ }));
  });
  expect(await screen.findByText(/photo did not upload/)).toBeTruthy();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('a failed registration says so on the screen and keeps the form', async () => {
  mockPost.mockRejectedValueOnce(new Error('Network Error'));
  renderAdd();
  fireEvent.changeText(screen.getByLabelText('Full name'), 'Lakshmi Devi');
  fireEvent.press(screen.getByRole('radio', { name: 'Maid' }));
  await register();
  expect(await screen.findByText('Not registered')).toBeTruthy();
  expect(screen.getByLabelText('Full name').props.value).toBe('Lakshmi Devi');
  expect(mockBack).not.toHaveBeenCalled();
  expect(alertSpy).not.toHaveBeenCalled();
});
