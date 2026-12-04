/**
 * Codemod `hex-to-token` (plan §4.6): hard-coded colours → design-system roles.
 *
 * A colour is mapped only where its PROPERTY says what it is — `color` is
 * text or an icon, `backgroundColor`/`bg` a surface, `borderColor` a line —
 * through the reviewed table below. The walk to the property passes through
 * ternaries, `&&`, `as`, and `true:`/`false:` maps (a Switch's trackColor).
 * The one judgement: white on a page — a SafeAreaView's style, or a `flex: 1`
 * style with no border radius — is the ivory canvas; anywhere else white is a
 * card and stays white.
 *
 * Never touched: shadows, decorative tints (`tint`, `iconColor`, `iconBg`…),
 * gradients and other arrays, white TEXT (its role depends on the fill under
 * it), and colours not in the table — those are reported, never guessed.
 *
 * Edits are made in the source text at each literal's offsets, so quotes and
 * formatting stay as written. The import of `palette`/`tones` from
 * @marzi/tokens/native is added or joined (aliased `dsPalette`/`dsTones` if
 * the file already has its own binding of that name).
 *
 * Usage: npx jscodeshift -t scripts/codemods/hex-to-token.cjs \
 *          --extensions=tsx,ts --parser=tsx [--dry] <dirs>
 * Tests: node --test scripts/codemods/hex-to-token.test.mjs
 */

const TOKENS = '@marzi/tokens/native';

const TEXT = new Set([
  'color',
  'placeholderTextColor',
  'selectionColor',
  'tintColor',
  'textColor',
  'labelColor',
  'fg',
]);
const SURFACE = new Set(['backgroundColor', 'bg', 'trackColor', 'thumbColor', 'surface']);
const BORDER = new Set([
  'borderColor',
  'borderTopColor',
  'borderBottomColor',
  'borderLeftColor',
  'borderRightColor',
  'border',
]);
/** Property names whose colours are decoration or physics, not roles. */
const SKIP = new Set([
  'shadowColor',
  'tint',
  'iconColor',
  'iconBg',
  'iconBacking',
  'accent',
  'colors',
  'fill',
  'stroke',
  'gradient',
]);

const brand = {
  text: 'palette:primary-ink',
  surface: 'palette:primary',
  border: 'palette:primary',
  // In a plain constant (`const ACCENT = …`) there is no property to read;
  // the old burgundy is the brand wherever it is.
  any: 'palette:primary',
};
const ink = { text: 'palette:foreground' };
const mutedInk = { text: 'palette:muted-foreground' };
const hairline = { border: 'palette:border', surface: 'palette:border' };
const lightSurface = { surface: 'palette:muted', border: 'palette:card-border' };
const pageTint = { surface: 'palette:background', border: 'palette:card-border' };

