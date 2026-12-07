/**
 * src/lib/security.ts — the admin Security page.
 *
 * What would make these fail: an incident resolved with no note (the API
 * records when it was resolved only alongside a note); a severity, status or
 * round drawn in a tone that says the wrong thing; a closed incident offered
 * actions.
 */
import { describe, expect, it } from 'vitest';

import {
  incidentStatusView,
  incidentSteps,
  resolutionError,
  roundStatusView,
  SEVERITIES,
  severityView,
} from '@/lib/security';

describe('views', () => {
  it('tones severity by how bad it is', () => {
    expect(SEVERITIES).toEqual(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
    expect(SEVERITIES.map((s) => severityView(s).tone)).toEqual([
      'neutral',
      'info',
      'warning',
      'danger',
    ]);
  });

  it('names every IncidentStatus and RoundStatus', () => {
    expect(['OPEN', 'INVESTIGATING', 'RESOLVED', 'CLOSED'].map(incidentStatusView)).toEqual([
      { label: 'Open', tone: 'warning' },
      { label: 'Investigating', tone: 'progress' },
      { label: 'Resolved', tone: 'success' },
      { label: 'Closed', tone: 'neutral' },
    ]);
    expect(['IN_PROGRESS', 'COMPLETED', 'ABANDONED'].map(roundStatusView)).toEqual([
      { label: 'In progress', tone: 'progress' },
      { label: 'Completed', tone: 'success' },
      { label: 'Abandoned', tone: 'danger' },
    ]);
  });
});

describe('incidentSteps', () => {
  it('investigates what is open, and resolves anything not yet closed', () => {
    expect(incidentSteps('OPEN')).toEqual(['investigate', 'resolve']);
    expect(incidentSteps('INVESTIGATING')).toEqual(['resolve']);
    expect(incidentSteps('RESOLVED')).toEqual([]);
    expect(incidentSteps('CLOSED')).toEqual([]);
  });
});

describe('resolutionError', () => {
  it('needs a word on what was done', () => {
    expect(resolutionError('  ')).toBeDefined();
    expect(resolutionError('Gate lock replaced')).toBeUndefined();
  });
});
