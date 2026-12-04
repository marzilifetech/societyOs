/**
 * Codemod `palette-classes` (plan §4.6): raw Tailwind palette classes → the
 * design system's role classes (NativeWind resolves them to the v2 palette).
 *
 * The table maps only where the class says what it is: `text-gray-900` is
 * body ink, `border-gray-200` a hairline, `bg-red-50` a danger surface. The
 * one judgement is `bg-white`: on a page — the SafeAreaView, or a `flex-1`
 * container with no rounded corners — it becomes the ivory canvas
 * (`bg-background`); anywhere else it is a card and stays white (`bg-card`).
 *
 * Kept: variant prefixes (`active:`), opacity suffixes (`/80`). Untouched:
 * `dark:` classes (staff keeps explicit dark pairs), brand ramps
 * (`bg-primary-500` already is the token ramp), `text-white`, other hues.
 *
 * Usage: npx jscodeshift -t scripts/codemods/palette-classes.cjs \
 *          --extensions=tsx,ts --parser=tsx [--dry --print] <dirs>
 * Tests: node --test scripts/codemods/palette-classes.test.mjs
 */

const MAP = {
  // Ink
  'text-black': 'text-foreground',
  'text-gray-900': 'text-foreground',
  'text-gray-800': 'text-foreground',
  'text-gray-700': 'text-foreground',
  // Secondary text — gray-400 was 2.5:1 on white, below WCAG AA.
  'text-gray-600': 'text-muted-foreground',
  'text-gray-500': 'text-muted-foreground',
  'text-gray-400': 'text-muted-foreground',
  'placeholder-gray-400': 'placeholder-muted-foreground',
  'placeholder-gray-500': 'placeholder-muted-foreground',
  // Hairlines and surfaces
  'border-gray-300': 'border-border',
  'border-gray-200': 'border-border',
  'border-gray-100': 'border-card-border',
  'divide-gray-200': 'divide-border',
  'divide-gray-100': 'divide-card-border',
  'bg-gray-50': 'bg-background',
  'bg-gray-100': 'bg-muted',
  'bg-gray-200': 'bg-border',
  // Status tones
  'bg-red-50': 'bg-tone-danger',
  'bg-red-100': 'bg-tone-danger',
  'text-red-500': 'text-tone-danger-ink',
  'text-red-600': 'text-tone-danger-ink',
  'text-red-700': 'text-tone-danger-ink',
  'border-red-100': 'border-tone-danger-border',
  'border-red-200': 'border-tone-danger-border',
  'bg-red-600': 'bg-destructive',
  'border-red-500': 'border-destructive',
  'border-red-700': 'border-destructive',
  'bg-green-50': 'bg-tone-success',
  'bg-green-100': 'bg-tone-success',
  'text-green-600': 'text-tone-success-ink',
  'text-green-700': 'text-tone-success-ink',
  'border-green-200': 'border-tone-success-border',
  'bg-green-600': 'bg-success',
  'border-green-700': 'border-success',
  'bg-amber-50': 'bg-tone-progress',
  'bg-amber-100': 'bg-tone-progress',
  'text-amber-500': 'text-tone-progress-ink',
  'text-amber-700': 'text-tone-progress-ink',
  'text-amber-800': 'text-tone-progress-ink',
  'text-amber-900': 'text-tone-progress-ink',
  'border-amber-200': 'border-tone-progress-border',
  'bg-amber-500': 'bg-warning',
  'border-amber-700': 'border-warning',
  'bg-orange-50': 'bg-tone-warning',
  'bg-orange-100': 'bg-tone-warning',
  'text-orange-700': 'text-tone-warning-ink',
  'border-orange-200': 'border-tone-warning-border',
  'bg-blue-50': 'bg-tone-info',
  'bg-blue-100': 'bg-tone-info',
  'text-blue-600': 'text-tone-info-ink',
  'text-blue-700': 'text-tone-info-ink',
  'border-blue-200': 'border-tone-info-border',
};

function mapToken(token, page) {
  const at = token.lastIndexOf(':');
  const prefix = token.slice(0, at + 1);
  if (prefix.split(':').includes('dark')) return token;
  const rest = token.slice(at + 1);
  const slash = rest.indexOf('/');
  const base = slash < 0 ? rest : rest.slice(0, slash);
  const suffix = slash < 0 ? '' : rest.slice(slash);
  let mapped = MAP[base];
  if (base === 'bg-white') mapped = page ? 'bg-background' : 'bg-card';
  return mapped ? prefix + mapped + suffix : token;
}

/** A page: the screen's SafeAreaView, or a flex-1 container without corners. */
function isPage(tokens, onSafeArea) {
  if (onSafeArea) return true;
  return tokens.includes('flex-1') && !tokens.some((t) => t.startsWith('rounded'));
}

function rewrite(text, page) {
  return text.replace(/[^\s`'"${}]+/g, (token) => mapToken(token, page));
}

module.exports = function paletteClasses(file, api) {
  const j = api.jscodeshift;
  const root = j(file.source);
  // Edits go into the source text at each node's offsets, so quotes and
  // formatting stay exactly as written — only class names change.
  const edits = [];

  const onSafeArea = (path) => {
    const attr = j(path).closest(j.JSXAttribute).paths()[0];
    if (!attr || attr.node.name.name !== 'className') return false;
    const el = attr.parent.node;
    return el.type === 'JSXOpeningElement' && el.name.name === 'SafeAreaView';
  };

  root.find(j.StringLiteral).forEach((path) => {
    const { value, start, end } = path.node;
    if (!/\b(text|bg|border|divide|placeholder)-[a-z]/.test(value)) return;
    const after = rewrite(value, isPage(value.split(/\s+/), onSafeArea(path)));
    if (after === value) return;
    const quote = file.source[start];
    edits.push([start, end, quote + after + quote]);
  });

  root.find(j.TemplateLiteral).forEach((path) => {
    const statics = path.node.quasis.map((q) => q.value.raw).join(' ');
    if (!/\b(text|bg|border|divide|placeholder)-[a-z]/.test(statics)) return;
    const page = isPage(statics.split(/\s+/), onSafeArea(path));
    for (const q of path.node.quasis) {
      const after = rewrite(q.value.raw, page);
      if (after !== q.value.raw) edits.push([q.start, q.end, after]);
    }
  });

  if (edits.length === 0) return undefined;
  let out = file.source;
  for (const [from, to, text] of edits.sort((a, b) => b[0] - a[0])) {
    out = out.slice(0, from) + text + out.slice(to);
  }
  return out;
};

module.exports.parser = 'tsx';
