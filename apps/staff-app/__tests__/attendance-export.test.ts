/**
 * Exporting a month's attendance as a .csv file: on Android into a folder
 * the staff member picks (Downloads first), on iPhone through the share sheet.
 *
 * What would make these fail: a file that is not text/csv or is named
 * without the month; a cancelled folder picker that still writes; the
 * contents not the CSV of the month asked for.
 */
jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  writeAsStringAsync: jest.fn(async () => undefined),
  StorageAccessFramework: {
    getUriForDirectoryInRoot: jest.fn((name: string) => `content://root/${name}`),
    requestDirectoryPermissionsAsync: jest.fn(),
    createFileAsync: jest.fn(async () => 'content://picked/attendance-2026-12.csv'),
  },
}));

import { Platform, Share } from 'react-native';

import { toAttendanceCsv } from '../src/lib/attendance-csv';
import { exportAttendanceCsv } from '../src/lib/attendance-export';

const mockFs = jest.requireMock('expo-file-system/legacy') as {
  writeAsStringAsync: jest.Mock;
  StorageAccessFramework: {
    requestDirectoryPermissionsAsync: jest.Mock;
    createFileAsync: jest.Mock;
  };
};

const records = [
  {
    date: '2026-12-14T00:00:00.000Z',
    checkIn: '2026-12-14T03:30:00.000Z',
    checkOut: '2026-12-14T12:00:00.000Z',
    status: 'PRESENT',
  },
];
const setOS = (os: 'ios' | 'android') =>
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });

beforeEach(() => jest.clearAllMocks());

describe('on Android', () => {
  beforeEach(() => setOS('android'));

  it('asks for a folder, starting at Download, and saves attendance-2026-12 as text/csv', async () => {
    mockFs.StorageAccessFramework.requestDirectoryPermissionsAsync.mockResolvedValue({
      granted: true,
      directoryUri: 'content://picked',
    });
    await expect(exportAttendanceCsv({ month: 12, year: 2026, records })).resolves.toEqual({
      saved: true,
      fileName: 'attendance-2026-12.csv',
    });
    expect(mockFs.StorageAccessFramework.requestDirectoryPermissionsAsync).toHaveBeenCalledWith(
      'content://root/Download',
    );
    expect(mockFs.StorageAccessFramework.createFileAsync).toHaveBeenCalledWith(
      'content://picked',
      'attendance-2026-12',
      'text/csv',
    );
    expect(mockFs.writeAsStringAsync).toHaveBeenCalledWith(
      'content://picked/attendance-2026-12.csv',
      toAttendanceCsv(records),
      { encoding: 'utf8' },
    );
  });

  it('writes nothing when no folder is chosen', async () => {
    mockFs.StorageAccessFramework.requestDirectoryPermissionsAsync.mockResolvedValue({
      granted: false,
    });
    await expect(exportAttendanceCsv({ month: 1, year: 2027, records })).resolves.toEqual({
      saved: false,
    });
    expect(mockFs.StorageAccessFramework.createFileAsync).not.toHaveBeenCalled();
    expect(mockFs.writeAsStringAsync).not.toHaveBeenCalled();
  });
});

describe('on iPhone', () => {
  beforeEach(() => setOS('ios'));

  it('writes the file and opens the share sheet with it', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    await exportAttendanceCsv({ month: 3, year: 2027, records });
    expect(mockFs.writeAsStringAsync).toHaveBeenCalledWith(
      'file:///cache/attendance-2027-03.csv',
      toAttendanceCsv(records),
      { encoding: 'utf8' },
    );
    expect(share).toHaveBeenCalledWith({
      url: 'file:///cache/attendance-2027-03.csv',
      title: 'attendance-2027-03.csv',
    });
  });
});
