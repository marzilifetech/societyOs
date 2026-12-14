/**
 * Staff → Scan gate pass, on the design system.
 *
 * What would make these fail: a pass that needs the resident's approval
 * let straight in; a rejection sent on a single tap; the check-in decision
 * not reaching the server with the scanned token; a bad pass leaving the
 * guard with no way to scan again; the camera ask not on a deliberate tap;
 * light-only colours at night.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';

const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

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
const mockCheck = jest.fn();
const mockEnsure = jest.fn();
jest.mock('../src/lib/permissions', () => ({
  checkPermission: (...args: unknown[]) => mockCheck(...args),
  ensurePermission: (...args: unknown[]) => mockEnsure(...args),
}));
// The camera itself: a button that "reads" a pass.
jest.mock('../src/components/QrScanner', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    nativeScannerAvailable: true,
    QrScanner: ({ onScan }: { onScan: (data: string) => void }) => (
      <Text accessibilityRole="button" onPress={() => onScan('tok123')}>
        Read pass
      </Text>
    ),
  };
});

import QrScanScreen from '../app/scan/qr';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderScan() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <QrScanScreen />
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const visitor = (approvalStatus: string) => ({
  id: 'v1',
  name: 'Ravi Kumar',
  purpose: 'Guest',
  approvalStatus,
  status: 'EXPECTED',
  resident: { flat: { block: 'B', number: '204' } },
});

async function scan() {
  const camera = await screen.findByRole('button', { name: 'Read pass' });
  await act(async () => {
    fireEvent.press(camera);
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
  mockCheck.mockResolvedValue({ granted: true });
  mockEnsure.mockResolvedValue({ granted: true });
  mockPost.mockResolvedValue({});
});

it('asks for the camera only on a tap', async () => {
  mockCheck.mockResolvedValue({ granted: false });
  renderScan();
  expect(await screen.findByText('Camera access needed')).toBeTruthy();
  expect(mockEnsure).not.toHaveBeenCalled();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Allow camera' }));
  });
  expect(mockEnsure).toHaveBeenCalledWith('camera', expect.anything());
  expect(await screen.findByRole('button', { name: 'Read pass' })).toBeTruthy();
});

it('lets an approved visitor in with the scanned pass', async () => {
  mockGet.mockResolvedValue(visitor('APPROVED'));
  renderScan();
  await scan();
  expect(mockGet).toHaveBeenCalledWith('/visitors/qr/tok123');
  expect(screen.getByText('Ravi Kumar')).toBeTruthy();
  expect(screen.getByText('B-204')).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Allow entry' }));
  });
  expect(mockPost).toHaveBeenCalledWith('/visitors/check-in', {
    qrToken: 'tok123',
    decision: 'ALLOW',
  });
  expect(screen.getByText('Entry allowed')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Scan next visitor' }));
  expect(screen.getByRole('button', { name: 'Read pass' })).toBeTruthy();
});

it('needs an approval before entry, and asks before a rejection', async () => {
  mockGet.mockResolvedValue(visitor('PENDING'));
  mockPatch.mockResolvedValue(visitor('APPROVED'));
  renderScan();
  await scan();
  expect(screen.queryByRole('button', { name: 'Allow entry' })).toBeNull();

  fireEvent.press(screen.getByRole('button', { name: 'Reject' }));
  expect(mockPatch).not.toHaveBeenCalled();
  fireEvent.press(
    within(screen.getByTestId('reject-dialog')).getByRole('button', { name: 'Cancel' }),
  );

  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Approve' }));
  });
  expect(mockPatch).toHaveBeenCalledWith('/staff/visitors/v1/approve', {});
  expect(screen.getByRole('button', { name: 'Allow entry' })).toBeTruthy();
});

it('says a rejected visitor cannot enter, with no way to let them in', async () => {
  mockGet.mockResolvedValue(visitor('REJECTED'));
  renderScan();
  await scan();
  expect(screen.getByText('This visitor was rejected and cannot enter.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Allow entry' })).toBeNull();
});

it('lets the guard scan again after a bad pass', async () => {
  mockGet.mockRejectedValue(new Error('This pass has expired.'));
  renderScan();
  await scan();
  expect(screen.getByText('Pass not valid')).toBeTruthy();
  expect(screen.getByText('This pass has expired.')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Scan again' }));
  expect(screen.getByRole('button', { name: 'Read pass' })).toBeTruthy();
});

it('draws from the dark palette at night', async () => {
  mockScheme.colorScheme = 'dark';
  mockGet.mockResolvedValue(visitor('APPROVED'));
  renderScan();
  await scan();
  const bg = StyleSheet.flatten(screen.getByTestId('staff-qr-scan').props.style).backgroundColor;
  expect(bg).toBe(palettes.dark.background);
});

describe('typing the code when the QR will not scan', () => {
  const router = jest.requireMock('expo-router') as {
    useLocalSearchParams: () => Record<string, string>;
  };
  const noParams = router.useLocalSearchParams;
  afterEach(() => {
    router.useLocalSearchParams = noParams;
  });

  async function typeCode(code: string) {
    fireEvent.press(await screen.findByRole('button', { name: /^Type the code/ }));
    fireEvent.changeText(screen.getByLabelText('Pass code'), code);
  }
  async function findPass() {
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Find pass' }));
    });
  }

  it('a typed code finds the pass, and the entry is recorded with it', async () => {
    mockGet.mockResolvedValue(visitor('APPROVED'));
    renderScan();
    await typeCode('ab12 cd34');
    await findPass();
    expect(mockGet).toHaveBeenCalledWith('/visitors/qr/AB12CD34');
    expect(screen.getByText('Ravi Kumar')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Allow entry' }));
    });
    expect(mockPost).toHaveBeenCalledWith('/visitors/check-in', {
      qrToken: 'AB12CD34',
      decision: 'ALLOW',
    });
  });

  it('Find pass waits for all eight characters, and names a character no pass has', async () => {
    renderScan();
    await typeCode('AB12');
    expect(screen.getByRole('button', { name: 'Find pass' })).toBeDisabled();
    fireEvent.changeText(screen.getByLabelText('Pass code'), 'AB12CDZZ');
    expect(screen.getByText('A pass code has only 0–9 and A–F.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Find pass' })).toBeDisabled();
    expect(mockGet).not.toHaveBeenCalled();
  });

  it('a code with no pass says so, and the guard can type it again', async () => {
    mockGet.mockRejectedValue(Object.assign(new Error('Visitor not found'), { status: 404 }));
    renderScan();
    await typeCode('AB12CD34');
    await findPass();
    expect(
      screen.getByText('No pass has the code AB12CD34. Check it with the visitor.'),
    ).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Type the code again' }));
    expect(screen.getByLabelText('Pass code').props.value).toBe('AB12CD34');
  });

  it('an expired pass found by code keeps the server’s reason', async () => {
    mockGet.mockRejectedValue(Object.assign(new Error('This pass has expired.'), { status: 410 }));
    renderScan();
    await typeCode('AB12CD34');
    await findPass();
    expect(screen.getByText('This pass has expired.')).toBeTruthy();
  });

  it('without camera access the guard can still type the code', async () => {
    mockCheck.mockResolvedValue({ granted: false });
    mockGet.mockResolvedValue(visitor('APPROVED'));
    renderScan();
    expect(await screen.findByText('Camera access needed')).toBeTruthy();
    await typeCode('AB12CD34');
    await findPass();
    expect(mockGet).toHaveBeenCalledWith('/visitors/qr/AB12CD34');
    expect(screen.getByText('Ravi Kumar')).toBeTruthy();
  });

  it('opened from home with entry=code, the code field is already open', async () => {
    router.useLocalSearchParams = () => ({ entry: 'code' });
    renderScan();
    expect(await screen.findByLabelText('Pass code')).toBeTruthy();
  });
});
