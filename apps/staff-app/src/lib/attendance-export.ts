import * as FileSystem from 'expo-file-system/legacy';
import { Platform, Share } from 'react-native';

import { type AttendanceCsvRecord, toAttendanceCsv } from '@/src/lib/attendance-csv';

export interface ExportResult {
  /** False when the staff member closed the folder picker. */
  saved: boolean;
  fileName?: string;
}

/**
 * Saves a month's attendance as a .csv file. Android: into a folder the
 * staff member picks (the picker opens at Download), as a real text/csv
 * file. iPhone: written to the cache and handed to the share sheet (Save to
 * Files, WhatsApp, mail). No new native module — both routes are already in
 * expo-file-system and React Native.
 */
export async function exportAttendanceCsv({
  month,
  year,
  records,
}: {
  month: number;
  year: number;
  records: readonly AttendanceCsvRecord[];
}): Promise<ExportResult> {
  const base = `attendance-${year}-${String(month).padStart(2, '0')}`;
  const fileName = `${base}.csv`;
  const csv = toAttendanceCsv(records);

  if (Platform.OS === 'android') {
    const saf = FileSystem.StorageAccessFramework;
    const permission = await saf.requestDirectoryPermissionsAsync(
      saf.getUriForDirectoryInRoot('Download'),
    );
    if (!permission.granted) return { saved: false };
    const uri = await saf.createFileAsync(permission.directoryUri, base, 'text/csv');
    await FileSystem.writeAsStringAsync(uri, csv, { encoding: 'utf8' });
    return { saved: true, fileName };
  }

  const uri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, csv, { encoding: 'utf8' });
  await Share.share({ url: uri, title: fileName });
  return { saved: true, fileName };
}
