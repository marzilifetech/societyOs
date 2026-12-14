/**
 * The walk-ins a guard logs beyond a guest or a delivery (BRD §3.1.1).
 *
 * The schema's VisitorType is GUEST | DELIVERY, so these are GUEST rows whose
 * stored purpose leads with the kind ("Cab · Uber"). The gate log, the admin
 * visitor list and the resident's history all show purpose already, so the
 * kind reaches every reader without a schema change.
 */
export const GATE_ENTRY_KINDS = ['CAB', 'SERVICE', 'DAILY_HELP'] as const;
export type GateEntryKind = (typeof GATE_ENTRY_KINDS)[number];

const LABEL: Record<GateEntryKind, string> = {
  CAB: 'Cab',
  SERVICE: 'Service',
  DAILY_HELP: 'Daily help',
};

/** "Cab · Uber", or "Cab" when the guard typed no company. */
export function entryKindPurpose(kind: GateEntryKind, detail?: string | null): string {
  const d = detail?.trim();
  return d ? `${LABEL[kind]} · ${d}` : LABEL[kind];
}

/** The resident's push title: "Cab (Uber) at the gate". */
export function entryKindTitle(kind: GateEntryKind, detail?: string | null): string {
  const d = detail?.trim();
  return d ? `${LABEL[kind]} (${d}) at the gate` : `${LABEL[kind]} at the gate`;
}
