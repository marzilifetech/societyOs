/**
 * src/lib/care-health.ts — the Care portal's health rules.
 *
 * What would make these fail: a blood pressure saved as "120" with no lower
 * number, or "120-80" accepted and stored unreadable; an oxygen level over
 * 100% saved; a reading with letters in it sent to the API; the home card
 * showing "undefined/undefined" for a missing reading; a record saved before
 * its file has finished uploading; a medicine saved with a dose time the
 * chosen frequency does not use.
 */
import { describe, expect, it } from 'vitest';

import {
  clock12,
  doseTimes,
  frequencyLabel,
  medicationError,
  recordError,
  vitalError,
  vitalValue,
} from '@/lib/care-health';

describe('vitalError', () => {
  it('asks for a reading first', () => {
    expect(vitalError('sugar', '  ')).toBe('Enter a reading.');
  });

  it('wants blood pressure as top/bottom', () => {
    expect(vitalError('bp', '120/80')).toBe('');
    expect(vitalError('bp', ' 135 / 85 ')).toBe('');
    expect(vitalError('bp', '120')).toBe('Write it as top/bottom, for example 120/80.');
    expect(vitalError('bp', '120-80')).toBe('Write it as top/bottom, for example 120/80.');
  });

  it('wants a number for the others', () => {
    expect(vitalError('weight', '70.5')).toBe('');
    expect(vitalError('sugar', '95')).toBe('');
    expect(vitalError('sugar', '9o')).toBe('Enter a number, for example 95.');
    expect(vitalError('weight', '-3')).toBe('Enter a number, for example 70.5.');
  });

  it('caps oxygen at 100%', () => {
    expect(vitalError('spo2', '98')).toBe('');
    expect(vitalError('spo2', '101')).toBe('Oxygen can’t be above 100%.');
  });
});

describe('vitalValue', () => {
  const summary = {
    bp: { systolic: 128, diastolic: 82, recordedAt: '2026-12-07T03:00:00Z' },
    weight: { value: 64.2, recordedAt: '2026-12-07T03:00:00Z' },
  };

  it('writes each reading the way it is read', () => {
    expect(vitalValue('bp', summary)).toBe('128/82');
    expect(vitalValue('weight', summary)).toBe('64.2');
  });

  it('shows a dash for one not taken', () => {
    expect(vitalValue('sugar', summary)).toBe('—');
    expect(vitalValue('spo2', {})).toBe('—');
  });
});

describe('recordError', () => {
  const ready = { type: 'LAB_REPORT', name: 'CBC', fileKey: 'k1', uploading: false };

  it('lets a complete record through', () => {
    expect(recordError(ready)).toBe('');
  });

  it('names the first thing missing', () => {
    expect(recordError({ ...ready, type: '' })).toBe('Choose what kind of document this is.');
    expect(recordError({ ...ready, name: '  ' })).toBe('Give the document a name.');
    expect(recordError({ ...ready, fileKey: null })).toBe('Add the file.');
  });

  it('waits for the upload to finish', () => {
    expect(recordError({ ...ready, fileKey: null, uploading: true })).toBe(
      'Wait for the file to finish uploading.',
    );
  });
});

describe('medicationError and doseTimes', () => {
  it('needs a name and a dose', () => {
    expect(medicationError('', '500 mg')).toBe('Enter the medicine’s name.');
    expect(medicationError('Metformin', ' ')).toBe('Enter the dose, for example 500 mg.');
    expect(medicationError('Metformin', '500 mg')).toBe('');
  });

  it('sends only the times the frequency uses, and none left blank', () => {
    const times = ['08:00', '14:00', '', '22:00'];
    expect(doseTimes('once', times)).toEqual(['08:00']);
    expect(doseTimes('twice', times)).toEqual(['08:00', '14:00']);
    expect(doseTimes('thrice', times)).toEqual(['08:00', '14:00']);
    expect(doseTimes('custom', times)).toEqual(['08:00', '14:00', '22:00']);
  });
});

describe('frequencyLabel and clock12', () => {
  it('names a frequency the way the form did, and passes an unknown one through', () => {
    expect(frequencyLabel('once')).toBe('Once a day');
    expect(frequencyLabel('thrice')).toBe('Three times a day');
    expect(frequencyLabel('weekly')).toBe('weekly');
  });

  it('reads a 24-hour dose time on a 12-hour clock', () => {
    expect(clock12('08:00')).toBe('8:00 am');
    expect(clock12('12:30')).toBe('12:30 pm');
    expect(clock12('00:15')).toBe('12:15 am');
    expect(clock12('21:05')).toBe('9:05 pm');
    expect(clock12('soon')).toBe('soon');
  });
});
