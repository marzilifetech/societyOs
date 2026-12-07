/**
 * The Flats & Blocks page: the add/edit form, and how a flat is written.
 *
 * POST and PATCH /admin/flats take an inline body, which the global
 * ValidationPipe does not check, so this form is the only check there is.
 */
import { importOutcome, importSummary, type ImportPreview, type ImportResult } from '@/lib/csv';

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

/** What POST /admin/flats/import/preview found; `skipped` rows already exist. */
export type FlatImportPreview = ImportPreview;
export type FlatImportResult = ImportResult;

export const flatImportSummary = (p: FlatImportPreview): string => importSummary(p, 'flat');

export const flatImportOutcome = (r: FlatImportResult): string => importOutcome(r, 'flat');