/** The reviewed table: colour → role per property kind. */
const ROLES = {
  // The pre-v2 burgundy — always the brand.
  '#821A52': brand,
  // The NATIVE splash colour: as a plain constant (BootScreen's
  // BOOT_BACKGROUND) it must match app.json, so only properties map.
  '#6E0043': { text: brand.text, surface: brand.surface, border: brand.border },
  // Ink
  '#000000': ink,
  '#111827': ink,
  '#141414': ink,
  '#1F2937': ink,
  '#0F172A': ink,
  '#374151': ink,
  // Secondary text and icons — gray-400 was 2.5:1 on white, below AA.
  '#4B5563': mutedInk,
  '#6B7280': mutedInk,
  '#9CA3AF': mutedInk,
  '#64748B': mutedInk,
  // Hairlines
  '#E5E7EB': hairline,
  '#D1D5DB': hairline,
  '#E5E5E5': hairline,
  // Light surfaces
  '#F3F4F6': lightSurface,
  '#F5F5F6': lightSurface,
  '#F4F4F6': lightSurface,
  '#F7F7F8': lightSurface,
  '#F1F1F3': lightSurface,
  '#F0F0F0': lightSurface,
  '#F5F5F5': lightSurface,
  '#F9FAFB': pageTint,
  '#FAFAFA': pageTint,
  // White: a card, unless it is the page.
  '#FFFFFF': { surface: 'palette:card', page: 'palette:background' },
  // Status: text as the tone ink (readable on white and on its own surface),
  // fills as the solid role, soft surfaces as the tone surface.
  '#DC2626': {
    text: 'tones:danger.ink',
    surface: 'palette:destructive',
    border: 'palette:destructive',
  },
  '#B91C1C': { text: 'tones:danger.ink' },
  '#EF4444': { text: 'tones:danger.ink', surface: 'palette:destructive' },
  '#16A34A': { text: 'tones:success.ink', surface: 'palette:success' },
  '#15803D': { text: 'tones:success.ink' },
  '#1F7A45': { text: 'tones:success.ink' },
  '#FEE2E2': { surface: 'tones:danger.surface' },
  '#FEF2F2': { surface: 'tones:danger.surface' },
  '#FCE9EE': { surface: 'tones:danger.surface' },
  '#DCFCE7': { surface: 'tones:success.surface' },
  '#E7F4EC': { surface: 'tones:success.surface' },
  '#F0FDF4': { surface: 'tones:success.surface' },
  '#FEF3C7': { surface: 'tones:warning.surface' },
  '#92400E': { text: 'tones:warning.ink' },
  '#FBF1D9': { surface: 'tones:progress.surface' },
  '#9A6B00': { text: 'tones:progress.ink' },
  '#B45309': { text: 'tones:progress.ink' },
  '#D97706': { text: 'tones:progress.ink', surface: 'palette:warning' },
  '#2563EB': { text: 'tones:info.ink', surface: 'palette:info' },
  '#1D4ED8': { text: 'tones:info.ink' },
  '#DBEAFE': { surface: 'tones:info.surface' },
  '#E8F0FE': { surface: 'tones:info.surface' },
};

function normalise(hex) {
  const h = hex.toUpperCase();
  return h.length === 4 ? `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}` : h;
}

function keyName(node) {
  if (!node) return null;
  if (node.type === 'Identifier' || node.type === 'JSXIdentifier') return node.name;
  if (node.type === 'StringLiteral') return node.value;
  if (node.type === 'BooleanLiteral') return String(node.value);
  return null;
}

/** Walk from a literal to the property that says what it is. */
function propertyOf(path) {
  let p = path;
  for (let depth = 0; p && depth < 8; depth += 1) {
    const parent = p.parent;
    if (!parent) return { kind: null };
    const n = parent.node;
    if (n.type === 'ObjectProperty') {
      const name = keyName(n.key);
      if (n.value === p.node && name) {
        if (SKIP.has(name)) return { kind: 'skip' };
        if (TEXT.has(name)) return { kind: 'text', prop: parent };
        if (SURFACE.has(name)) return { kind: 'surface', prop: parent };
        if (BORDER.has(name)) return { kind: 'border', prop: parent };
      }
      p = parent;
      continue;
    }
    if (n.type === 'JSXAttribute') {
      const name = keyName(n.name);
      if (SKIP.has(name)) return { kind: 'skip' };
      if (TEXT.has(name)) return { kind: 'text', prop: parent };
      if (SURFACE.has(name)) return { kind: 'surface', prop: parent };
      if (BORDER.has(name)) return { kind: 'border', prop: parent };
      return { kind: null };
    }
    if (n.type === 'ArrayExpression') return { kind: 'skip' };
    if (
      n.type === 'ConditionalExpression' ||
      n.type === 'LogicalExpression' ||
      n.type === 'TSAsExpression' ||
      n.type === 'ObjectExpression' ||
      n.type === 'JSXExpressionContainer'
    ) {
      p = parent;
      continue;
    }
    return { kind: null };
  }
  return { kind: null };
}

