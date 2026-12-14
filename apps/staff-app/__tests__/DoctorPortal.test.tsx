/**
 * Staff → Doctor portal (BRD §3.2.5), shipped in the direct APK only.
 *
 * What would make these fail: the portal reachable in the Play build; the
 * availability switch or the schedule form read from anything but the
 * doctor's own record (GET /medical/doctor/me) — the form opening empty and
 * one Save wiping the real schedule; today's list taken from the phone's
 * zone instead of India's; an appointment completed on one tap; a slot the
 * booking flow cannot read saved; a failure lost or wiping the form.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.mock('nativewind', () => ({ useColorScheme: () => ({ colorScheme: 'light' }) }));

const mockHealth = { on: true };
jest.mock('../src/lib/features', () => ({
  get HEALTH_ENABLED() {
    return mockHealth.on;
  },
}));

jest.mock('expo-router', () => {
  const { createElement } = jest.requireActual('react');
  const RN = jest.requireActual('react-native');
  const StackFn = () => createElement(RN.Text, null, 'doctor-stack');
  StackFn.Screen = () => null;
  return {
    router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
    useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
    Stack: StackFn,
    Redirect: ({ href }: { href: string }) => createElement(RN.Text, null, `redirect:${href}`),
  };
});

const mockGet = jest.fn();
const mockPatch = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    patch: (...args: unknown[]) => mockPatch(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

import { router } from 'expo-router';

import AppointmentsScreen from '../app/doctor/appointments';
import DoctorHome from '../app/doctor';
import DoctorLayout from '../app/doctor/_layout';
import ScheduleScreen from '../app/doctor/schedule';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderWith(node: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>{node}</ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const DAY_MS = 24 * 60 * 60_000;
/** The India calendar day `offset` days from now, as the API's @db.Date. */
const istDay = (offset = 0) =>
  `${new Date(Date.now() + 330 * 60_000 + offset * DAY_MS).toISOString().slice(0, 10)}T00:00:00.000Z`;

const ME = {
  id: 'd-1',
  name: 'Dr. Meera Iyer',
  designation: 'General physician',
  isAvailable: true,
  availableDays: ['Mon', 'Thu'],
  timeSlots: ['09:00', '11:30'],
};
const ASHA = {
  id: 'a-1',
  date: istDay(0),
  timeSlot: '10:30',
  status: 'BOOKED',
  notes: 'Knee pain, follow-up',
  resident: { user: { name: 'Asha Rao' }, flat: { block: 'A', number: '101' } },
};
const KIRAN = {
  ...ASHA,
  id: 'a-2',
  date: istDay(1),
  timeSlot: '09:00',
  notes: null,
  resident: { user: { name: 'Kiran Shah' }, flat: { block: 'B', number: '202' } },
};

const routes = (over: Record<string, unknown> = {}) =>
  mockGet.mockImplementation(async (path: string) => {
    if (path in over) {
      const v = over[path];
      if (v instanceof Error) throw v;
      return v;
    }
    if (path === '/medical/doctor/me') return ME;
    if (path === '/medical/doctor/my-appointments') return [ASHA, KIRAN];
    throw new Error(`unexpected ${path}`);
  });

beforeEach(() => {
  jest.clearAllMocks();
  mockHealth.on = true;
});

describe('the channel', () => {
  it('the Play build sends /doctor home', () => {
    mockHealth.on = false;
    render(<DoctorLayout />);
    expect(screen.getByText('redirect:/(tabs)')).toBeTruthy();
  });

  it('the APK build opens the portal', () => {
    render(<DoctorLayout />);
    expect(screen.getByText('doctor-stack')).toBeTruthy();
    expect(screen.queryByText(/^redirect:/)).toBeNull();
  });
});

describe('Doctor home', () => {
  it('shows a placeholder while it loads', () => {
    mockGet.mockReturnValue(new Promise(() => undefined));
    renderWith(<DoctorHome />);
    expect(screen.getByTestId('doctor-loading')).toBeTruthy();
  });

  it('reads availability from the doctor’s own record, and lists only today’s patients', async () => {
    routes();
    renderWith(<DoctorHome />);
    const toggle = await screen.findByRole('switch', { name: 'Taking bookings' });
    expect(toggle.props.accessibilityState).toEqual(expect.objectContaining({ checked: true }));
    expect(mockGet).toHaveBeenCalledWith('/medical/doctor/me');
    expect(screen.getByText('A-101 · Asha Rao')).toBeTruthy();
    expect(screen.queryByText('B-202 · Kiran Shah')).toBeNull();
  });

  it('turning bookings off reaches the server; a failure says so', async () => {
    routes();
    mockPatch.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('offline'));
    renderWith(<DoctorHome />);
    const toggle = await screen.findByRole('switch', { name: 'Taking bookings' });
    await act(async () => fireEvent.press(toggle));
    expect(mockPatch).toHaveBeenCalledWith('/medical/doctor/availability', {});
    await act(async () => fireEvent.press(screen.getByRole('switch', { name: 'Taking bookings' })));
    expect(await screen.findByText('Availability not changed. offline')).toBeTruthy();
  });

  it('says so when nobody is booked today', async () => {
    routes({ '/medical/doctor/my-appointments': [KIRAN] });
    renderWith(<DoctorHome />);
    expect(await screen.findByText('No appointments today')).toBeTruthy();
  });

  it('a failed load offers Try again', async () => {
    routes({ '/medical/doctor/me': new Error('Doctor profile not found for this account') });
    renderWith(<DoctorHome />);
    expect(await screen.findByText('Could not load your portal.')).toBeTruthy();
    routes();
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('switch', { name: 'Taking bookings' })).toBeTruthy();
  });

  it.each([
    ['All appointments', '/doctor/appointments'],
    ['My schedule', '/doctor/schedule'],
  ])('%s opens %s', async (label, href) => {
    routes();
    renderWith(<DoctorHome />);
    fireEvent.press(await screen.findByRole('button', { name: label }));
    expect(router.push).toHaveBeenCalledWith(href);
  });
});

