/**
 * WCAG 2.2 A/AA violations under `root`, as readable lines (empty = none).
 *
 * Two rules are off on purpose:
 *  - color-contrast: jsdom has no layout and no computed colours, so axe
 *    cannot measure it. Contrast is proven where the colours live, by the
 *    matrix in packages/tokens/src/v2.test.ts.
 *  - region: a component is not a page; landmarks are the page's job.
 */

import axe from 'axe-core';

export async function a11yViolations(root: Element): Promise<string[]> {
  const result = await axe.run(root, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    rules: {
      'color-contrast': { enabled: false },
      region: { enabled: false },
    },
  });
  return result.violations.flatMap((v) =>
    v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} — ${v.help}`),
  );
}
