/**
 * Staff → Documents (list, preview, upload), on the design system.
 *
 * What would make these fail: a document's state carried by colour alone; a
 * privately stored document offered as a button that does nothing; an ID
 * document uploaded publicly, or recorded under the wrong type; a PDF the
 * media service will refuse accepted at pick time (it failed only after
 * uploading); success or failure shown as a modal; light-only colours.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  Stack: { Screen: () => null },
}));
jest.mock('react-native-webview', () => () => null);
const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

const mockList = jest.fn();
jest.mock('../src/lib/unwrapped-get', () => ({
  getUnwrappedArray: (...args: unknown[]) => mockList(...args),
}));
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { post: (...args: unknown[]) => mockPost(...args) },
}));
const mockPick = jest.fn();
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: (...args: unknown[]) => mockPick(...args),
}));
const mockUpload = jest.fn();
jest.mock('../src/lib/photo-upload', () => ({
  uploadViaMedia: (...args: unknown[]) => mockUpload(...args),
}));
jest.mock('../src/lib/upload', () => ({
  MAX_IMAGE_BYTES: 1_000_000,
  MAX_DOCUMENT_BYTES: 5_000_000,
  compressImageUnder: jest.fn(async (uri: string) => ({ uri, size: 200_000 })),
}));

import DocumentsScreen from '../app/documents';
import DocumentUploadScreen from '../app/documents/upload';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderScreen(Screen: () => React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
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
}

const pdf = (size: number) => ({
  canceled: false,
  assets: [{ uri: 'file:///pan.pdf', name: 'pan.pdf', mimeType: 'application/pdf', size }],
});

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
  mockList.mockResolvedValue([]);
  mockPost.mockResolvedValue({});
  mockUpload.mockResolvedValue({ s3Key: 'private/pan.pdf' });
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

describe('documents', () => {
  it('names each state in words, and previews only what can be shown', async () => {
    mockList.mockResolvedValue([
      {
        id: 'd1',
        type: 'CONTRACT',
        name: 'Contract',
        fileUrl: 'https://cdn/c.jpg',
        status: 'VERIFIED',
      },
      { id: 'd2', type: 'AADHAAR', name: 'Aadhaar', fileUrl: null, isPrivate: true },
    ]);
    renderScreen(DocumentsScreen);
    expect(await screen.findByText('Verified')).toBeTruthy();
    expect(screen.getByText('Pending')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Aadhaar/ })).toBeNull();
    expect(screen.getByText(/Stored securely/)).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: /^Contract/ }));
    const preview = screen.getByTestId('document-preview');
    fireEvent.press(within(preview).getByRole('button', { name: 'Close preview' }));
    expect(screen.queryByTestId('document-preview')).toBeNull();
  });

  it('leads to an upload when there are none', async () => {
    renderScreen(DocumentsScreen);
    expect(await screen.findByText('No documents yet')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Upload your first document' }));
    expect(router.push).toHaveBeenCalledWith('/documents/upload');
  });

  it('draws from the dark palette at night', async () => {
    mockScheme.colorScheme = 'dark';
    renderScreen(DocumentsScreen);
    await screen.findByText('No documents yet');
    const bg = StyleSheet.flatten(
      screen.getByTestId('staff-documents').props.style,
    ).backgroundColor;
    expect(bg).toBe(palettes.dark.background);
  });
});

describe('upload', () => {
  it('waits for a file, then uploads it privately under the chosen type', async () => {
    mockPick.mockResolvedValue(pdf(400_000));
    renderScreen(DocumentUploadScreen);
    expect(screen.getByText('Choose a file first.')).toBeTruthy();
    fireEvent.press(screen.getByRole('radio', { name: 'PAN' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Choose a file' }));
    });
    expect(screen.getByText('pan.pdf')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Upload' }));
    });
    expect(mockUpload).toHaveBeenCalledWith(
      'file:///pan.pdf',
      expect.objectContaining({ visibility: 'private', contentType: 'application/pdf' }),
    );
    expect(mockPost).toHaveBeenCalledWith('/staff/documents/confirm', {
      key: 'private/pan.pdf',
      type: 'PAN',
    });
    expect(router.back).toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('refuses a PDF over 5 MB when it is picked, and says what to do', async () => {
    mockPick.mockResolvedValue(pdf(7_000_000));
    renderScreen(DocumentUploadScreen);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Choose a file' }));
    });
    expect(screen.getByText('Choose a PDF under 5 MB, or take a photo instead.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Upload' }).props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('shows a failure beside the button', async () => {
    mockPick.mockResolvedValue(pdf(400_000));
    mockUpload.mockRejectedValueOnce(new Error('Upload timed out'));
    renderScreen(DocumentUploadScreen);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Choose a file' }));
    });
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Upload' }));
    });
    expect(screen.getByText('Upload timed out')).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('draws from the dark palette at night', () => {
    mockScheme.colorScheme = 'dark';
    renderScreen(DocumentUploadScreen);
    const bg = StyleSheet.flatten(
      screen.getByTestId('staff-document-upload').props.style,
    ).backgroundColor;
    expect(bg).toBe(palettes.dark.background);
  });
});