/** A page: the style of a SafeAreaView, or a flex-1 style with no corners. */
function isPage(prop) {
  const obj = prop.parent && prop.parent.node;
  if (!obj || obj.type !== 'ObjectExpression') return false;
  const names = obj.properties.map((q) => (q.type === 'ObjectProperty' ? keyName(q.key) : null));
  const flexOne = obj.properties.some(
    (q) => q.type === 'ObjectProperty' && keyName(q.key) === 'flex' && q.value.value === 1,
  );
  if (flexOne && !names.some((n) => n && n.startsWith('borderRadius'))) return true;
  let up = prop.parent;
  for (let i = 0; up && i < 4; i += 1) {
    const n = up.node;
    if (n.type === 'JSXAttribute') {
      const el = up.parent && up.parent.node;
      return (
        keyName(n.name) === 'style' &&
        el &&
        el.type === 'JSXOpeningElement' &&
        keyName(el.name) === 'SafeAreaView'
      );
    }
    up = up.parent;
  }
  return false;
}

function expression(role, names) {
  const [source, path] = role.split(':');
  const base = source === 'palette' ? names.palette : names.tones;
  return (
    base +
    path
      .split('.')
      .map((part) => (/^[A-Za-z_$][\w$]*$/.test(part) ? `.${part}` : `['${part}']`))
      .join('')
  );
}

module.exports = function hexToToken(file, api) {
  const j = api.jscodeshift;
  const root = j(file.source);
  const edits = [];
  const used = new Set();

  // A local binding named palette/tones (not ours) → alias the import.
  const ownBinding = (name) =>
    root.find(j.VariableDeclarator, { id: { name } }).size() > 0 ||
    root.find(j.FunctionDeclaration, { id: { name } }).size() > 0 ||
    root
      .find(j.ImportSpecifier, { local: { name } })
      .filter((s) => s.parent.node.source.value !== TOKENS)
      .size() > 0;
  const names = {
    palette: ownBinding('palette') ? 'dsPalette' : 'palette',
    tones: ownBinding('tones') ? 'dsTones' : 'tones',
  };

  root.find(j.StringLiteral).forEach((path) => {
    const { value, start, end } = path.node;
    if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) return;
    const hex = normalise(value);
    const { kind, prop } = propertyOf(path);
    if (kind === 'skip') return;
    const roles = ROLES[hex];
    let role = roles && kind ? roles[kind] : undefined;
    if (roles && !kind && roles.any) role = roles.any;
    if (roles && kind === 'surface' && roles.page && isPage(prop)) role = roles.page;
    if (!role) {
      if (api.report && kind !== 'skip')
        api.report(`unmapped ${hex} (${kind ?? 'unknown property'})`);
      return;
    }
    used.add(role.split(':')[0]);
    const expr = expression(role, names);
    const inAttr = path.parent.node.type === 'JSXAttribute';
    edits.push([start, end, inAttr ? `{${expr}}` : expr]);
  });

  if (edits.length === 0) return undefined;

  const wanted = ['palette', 'tones'].filter((n) => used.has(n));
  const spec = (n) => (names[n] === n ? n : `${n} as ${names[n]}`);
  const existing = root
    .find(j.ImportDeclaration, { source: { value: TOKENS } })
    .filter((d) => d.node.importKind !== 'type')
    .paths()[0];
  if (existing) {
    const have = new Set(existing.node.specifiers.map((s) => s.imported && s.imported.name));
    const missing = wanted.filter((n) => !have.has(n));
    if (missing.length > 0) {
      const last = existing.node.specifiers[existing.node.specifiers.length - 1];
      edits.push([last.end, last.end, missing.map((n) => `, ${spec(n)}`).join('')]);
    }
  } else {
    const imports = root.find(j.ImportDeclaration).paths();
    const line = `import { ${wanted.map(spec).join(', ')} } from '${TOKENS}';`;
    if (imports.length > 0) {
      const at = imports[imports.length - 1].node.end;
      edits.push([at, at, `\n${line}`]);
    } else {
      edits.push([0, 0, `${line}\n`]);
    }
  }

  let out = file.source;
  for (const [from, to, text] of edits.sort((a, b) => b[0] - a[0] || b[1] - a[1])) {
    out = out.slice(0, from) + text + out.slice(to);
  }
  return out;
};

module.exports.parser = 'tsx';
