/**
 * Counts in the console agree with their noun. Pages wrote a number followed
 * by a fixed plural — "1 meetings", "Errors (1 rows)" — instead of plural().
 *
 * What would make this fail: a page writing `{count} things` again.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

const APP = join(__dirname, '..', '..', 'app');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return path.endsWith('.tsx') ? [path] : [];
  });
}

// A count — `x.length`, `x ?? 0`, `x.count`, `${x}`… — then a plural word.
const COUNT_THEN_PLURAL =
  /(?:\.length|\?\? 0|[A-Za-z]Count|\.count|\.created|\.skipped|\.errors|total)\s*\}\s*(?:[a-z]+ )?(meetings|appointments|posts|submissions|members|residents|rows|errors|items|flats|orders|requests|complaints|votes|bills|users|tasks|permissions|reviews|responses|amenities|vendors)\b/;

describe('counts and their nouns', () => {
  it('no page writes a count followed by a fixed plural', () => {
    const offenders: string[] = [];
    for (const file of files(APP)) {
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (COUNT_THEN_PLURAL.test(line)) {
            offenders.push(`${relative(APP, file)}:${i + 1}  ${line.trim()}`);
          }
        });
    }
    expect(offenders).toEqual([]);
  });
});
