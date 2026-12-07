/** The admin Security page: incidents and patrol rounds. */
import type { StatusTone } from '@marzi/ui-core';

import { humanizeEnum } from '@/lib/display';

export const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;

const SEVERITY_TONE: Record<string, StatusTone> = {
  LOW: 'neutral',
  MEDIUM: 'info',
  HIGH: 'warning',
  CRITICAL: 'danger',
};

export function severityView(severity: string): { label: string; tone: StatusTone } {
  return { label: humanizeEnum(severity) || '—', tone: SEVERITY_TONE[severity] ?? 'neutral' };
}

const INCIDENT_TONE: Record<string, StatusTone> = {
  OPEN: 'warning',
  INVESTIGATING: 'progress',
  RESOLVED: 'success',
  CLOSED: 'neutral',
};

export function incidentStatusView(status: string): { label: string; tone: StatusTone } {
  return { label: humanizeEnum(status) || '—', tone: INCIDENT_TONE[status] ?? 'neutral' };
}

const ROUND_TONE: Record<string, StatusTone> = {
  IN_PROGRESS: 'progress',
  COMPLETED: 'success',
  ABANDONED: 'danger',
};

export function roundStatusView(status: string): { label: string; tone: StatusTone } {
  return { label: humanizeEnum(status) || '—', tone: ROUND_TONE[status] ?? 'neutral' };
}

export function incidentSteps(status: string): ('investigate' | 'resolve')[] {
  if (status === 'OPEN') return ['investigate', 'resolve'];
  if (status === 'INVESTIGATING') return ['resolve'];
  return [];
}

/**
 * The API stamps resolvedAt only when a resolution comes with the status, so
 * an incident resolved without one had no time it was resolved.
 */
export function resolutionError(note: string): string | undefined {
  return note.trim() ? undefined : 'Say what was done, like “Gate lock replaced”.';
}
