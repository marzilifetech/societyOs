/**
 * src/lib/societies.ts — the platform Societies list.
 *
 * What would make these fail: a ?status= in the URL trusted as it came, so a
 * typo asked the API for a status that does not exist; archived societies
 * asked for without includeArchived, so the Archived tab was always empty;
 * an action offered that the society's state does not allow (resuming an
 * active society, archiving a suspended one).
 */
import { describe, expect, it } from 'vitest';

import {
  societiesPath,
  societyActions,
  societyFilterFrom,
  societyStatusView,
} from '@/lib/societies';

describe('societyStatusView', () => {
  it('names each status in words, with a tone', () => {
    expect(societyStatusView('ACTIVE')).toEqual({ label: 'Active', tone: 'success' });
    expect(societyStatusView('SUSPENDED')).toEqual({ label: 'Suspended', tone: 'warning' });
    expect(societyStatusView('ARCHIVED')).toEqual({ label: 'Archived', tone: 'neutral' });
  });
});

describe('societyFilterFrom', () => {
  it('takes a known status from the URL, and All for anything else', () => {
    expect(societyFilterFrom('SUSPENDED')).toBe('SUSPENDED');
    expect(societyFilterFrom('suspended')).toBe('ALL');
    expect(societyFilterFrom(null)).toBe('ALL');
  });
});

describe('societiesPath', () => {
  it('asks for one status, and for archived ones explicitly', () => {
    expect(societiesPath('ALL', '')).toBe('/admin/societies');
    expect(societiesPath('ACTIVE', ' Primus ')).toBe(
      '/admin/societies?search=Primus&status=ACTIVE',
    );
    expect(societiesPath('ARCHIVED', '')).toBe(
      '/admin/societies?status=ARCHIVED&includeArchived=true',
    );
  });
});

describe('societyActions', () => {
  it('offers only what the society’s state allows', () => {
    expect(societyActions('ACTIVE')).toEqual(['suspend', 'archive']);
    expect(societyActions('SUSPENDED')).toEqual(['resume']);
    expect(societyActions('ARCHIVED')).toEqual(['restore']);
    expect(societyActions('SOMETHING')).toEqual([]);
  });
});
