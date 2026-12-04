/**
 * Is every class a component renders part of the design system?
 *
 * Compiles the classes with Tailwind 3 and a theme holding ONLY what
 * @marzi/tokens defines: the semantic and tone colours (no `gray-500`, no
 * `white`, no ramp stops), the text, radius and shadow ROLES (no `text-sm`,
 * no `rounded-lg`) and the motion durations. A class that produces no CSS
 * under that theme is either a typo — which Tailwind ignores without a word —
 * or a value from outside the design system. Either fails the suite.
 *
 * Spacing, layout and the rest of Tailwind's defaults stay: a 4px grid is not
 * a brand decision.
 */

import { createRequire } from 'node:module';
import postcss from 'postcss';
import tailwindcss, { type Config } from 'tailwindcss';

type TokensTailwind = {
  semanticColors: Record<string, string>;
  toneColors: Record<string, string>;
  tailwindThemeExtend: Record<string, Record<string, unknown>> & {
    transitionDuration: Record<string, string>;
  };
};

const require = createRequire(import.meta.url);
export const tokensTailwind = require('@marzi/tokens/tailwind') as TokensTailwind;

const {
  colors: _everyColourIncludingRamps,
  borderRadius,
  boxShadow,
  fontSize,
  transitionDuration,
  ...extend
} = tokensTailwind.tailwindThemeExtend;

const DESIGN_SYSTEM_THEME: Config['theme'] = {
  colors: {
    transparent: 'transparent',
    current: 'currentColor',
    inherit: 'inherit',
    ...tokensTailwind.semanticColors,
    ...tokensTailwind.toneColors,
  },
  // `full` and `none` are geometry (a dot, a square), not a style choice.
  borderRadius: { none: '0px', full: '9999px', ...borderRadius },
  boxShadow: { none: 'none', ...boxShadow },
  fontSize: fontSize as NonNullable<Config['theme']>['fontSize'],
  transitionDuration: { DEFAULT: transitionDuration.fast, ...transitionDuration },
  extend,
};

/**
 * Classes that mark an element and generate nothing themselves: Tailwind's
 * `group`/`peer`, and the names lucide puts on every icon (`lucide-x`).
 */
const MARKERS = /^(?:(?:group|peer)(?:\/[\w-]+)?|lucide(?:-[a-z0-9-]+)?)$/;

/** Every class selector in a stylesheet, unescaped back to the class name. */
function classesIn(css: string): Set<string> {
  const found = new Set<string>();
  const selector = /\.((?:\\[0-9a-fA-F]{1,6}\s?|\\[^0-9a-fA-F\s]|[\w-])+)/g;
  postcss.parse(css).walkRules((rule) => {
    for (const match of rule.selector.matchAll(selector)) {
      found.add(
        match[1]
          .replace(/\\([0-9a-fA-F]{1,6})\s?/g, (_, hex: string) =>
            String.fromCodePoint(parseInt(hex, 16)),
          )
          .replace(/\\(.)/g, '$1'),
      );
    }
  });
  return found;
}

/** The classes that produce no CSS under the design-system theme. */
export async function classesOutsideDesignSystem(classes: Iterable<string>): Promise<string[]> {
  const unique = [...new Set(classes)].filter((c) => c && !MARKERS.test(c));
  const { css } = await postcss([
    tailwindcss({
      content: [{ raw: unique.join(' '), extension: 'html' }],
      corePlugins: { preflight: false },
      theme: DESIGN_SYSTEM_THEME,
    }),
  ]).process('@tailwind utilities;', { from: undefined });
  const generated = classesIn(css);
  return unique.filter((c) => !generated.has(c));
}

/**
 * Classes with an arbitrary VALUE (`text-[13px]`, `bg-[#821A52]`) — a size or
 * colour typed in place of a token. Arbitrary VARIANTS (`[&_svg]:size-5`) are
 * fine: they select, they do not style.
 */
export function arbitraryValues(classes: Iterable<string>): string[] {
  return [...new Set(classes)].filter((c) => {
    const utility =
      c
        .replace(/\[[^\]]*\]:/g, '')
        .split(':')
        .pop() ?? '';
    return utility.includes('[');
  });
}

/** Every class on every element under `root`. */
export function renderedClasses(root: Element): string[] {
  return [root, ...root.querySelectorAll('*')].flatMap((el) =>
    (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean),
  );
}
