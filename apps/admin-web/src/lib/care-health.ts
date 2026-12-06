/**
 * The Care portal's health rules: what a reading must look like, what a
 * record or a medicine needs before it can be saved. Presentational pieces
 * live beside the screens in app/care/health/_components.tsx.
 */

export type VitalType = 'bp' | 'sugar' | 'weight' | 'spo2';

export const VITAL_TYPES: VitalType[] = ['bp', 'sugar', 'weight', 'spo2'];

export function isVitalType(v: string | null | undefined): v is VitalType {
  return v === 'bp' || v === 'sugar' || v === 'weight' || v === 'spo2';
}

export interface VitalsSummary {
  bp?: { systolic: number; diastolic: number; recordedAt: string };
  sugar?: { value: number; recordedAt: string };
  weight?: { value: number; recordedAt: string };
  spo2?: { value: number; recordedAt: string };
}

const EXAMPLE: Record<VitalType, string> = {
  bp: '120/80',
  sugar: '95',
  weight: '70.5',
  spo2: '98',
};

/** Why a reading cannot be saved, or '' when it can. */
export function vitalError(type: VitalType, raw: string): string {
  const value = raw.trim();
  if (!value) return 'Enter a reading.';
  if (type === 'bp') {
    return /^\d{2,3}\s*\/\s*\d{2,3}$/.test(value)
      ? ''
      : `Write it as top/bottom, for example ${EXAMPLE.bp}.`;
  }
  if (!/^\d+(\.\d+)?$/.test(value)) return `Enter a number, for example ${EXAMPLE[type]}.`;
  if (type === 'spo2' && Number(value) > 100) return 'Oxygen can’t be above 100%.';
  return '';
}

/** Today's reading for the home card, or a dash when none was taken. */
export function vitalValue(type: VitalType, v: VitalsSummary): string {
  if (type === 'bp') return v.bp ? `${v.bp.systolic}/${v.bp.diastolic}` : '—';
  const reading = v[type];
  return reading ? String(reading.value) : '—';
}

/** The record types the API accepts (HealthRecordType), as residents name them. */
export const DOC_TYPES = [
  { label: 'Prescription', value: 'PRESCRIPTION' },
  { label: 'Lab report', value: 'LAB_REPORT' },
  { label: 'Scan or X-ray', value: 'SCAN' },
  { label: 'Vaccination', value: 'VACCINATION' },
  { label: 'Insurance', value: 'INSURANCE' },
] as const;

/** Why a record cannot be saved yet, or '' when it can. */
export function recordError(r: {
  type: string;
  name: string;
  fileKey: string | null;
  uploading: boolean;
}): string {
  if (!r.type) return 'Choose what kind of document this is.';
  if (!r.name.trim()) return 'Give the document a name.';
  if (r.uploading) return 'Wait for the file to finish uploading.';
  if (!r.fileKey) return 'Add the file.';
  return '';
}

export type Frequency = 'once' | 'twice' | 'thrice' | 'custom';

export const FREQUENCIES: { value: Frequency; label: string; slots: number }[] = [
  { value: 'once', label: 'Once a day', slots: 1 },
  { value: 'twice', label: 'Twice a day', slots: 2 },
  { value: 'thrice', label: 'Three times a day', slots: 3 },
  { value: 'custom', label: 'Custom', slots: 4 },
];

export const DOSE_SLOT_NAMES = ['Morning', 'Afternoon', 'Evening', 'Night'] as const;

/** Why a medicine cannot be saved, or '' when it can. */
export function medicationError(name: string, dosage: string): string {
  if (!name.trim()) return 'Enter the medicine’s name.';
  if (!dosage.trim()) return 'Enter the dose, for example 500 mg.';
  return '';
}

/** The dose times a frequency uses, without blanks. */
export function doseTimes(frequency: Frequency, times: string[]): string[] {
  const slots = FREQUENCIES.find((f) => f.value === frequency)?.slots ?? 1;
  return times.slice(0, slots).filter(Boolean);
}

/** "Once a day" for the API's "once"; anything else as it came. */
export function frequencyLabel(value: string): string {
  return FREQUENCIES.find((f) => f.value === value)?.label ?? value;
}

/** "21:05" → "9:05 pm"; anything it cannot read, as it came. */
export function clock12(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return hhmm;
  const h = Number(m[1]);
  const period = h >= 12 ? 'pm' : 'am';
  return `${h % 12 || 12}:${m[2]} ${period}`;
}
