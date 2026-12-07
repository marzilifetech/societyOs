/**
 * CSV built in the browser, for exports the server does not make.
 *
 * Every cell is quoted when it must be (comma, quote, line break) — joining
 * with a bare comma let one "Rao, Asha" shift every column after it. A text
 * cell that starts like a formula (= + - @, tab, carriage return) gets a
 * leading apostrophe, so a spreadsheet shows it rather than running it.
 * Numbers are written as they are: -3 is an amount, not a formula.
 */
import { plural } from '@/lib/display';

export type CsvCell = string | number | null | undefined;

const FORMULA_START = /^[=+\-@\t\r]/;

function cell(value: CsvCell): string {
  if (value == null) return '';
  if (typeof value === 'number') return String(value);
  const text = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: CsvCell[][]): string {
  return rows.map((row) => row.map(cell).join(',')).join('\r\n');
}

/** Save a CSV string as a file. */
export function saveCsv(csv: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

type RowError = { row: number; reason: string };

/** What an import preview found; `skipped` rows already exist. */
export type ImportPreview = { valid: unknown[]; errors: RowError[]; skipped: number };
export type ImportResult = { created: number; skipped: number; errors: RowError[] };

/** "2 flats ready to add. 1 row has a problem. …" */
export function importSummary(p: ImportPreview, noun: string): string {
  const ready = p.valid?.length ?? 0;
  const problems = p.errors?.length ?? 0;
  const skipped = p.skipped ?? 0;
  if (!ready && !problems && !skipped) return `No ${noun}s to add in this file.`;
  const parts = [`${plural(ready, noun)} ready to add.`];
  if (problems)
    parts.push(`${plural(problems, 'row')} ${problems === 1 ? 'has' : 'have'} a problem.`);
  if (skipped) parts.push(`${skipped} already exist and will be left as they are.`);
  return parts.join(' ');
}

/** "Added 2 flats. 1 already existed." */
export function importOutcome(r: ImportResult, noun: string): string {
  const parts = [`Added ${plural(r.created, noun)}.`];
  if (r.skipped) parts.push(`${r.skipped} already existed.`);
  const failed = r.errors?.length ?? 0;
  if (failed) parts.push(`${plural(failed, 'row')} could not be added.`);
  return parts.join(' ');
}
