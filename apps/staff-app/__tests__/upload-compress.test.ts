/**
 * Photos are shrunk before upload (BRD 4.5 "compressed upload to save mobile
 * data", 4.8 "works on 2G/3G"). A guard's camera writes 3–6 MB JPEGs; the media
 * service refuses anything over 1 MB, and on 2G every extra megabyte is
 * minutes.
 */
import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';

import {
  compressImage,
  compressImageUnder,
  DATA_SAVER_IMAGE_BYTES,
  MAX_IMAGE_BYTES,
} from '../src/lib/upload';
import { useSettingsStore } from '../src/store/settings.store';

jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn(),
  SaveFormat: { JPEG: 'jpeg' },
}));
jest.mock('expo-file-system/legacy', () => ({ getInfoAsync: jest.fn() }));

const manipulate = ImageManipulator.manipulateAsync as jest.Mock;
const getInfo = FileSystem.getInfoAsync as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  useSettingsStore.setState({ dataSaver: false });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  // Each attempt writes a new file named after its width.
  manipulate.mockImplementation(
    async (_uri: string, actions: Array<{ resize: { width: number } }>) => ({
      uri: `file:///shrunk-${actions[0].resize.width}.jpg`,
    }),
  );
});

/** Sizes on disk, by the width the file was shrunk to. */
function sizesByWidth(sizes: Record<number, number>) {
  getInfo.mockImplementation(async (uri: string) => {
    const width = Number(/shrunk-(\d+)/.exec(uri)?.[1]);
    return { exists: true, size: sizes[width] };
  });
}

describe('compressImage', () => {
  it('resizes to the width asked and saves a JPEG at the quality asked', async () => {
    await expect(
      compressImage('file:///camera.jpg', { maxWidth: 1024, quality: 0.5 }),
    ).resolves.toBe('file:///shrunk-1024.jpg');
    expect(manipulate).toHaveBeenCalledWith('file:///camera.jpg', [{ resize: { width: 1024 } }], {
      compress: 0.5,
      format: 'jpeg',
    });
  });

  it('falls back to the original photo when the phone cannot shrink it', async () => {
    manipulate.mockRejectedValueOnce(new Error('out of memory'));
    await expect(compressImage('file:///camera.jpg')).resolves.toBe('file:///camera.jpg');
  });
});

describe('compressImageUnder', () => {
  it('stops at the first attempt that fits under 1 MB', async () => {
    sizesByWidth({ 1600: 1_400_000, 1280: 800_000, 1024: 500_000 });
    await expect(compressImageUnder('file:///camera.jpg')).resolves.toEqual({
      uri: 'file:///shrunk-1280.jpg',
      size: 800_000,
    });
    expect(manipulate).toHaveBeenCalledTimes(2);
  });

  it('keeps a photo that fits at the first try at the larger size', async () => {
    sizesByWidth({ 1600: 600_000 });
    await expect(compressImageUnder('file:///camera.jpg')).resolves.toEqual({
      uri: 'file:///shrunk-1600.jpg',
      size: 600_000,
    });
    expect(manipulate).toHaveBeenCalledTimes(1);
  });

  it('steps width and quality down together, always from the original photo', async () => {
    sizesByWidth({ 1600: 3_000_000, 1280: 2_000_000, 1024: 1_500_000 });
    await compressImageUnder('file:///camera.jpg');
    expect(manipulate.mock.calls.map(([uri, actions, opts]) => [uri, actions, opts])).toEqual([
      ['file:///camera.jpg', [{ resize: { width: 1600 } }], { compress: 0.7, format: 'jpeg' }],
      ['file:///camera.jpg', [{ resize: { width: 1280 } }], { compress: 0.6, format: 'jpeg' }],
      ['file:///camera.jpg', [{ resize: { width: 1024 } }], { compress: 0.5, format: 'jpeg' }],
    ]);
  });

  it('hands back the smallest attempt and its size when nothing fits, for the caller to refuse', async () => {
    sizesByWidth({ 1600: 3_000_000, 1280: 2_000_000, 1024: 1_500_000 });
    const out = await compressImageUnder('file:///camera.jpg');
    expect(out).toEqual({ uri: 'file:///shrunk-1024.jpg', size: 1_500_000 });
    expect(out.size).toBeGreaterThan(MAX_IMAGE_BYTES);
  });

  it('keeps trying smaller when the size cannot be read', async () => {
    getInfo.mockResolvedValue({ exists: false });
    await expect(compressImageUnder('file:///camera.jpg')).resolves.toEqual({
      uri: 'file:///shrunk-1024.jpg',
      size: null,
    });
    expect(manipulate).toHaveBeenCalledTimes(3);
  });

  it('takes a tighter limit when one is given', async () => {
    sizesByWidth({ 1600: 400_000, 1280: 250_000, 1024: 150_000 });
    await expect(compressImageUnder('file:///camera.jpg', 200_000)).resolves.toEqual({
      uri: 'file:///shrunk-1024.jpg',
      size: 150_000,
    });
  });
});

/** BRD 4.8 "low data mode for photo compression": the Settings switch. */
describe('with Data saver on', () => {
  beforeEach(() => useSettingsStore.setState({ dataSaver: true }));

  it('aims under 250 KB, starting smaller, and still never re-compresses', async () => {
    expect(DATA_SAVER_IMAGE_BYTES).toBe(250_000);
    sizesByWidth({ 1024: 400_000, 800: 240_000, 640: 150_000 });
    await expect(compressImageUnder('file:///camera.jpg')).resolves.toEqual({
      uri: 'file:///shrunk-800.jpg',
      size: 240_000,
    });
    expect(manipulate.mock.calls.map(([uri, actions, opts]) => [uri, actions, opts])).toEqual([
      ['file:///camera.jpg', [{ resize: { width: 1024 } }], { compress: 0.5, format: 'jpeg' }],
      ['file:///camera.jpg', [{ resize: { width: 800 } }], { compress: 0.45, format: 'jpeg' }],
    ]);
  });

  it('hands back the smallest attempt when even that is over', async () => {
    sizesByWidth({ 1024: 900_000, 800: 600_000, 640: 300_000 });
    await expect(compressImageUnder('file:///camera.jpg')).resolves.toEqual({
      uri: 'file:///shrunk-640.jpg',
      size: 300_000,
    });
  });

  it('leaves a document scan, which asks for its own limit, readable', async () => {
    sizesByWidth({ 1600: 900_000 });
    await expect(compressImageUnder('file:///id-card.jpg', MAX_IMAGE_BYTES)).resolves.toEqual({
      uri: 'file:///shrunk-1600.jpg',
      size: 900_000,
    });
  });
});
