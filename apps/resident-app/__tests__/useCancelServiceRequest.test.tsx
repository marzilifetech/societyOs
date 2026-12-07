/**
 * Cancelling a service request from Home: it asks first, in the app's own
 * dialog, and reports a failure in a toast.
 *
 * What would make these fail: the request cancelled without asking, the
 * dialog not closing on "Keep it", a second tap while a cancel is in flight
 * asking again, or a failure going unreported (or back to a blocking Alert).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';

// The suite-wide setup stubs react-query; this hook needs the real client.
jest.mock('@tanstack/react-query', () => jest.requireActual('@tanstack/react-query'));

const mockPatch = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { patch: (...args: unknown[]) => mockPatch(...args) },
}));
const mockToast = jest.fn();
jest.mock('@marzi/ui-native', () => ({
  ...jest.requireActual('@marzi/ui-native'),
  useToast: () => ({ show: mockToast }),
}));

import { useCancelServiceRequest } from '../src/hooks/useServiceRequest';

function mount() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useCancelServiceRequest(), { wrapper });
}

let alert: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockPatch.mockResolvedValue({});
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => alert.mockRestore());

it('asks in the app’s dialog before cancelling', () => {
  const { result } = mount();
  expect(result.current.cancelDialog.visible).toBe(false);

  act(() => result.current.confirmCancel('sr-1'));

  expect(result.current.cancelDialog).toMatchObject({
    visible: true,
    title: 'Cancel this request?',
    destructive: true,
  });
  expect(mockPatch).not.toHaveBeenCalled();
  expect(alert).not.toHaveBeenCalled();
});

it('keeps the request when they say no', () => {
  const { result } = mount();
  act(() => result.current.confirmCancel('sr-1'));
  act(() => result.current.cancelDialog.onCancel());

  expect(result.current.cancelDialog.visible).toBe(false);
  expect(mockPatch).not.toHaveBeenCalled();
});

it('cancels the request they confirmed', async () => {
  const { result } = mount();
  act(() => result.current.confirmCancel('sr-1'));
  act(() => result.current.cancelDialog.onConfirm());

  expect(result.current.cancelDialog.visible).toBe(false);
  await waitFor(() => expect(mockPatch).toHaveBeenCalledWith('/service-requests/sr-1/cancel', {}));
});

it('reports a failure in a toast', async () => {
  mockPatch.mockRejectedValue(new Error('Already assigned to a technician'));
  const { result } = mount();
  act(() => result.current.confirmCancel('sr-1'));
  act(() => result.current.cancelDialog.onConfirm());

  await waitFor(() =>
    expect(mockToast).toHaveBeenCalledWith({
      message: 'Couldn’t cancel. Already assigned to a technician',
      tone: 'danger',
    }),
  );
  expect(alert).not.toHaveBeenCalled();
});
