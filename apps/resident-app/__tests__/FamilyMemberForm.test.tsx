/**
 * Adding and editing a family member.
 *
 * What would make these fail: an alert per missing field; an emergency
 * contact saved with no number to call; empty optional fields sent as blank
 * strings; no way to change or remove someone once added; a removal without
 * asking; a failure shown in an alert.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: (...a: unknown[]) => mockBack(...a),
    replace: (...a: unknown[]) => mockReplace(...a),
    canGoBack: () => true,
  },
  useSegments: () => [],
  useFocusEffect: () => {},
  useLocalSearchParams: () => mockParams,
}));
const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPatch = jest.fn();
const mockDelete = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
    patch: (...args: unknown[]) => mockPatch(...args),
    delete: (...args: unknown[]) => mockDelete(...args),
  },
}));
// The native date picker cannot be driven here: a text field stands in.
jest.mock('../src/components/common/DateField', () => {
  const { createElement } = jest.requireActual('react');
  const { TextField } = jest.requireActual('@marzi/ui-native');
  return {
    DateField: (p: { label: string; value: string; onChange: (v: string) => void }) =>
      createElement(TextField, { label: p.label, value: p.value ?? '', onChangeText: p.onChange }),
  };
});

import EditFamilyMemberScreen from '../app/family/[id]';
import AddFamilyMemberScreen from '../app/family/add';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const RAVI = {
  id: 'f1',
  name: 'Ravi Kumar',
  relationship: 'Son',
  phone: '98765 43210',
  dateOfBirth: '1990-04-12T00:00:00.000Z',
  bloodGroup: 'B+',
  isEmergencyContact: true,
};

async function renderScreen(Screen: () => React.JSX.Element) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <Screen />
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
  mockParams = {};
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockGet.mockResolvedValue([RAVI]);
  mockPost.mockResolvedValue({ id: 'f9' });
  mockPatch.mockResolvedValue(RAVI);
  mockDelete.mockResolvedValue({});
});
afterEach(() => {
  expect(alertSpy).not.toHaveBeenCalled();
  alertSpy.mockRestore();
});

describe('adding', () => {
  it('saves what was given, and nothing blank', async () => {
    await renderScreen(AddFamilyMemberScreen);

    fireEvent.changeText(screen.getByLabelText('Full name'), ' Asha Menon ');
    fireEvent.press(screen.getByRole('radio', { name: 'Daughter' }));
    fireEvent.changeText(screen.getByLabelText('Phone (optional)'), '91234 56789');
    fireEvent.press(screen.getByRole('radio', { name: 'O+' }));
    fireEvent(screen.getByRole('switch', { name: 'Emergency contact' }), 'valueChange', true);
    fireEvent.press(screen.getByRole('button', { name: 'Add family member' }));

    expect(await screen.findByText('Asha Menon added.')).toBeTruthy();
    expect(mockPost).toHaveBeenCalledWith('/family-members', {
      name: 'Asha Menon',
      relationship: 'Daughter',
      phone: '91234 56789',
      bloodGroup: 'O+',
      isEmergencyContact: true,
    });
    expect(mockBack).toHaveBeenCalled();
  });

  it('says what is missing under each field, not in alerts', async () => {
    await renderScreen(AddFamilyMemberScreen);

    fireEvent.press(screen.getByRole('button', { name: 'Add family member' }));
    expect(screen.getByText('Enter their name.')).toBeTruthy();
    expect(screen.getByText('Choose how they are related to you.')).toBeTruthy();
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('will not make someone an emergency contact without a number', async () => {
    await renderScreen(AddFamilyMemberScreen);

    fireEvent.changeText(screen.getByLabelText('Full name'), 'Asha Menon');
    fireEvent.press(screen.getByRole('radio', { name: 'Daughter' }));
    fireEvent(screen.getByRole('switch', { name: 'Emergency contact' }), 'valueChange', true);
    fireEvent.press(screen.getByRole('button', { name: 'Add family member' }));

    expect(
      screen.getByText('Add their phone number to make them an emergency contact.'),
    ).toBeTruthy();
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('says when they were not added', async () => {
    mockPost.mockRejectedValueOnce(new Error('Network down'));
    await renderScreen(AddFamilyMemberScreen);

    fireEvent.changeText(screen.getByLabelText('Full name'), 'Asha Menon');
    fireEvent.press(screen.getByRole('radio', { name: 'Daughter' }));
    fireEvent.press(screen.getByRole('button', { name: 'Add family member' }));

    expect(await screen.findByText('Not saved')).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
  });
});

describe('editing', () => {
  beforeEach(() => {
    mockParams = { id: 'f1' };
  });

  it('starts from what is saved, and saves the change', async () => {
    await renderScreen(EditFamilyMemberScreen);

    expect(await screen.findByDisplayValue('Ravi Kumar')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Son' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'B+' })).toBeChecked();
    expect(screen.getByDisplayValue('1990-04-12')).toBeTruthy();

    fireEvent(screen.getByRole('switch', { name: 'Emergency contact' }), 'valueChange', false);
    fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Saved.')).toBeTruthy();
    expect(mockPatch).toHaveBeenCalledWith('/family-members/f1', {
      name: 'Ravi Kumar',
      relationship: 'Son',
      phone: '98765 43210',
      dateOfBirth: '1990-04-12',
      bloodGroup: 'B+',
      isEmergencyContact: false,
    });
    expect(mockBack).toHaveBeenCalled();
  });

  it('removes them only after asking', async () => {
    await renderScreen(EditFamilyMemberScreen);

    fireEvent.press(await screen.findByRole('button', { name: 'Remove Ravi Kumar' }));
    expect(mockDelete).not.toHaveBeenCalled();
    fireEvent.press(
      within(screen.getByTestId('remove-member-dialog')).getByRole('button', { name: 'Remove' }),
    );

    expect(await screen.findByText('Ravi Kumar removed.')).toBeTruthy();
    expect(mockDelete).toHaveBeenCalledWith('/family-members/f1');
    expect(mockReplace).toHaveBeenCalledWith('/family');
  });

  it('says when they are no longer listed', async () => {
    mockGet.mockResolvedValue([]);
    await renderScreen(EditFamilyMemberScreen);

    expect(await screen.findByText('This family member is no longer listed')).toBeTruthy();
  });
});
