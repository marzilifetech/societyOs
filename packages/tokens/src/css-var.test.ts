/**
 * colorVar is how web code that cannot take a class name (an SVG chart's
 * `fill`, an inline style) reaches a palette role. These pin that it names a
 * variable tokens.css really defines, so a renamed role fails here instead of
 * painting a chart transparent.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { colorVar } from './css-var';
import { light } from './semantic';

const css = readFileSync(join(__dirname, '..', 'generated', 'tokens.css'), 'utf8');

describe('colorVar', () => {
  it('reads a role as an hsl() of its variable', () => {
    expect(colorVar('primary')).toBe('hsl(var(--primary))');
  });

  it('takes an alpha for a tint', () => {
    expect(colorVar('primary', 0.12)).toBe('hsl(var(--primary) / 0.12)');
  });

  it('refuses a role the palette does not have', () => {
    expect(() => colorVar('primary-500')).toThrow(/not a palette role/);
  });

  it('refuses an alpha outside 0–1', () => {
    expect(() => colorVar('primary', 12)).toThrow(/alpha/);
    expect(() => colorVar('primary', -0.1)).toThrow(/alpha/);
  });

  it('every role it accepts is a variable in tokens.css', () => {
    for (const role of Object.keys(light)) {
      expect(css).toContain(`--${role}:`);
    }
  });
});
