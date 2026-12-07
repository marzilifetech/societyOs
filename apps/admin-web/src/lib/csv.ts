/**
 * CSV built in the browser, for exports the server does not make.
 *
 * Every cell is quoted when it must be (comma, quote, line break) — joining
 * with a bare comma let one "Rao, Asha" shift every column after it. A text
 * cell that starts like a formula (= + - @, tab, carriage return) gets a
 * leading apostrophe, so a spreadsheet shows it rather than running it.
 * Numbers are written as they are: -3 is an amount, not a formula.
 */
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
