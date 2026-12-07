/**
 * The Flats & Blocks page: the add/edit form, and how a flat is written.
 *
 * POST and PATCH /admin/flats take an inline body, which the global
 * ValidationPipe does not check, so this form is the only check there is.
 */
import { plural } from '@/lib/display';

export type FlatForm = { block: string; floor: string; number: string; areaSqft: string };

export const EMPTY_FLAT: FlatForm = { block: '', floor: '', number: '', areaSqft: '' };

const WHOLE = /^-?\d+$/;
const AREA = /^\d+(\.\d+)?$/;

export function flatErrors(form: FlatForm): Partial<Record<keyof FlatForm, string>> {
  const floor = form.floor.trim();
  const area = form.areaSqft.trim();
  return {
    ...(form.block.trim() ? {} : { block: 'Enter the block, such as A or Tower 2.' }),
    ...(floor && !WHOLE.test(floor)
      ? { floor: 'Enter the floor as a whole number: 0 for the ground floor.' }
      : {}),
    ...(form.number.trim() ? {} : { number: 'Enter the flat number, such as 304.' }),
    ...(area && (!AREA.test(area) || Number(area) <= 0)
      ? { areaSqft: 'Enter the area in square feet, or leave it blank.' }
      : {}),
  };
}

/**
 * The body for POST (new) or PATCH (editing). A blank floor is the ground
 * floor. A blank area is left out of a new flat, and cleared on an edited
 * one — left out, the old area would stay.
 */
export function flatPayload(
  form: FlatForm,
  { editing = false }: { editing?: boolean } = {},
): { block: string; floor: number; number: string; areaSqft?: number | null } {
  const area = form.areaSqft.trim();
  const body = {
    block: form.block.trim(),
    floor: Number(form.floor.trim() || '0'),
    number: form.number.trim(),
  };
  if (area) return { ...body, areaSqft: Number(area) };
  return editing ? { ...body, areaSqft: null } : body;
}

export function flatFormFrom(flat: {
  block: string;
  floor: number;
  number: string;
  areaSqft: number | null;
}): FlatForm {
  return {
    block: flat.block,
    floor: String(flat.floor),
    number: flat.number,
    areaSqft: flat.areaSqft == null ? '' : String(flat.areaSqft),
  };
}

export function floorLabel(floor: number): string {
  if (floor === 0) return 'Ground';
  if (floor < 0) return `Basement ${-floor}`;
  return String(floor);
}

export function areaLabel(areaSqft: number | null): string {
  return areaSqft == null ? '—' : `${areaSqft.toLocaleString('en-IN')} sq ft`;
}

export function totalFlats<B extends { flatCount: number }>(blocks: B[]): number {
  return blocks.reduce((sum, b) => sum + b.flatCount, 0);
}

type RowError = { row: number; reason: string };

/** What POST /admin/flats/import/preview found; `skipped` rows already exist. */
export type FlatImportPreview = { valid: unknown[]; errors: RowError[]; skipped: number };
export type FlatImportResult = { created: number; skipped: number; errors: RowError[] };

export function flatImportSummary(p: FlatImportPreview): string {
  const ready = p.valid?.length ?? 0;
  const problems = p.errors?.length ?? 0;
  const skipped = p.skipped ?? 0;
  if (!ready && !problems && !skipped) return 'No flats to add in this file.';
  const parts = [`${plural(ready, 'flat')} ready to add.`];
  if (problems)
    parts.push(`${plural(problems, 'row')} ${problems === 1 ? 'has' : 'have'} a problem.`);
  if (skipped) parts.push(`${skipped} already exist and will be left as they are.`);
  return parts.join(' ');
}

export function flatImportOutcome(r: FlatImportResult): string {
  const parts = [`Added ${plural(r.created, 'flat')}.`];
  if (r.skipped) parts.push(`${r.skipped} already existed.`);
  const failed = r.errors?.length ?? 0;
  if (failed) parts.push(`${plural(failed, 'row')} could not be added.`);
  return parts.join(' ');
}
