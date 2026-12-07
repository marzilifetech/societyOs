/**
 * src/lib/infrastructure.ts — the admin Infrastructure page.
 *
 * What would make these fail: raw enum codes shown to the office
 * ("OPERATIONAL", "FAULT"); an incident list that loses which lift or pump an
 * incident is on, or puts a critical one below a low one; a report sent with
 * an empty description, which the API stores as a blank incident; an item
 * saved without a name.
 */
import { describe, expect, it } from 'vitest';

import {
  EMPTY_INCIDENT,
  EMPTY_ITEM,
  incidentErrors,
  incidentPayload,
  infraImportOutcome,
  infraImportSummary,
  infraTypeLabel,
  itemErrors,
  itemStatusView,
  openIncidents,
  severityView,
} from '@/lib/infrastructure';

describe('itemStatusView', () => {
  it('says whether each item is working, in words', () => {
    expect(itemStatusView('OPERATIONAL')).toEqual({ label: 'Working', tone: 'success' });
    expect(itemStatusView('MAINTENANCE')).toEqual({
      label: 'Under maintenance',
      tone: 'progress',
    });
    expect(itemStatusView('FAULT')).toEqual({ label: 'Not working', tone: 'danger' });
  });
});

describe('severityView and infraTypeLabel', () => {
  it('names severities and types in words', () => {
    expect(severityView('CRITICAL')).toEqual({ label: 'Critical', tone: 'danger' });
    expect(severityView('LOW')).toEqual({ label: 'Low', tone: 'neutral' });
    expect(infraTypeLabel('WIFI')).toBe('Wi-Fi');
    expect(infraTypeLabel('GENERATOR')).toBe('Generator');
  });
});

describe('openIncidents', () => {
  it('lists every open incident with its item, most severe first, then newest', () => {
    const items = [
      {
        id: 'i1',
        name: 'Main lift',
        incidents: [
          { id: 'a', severity: 'LOW', createdAt: '2026-12-06T10:00:00Z' },
          { id: 'b', severity: 'CRITICAL', createdAt: '2026-12-01T10:00:00Z' },
        ],
      },
      {
        id: 'i2',
        name: 'Borewell pump',
        incidents: [
          { id: 'c', severity: 'LOW', createdAt: '2026-12-07T10:00:00Z' },
          { id: 'd', severity: 'MEDIUM', createdAt: '2026-12-02T10:00:00Z', resolvedAt: 'x' },
        ],
      },
      { id: 'i3', name: 'Generator' },
    ];
    expect(openIncidents(items).map((i) => [i.id, i.itemName])).toEqual([
      ['b', 'Main lift'],
      ['c', 'Borewell pump'],
      ['a', 'Main lift'],
    ]);
  });
});

describe('incidentErrors and incidentPayload', () => {
  it('asks for what is wrong', () => {
    expect(incidentErrors(EMPTY_INCIDENT)).toEqual({ title: 'Say what is wrong.' });
    expect(incidentErrors({ ...EMPTY_INCIDENT, title: 'Lift stuck' })).toEqual({});
  });

  it('uses the headline as the description when no details are given', () => {
    expect(
      incidentPayload('i1', { title: ' Lift stuck ', details: ' ', severity: 'HIGH' }),
    ).toEqual({ itemId: 'i1', title: 'Lift stuck', description: 'Lift stuck', severity: 'HIGH' });
    expect(
      incidentPayload('i1', { title: 'Lift stuck', details: 'Between 3 and 4', severity: 'LOW' }),
    ).toEqual({
      itemId: 'i1',
      title: 'Lift stuck',
      description: 'Between 3 and 4',
      severity: 'LOW',
    });
  });
});

describe('itemErrors', () => {
  it('asks for a name', () => {
    expect(itemErrors(EMPTY_ITEM)).toEqual({ name: 'Give the item a name.' });
    expect(itemErrors({ ...EMPTY_ITEM, name: 'Main lift' })).toEqual({});
  });
});

describe('infraImportSummary and infraImportOutcome', () => {
  it('says what a file will add, and what it did', () => {
    expect(
      infraImportSummary({ valid: [{}, {}], errors: [{ row: 3, reason: 'x' }], skipped: 1 }),
    ).toBe(
      '2 items ready to add. 1 row has a problem. 1 already exist and will be left as they are.',
    );
    expect(infraImportSummary({ valid: [], errors: [], skipped: 0 })).toBe(
      'No items to add in this file.',
    );
    expect(infraImportOutcome({ created: 2, skipped: 0, errors: [] })).toBe('Added 2 items.');
  });
});
