/**
 * Every string the staff app can show in English must exist in each language
 * the app offers (BRD 4.8: "regional language support, Hindi + local
 * languages"). A missing key makes i18next fall back to English mid-screen, so
 * a guard reading Kannada suddenly meets an English button.
 */
import { readFileSync } from 'fs';
import { resolve } from 'path';

const LOCALES_DIR = resolve(__dirname, '../src/locales');
const OTHER_LANGUAGES = ['hi', 'kn', 'ta', 'te', 'mr'] as const;

type Tree = { [key: string]: string | Tree };

function load(code: string): Record<string, string> {
  const tree = JSON.parse(readFileSync(resolve(LOCALES_DIR, `${code}.json`), 'utf8')) as Tree;
  const out: Record<string, string> = {};
  const walk = (node: Tree, prefix: string) => {
    for (const [k, v] of Object.entries(node)) {
      const key = prefix ? `${prefix}.${k}` : k;
      if (typeof v === 'string') out[key] = v;
      else walk(v, key);
    }
  };
  walk(tree, '');
  return out;
}

const placeholders = (s: string) => [...s.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]).sort();

const en = load('en');

describe.each(OTHER_LANGUAGES)('%s', (code) => {
  const other = load(code);

  it('has every key the English file has', () => {
    expect(Object.keys(en).filter((k) => !(k in other))).toEqual([]);
  });

  it('has no key the English file does not have', () => {
    expect(Object.keys(other).filter((k) => !(k in en))).toEqual([]);
  });

  it('leaves no string empty', () => {
    expect(Object.keys(other).filter((k) => !other[k].trim())).toEqual([]);
  });

  it('keeps the same {{placeholders}} as English', () => {
    const mismatched = Object.keys(en)
      .filter((k) => k in other)
      .filter((k) => placeholders(en[k]).join() !== placeholders(other[k]).join());
    expect(mismatched).toEqual([]);
  });
});
