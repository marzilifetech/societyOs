/** The admin Infrastructure page: lifts, power, water, and their incidents. */
import type { StatusTone } from '@marzi/ui-core';

import { importOutcome, importSummary, type ImportPreview, type ImportResult } from '@/lib/csv';
import { humanizeEnum } from '@/lib/display';

type View = { label: string; tone: StatusTone };

/** InfrastructureType: the value sent to the API, the label shown. */
export const INFRA_TYPES: { value: string; label: string }[] = [
  { value: 'LIFT', label: 'Lift' },
  { value: 'POWER', label: 'Power' },
  { value: 'WATER', label: 'Water' },
  { value: 'GENERATOR', label: 'Generator' },
  { value: 'WIFI', label: 'Wi-Fi' },
];

export function infraTypeLabel(type: string): string {
  return INFRA_TYPES.find((t) => t.value === type)?.label ?? (humanizeEnum(type) || '—');
}

/** InfrastructureStatus. */
const ITEM_STATUS: Record<string, View> = {
  OPERATIONAL: { label: 'Working', tone: 'success' },
  MAINTENANCE: { label: 'Under maintenance', tone: 'progress' },
  FAULT: { label: 'Not working', tone: 'danger' },
};

export function itemStatusView(status: string): View {
  return ITEM_STATUS[status] ?? { label: humanizeEnum(status) || '—', tone: 'neutral' };
}

export const ITEM_STATUSES = Object.entries(ITEM_STATUS).map(([value, v]) => ({
  value,
  label: v.label,
}));

/** IncidentSeverity, mildest first. */
const SEVERITY: Record<string, View> = {
  LOW: { label: 'Low', tone: 'neutral' },
  MEDIUM: { label: 'Medium', tone: 'warning' },
  HIGH: { label: 'High', tone: 'danger' },
  CRITICAL: { label: 'Critical', tone: 'danger' },
};

export function severityView(severity: string | null | undefined): View {
  return SEVERITY[severity ?? ''] ?? { label: humanizeEnum(severity) || '—', tone: 'neutral' };
}

export const SEVERITIES = [
  { value: 'LOW', label: 'Low — it can wait' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High — out of service' },
  { value: 'CRITICAL', label: 'Critical — unsafe' },
];

const RANK = Object.keys(SEVERITY);

type IncidentLike = {
  id: string;
  severity?: string | null;
  createdAt?: string | null;
  resolvedAt?: string | null;
};

/** Every open incident, with the item it is on; most severe first, then newest. */
export function openIncidents<I extends IncidentLike>(
  items: { id: string; name: string; incidents?: I[] }[],
): (I & { itemId: string; itemName: string })[] {
  return items
    .flatMap((item) =>
      (item.incidents ?? [])
        .filter((i) => !i.resolvedAt)
        .map((i) => ({ ...i, itemId: item.id, itemName: item.name })),
    )
    .sort(
      (a, b) =>
        RANK.indexOf(b.severity ?? '') - RANK.indexOf(a.severity ?? '') ||
        String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')),
    );
}

export type IncidentForm = { title: string; details: string; severity: string };

export const EMPTY_INCIDENT: IncidentForm = { title: '', details: '', severity: 'MEDIUM' };

export function incidentErrors(form: IncidentForm): Partial<Record<keyof IncidentForm, string>> {
  return form.title.trim() ? {} : { title: 'Say what is wrong.' };
}

/** The API needs a description; the headline stands in when no details are given. */
export function incidentPayload(itemId: string, form: IncidentForm) {
  const title = form.title.trim();
  return {
    itemId,
    title,
    description: form.details.trim() || title,
    severity: form.severity,
  };
}

export type ItemForm = { name: string; type: string; status: string };

export const EMPTY_ITEM: ItemForm = { name: '', type: 'LIFT', status: 'OPERATIONAL' };

export function itemErrors(form: ItemForm): Partial<Record<keyof ItemForm, string>> {
  return form.name.trim() ? {} : { name: 'Give the item a name.' };
}

export const infraImportSummary = (p: ImportPreview): string => importSummary(p, 'item');

export const infraImportOutcome = (r: ImportResult): string => importOutcome(r, 'item');
