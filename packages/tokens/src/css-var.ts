import { light } from './semantic';

/**
 * A palette role as a CSS colour, for web code that cannot take a class name:
 * an SVG chart's `fill`, an inline style. `colorVar('primary', 0.12)` is
 * `hsl(var(--primary) / 0.12)`, so it follows light, dark and senior with the
 * rest of the page. tokens.css defines each role as a bare HSL triplet.
 *
 * Roles are checked when called: a typo would otherwise paint nothing.
 */
export function colorVar(role: string, alpha?: number): string {
  if (!Object.prototype.hasOwnProperty.call(light, role)) {
    throw new Error(`colorVar: "${role}" is not a palette role (see semantic.ts)`);
  }
  if (alpha === undefined) return `hsl(var(--${role}))`;
  if (!(alpha >= 0 && alpha <= 1)) {
    throw new Error(`colorVar: alpha must be between 0 and 1, got ${alpha}`);
  }
  return `hsl(var(--${role}) / ${alpha})`;
}