describe('Appointments', () => {
  it('lists what is coming up, with patient, flat, day and slot', async () => {
    routes();
    renderWith(<AppointmentsScreen />);
    expect(await screen.findByText('A-101 · Asha Rao')).toBeTruthy();
    expect(screen.getByText('B-202 · Kiran Shah')).toBeTruthy();
    expect(screen.getByText('Knee pain, follow-up')).toBeTruthy();
    expect(screen.getAllByText('Booked').length).toBe(2);
  });

  it('marks one complete only after asking, then says so', async () => {
    routes();
    mockPatch.mockResolvedValue({});
    renderWith(<AppointmentsScreen />);
    fireEvent.press(
      await screen.findByRole('button', { name: 'Mark the appointment with Asha Rao complete' }),
    );
    expect(mockPatch).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.press(
        within(screen.getByTestId('complete-dialog')).getByRole('button', {
          name: 'Mark complete',
        }),
      );
    });
    expect(mockPatch).toHaveBeenCalledWith('/medical/appointments/a-1/complete', {});
    expect(await screen.findByText('Appointment completed')).toBeTruthy();
  });

  it('a failure to complete says why', async () => {
    routes();
    mockPatch.mockRejectedValue(new Error('Appointment not found'));
    renderWith(<AppointmentsScreen />);
    fireEvent.press(
      await screen.findByRole('button', { name: 'Mark the appointment with Asha Rao complete' }),
    );
    await act(async () => {
      fireEvent.press(
        within(screen.getByTestId('complete-dialog')).getByRole('button', {
          name: 'Mark complete',
        }),
      );
    });
    expect(await screen.findByText('Not marked complete. Appointment not found')).toBeTruthy();
  });

  it('says so when nothing is booked', async () => {
    routes({ '/medical/doctor/my-appointments': [] });
    renderWith(<AppointmentsScreen />);
    expect(await screen.findByText('No upcoming appointments')).toBeTruthy();
  });

  it('a failed load offers Try again', async () => {
    routes({ '/medical/doctor/my-appointments': new Error('offline') });
    renderWith(<AppointmentsScreen />);
    expect(await screen.findByText('Could not load appointments.')).toBeTruthy();
  });
});

describe('Schedule', () => {
  const day = (name: string) => screen.getByRole('checkbox', { name });

  it('opens with the days and slots the doctor saved, not empty', async () => {
    routes();
    renderWith(<ScheduleScreen />);
    await screen.findByRole('checkbox', { name: 'Mon' });
    expect(day('Mon').props.accessibilityState).toEqual(expect.objectContaining({ checked: true }));
    expect(day('Thu').props.accessibilityState).toEqual(expect.objectContaining({ checked: true }));
    expect(day('Tue').props.accessibilityState).toEqual(
      expect.objectContaining({ checked: false }),
    );
    expect(screen.getByText('09:00')).toBeTruthy();
    expect(screen.getByText('11:30')).toBeTruthy();
  });

  it('saves exactly what is chosen, days in week order and slots in time order', async () => {
    routes();
    mockPost.mockResolvedValue({});
    renderWith(<ScheduleScreen />);
    await screen.findByRole('checkbox', { name: 'Mon' });
    fireEvent.press(day('Sat'));
    fireEvent.press(day('Mon'));
    fireEvent.press(day('Tue'));
    fireEvent.changeText(screen.getByLabelText('New time slot'), '08:15');
    fireEvent.press(screen.getByRole('button', { name: 'Add time slot' }));
    fireEvent.press(screen.getByRole('button', { name: 'Remove 11:30' }));
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Save schedule' })));
    expect(mockPost).toHaveBeenCalledWith('/medical/doctor/slots', {
      availableDays: ['Tue', 'Thu', 'Sat'],
      timeSlots: ['08:15', '09:00'],
    });
    expect(await screen.findByText('Schedule saved')).toBeTruthy();
  });

  it('refuses a slot not in HH:MM, and says how to write it', async () => {
    routes();
    renderWith(<ScheduleScreen />);
    await screen.findByRole('checkbox', { name: 'Mon' });
    fireEvent.changeText(screen.getByLabelText('New time slot'), '9am');
    fireEvent.press(screen.getByRole('button', { name: 'Add time slot' }));
    expect(screen.getByText('Use 24-hour time, like 09:00 or 14:30.')).toBeTruthy();
    expect(screen.queryByText('9am')).toBeNull();
  });

  it('a failed save keeps the form and says why', async () => {
    routes();
    mockPost.mockRejectedValue(new Error('timeSlots must match'));
    renderWith(<ScheduleScreen />);
    await screen.findByRole('checkbox', { name: 'Mon' });
    fireEvent.press(day('Fri'));
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Save schedule' })));
    expect(await screen.findByText('Schedule not saved')).toBeTruthy();
    expect(day('Fri').props.accessibilityState).toEqual(expect.objectContaining({ checked: true }));
  });

  it('a failed load offers Try again, and no form to save over the real schedule', async () => {
    routes({ '/medical/doctor/me': new Error('offline') });
    renderWith(<ScheduleScreen />);
    expect(await screen.findByText('Could not load your schedule.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save schedule' })).toBeNull();
  });
});
