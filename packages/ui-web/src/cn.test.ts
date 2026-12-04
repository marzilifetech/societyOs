/**
 * `cn` joins classes and resolves conflicts so a `className` can override a
 * component's colour. Stock tailwind-merge does not know the design system's
 * roles, and gets them dangerously wrong: it reads `text-body` as a text
 * COLOUR, so `cn('text-body', 'text-primary-foreground')` silently dropped
 * the type role.
 */

import { describe, expect, it } from 'vitest';

import { cn, ROLE_KEYS } from './cn';
import { tokensTailwind } from './test-support/design-system';

describe('cn', () => {
  it('joins truthy classes and drops the rest', () => {
    expect(cn('a', false, null, undefined, 'b', { c: true, d: false })).toBe('a b c');
  });

  it('lets a later class of the same kind win, so a className overrides a tone', () => {
    expect(cn('bg-primary', 'bg-secondary')).toBe('bg-secondary');
    expect(cn('text-foreground', 'text-primary-band-foreground')).toBe(
      'text-primary-band-foreground',
    );
  });

  it('keeps a text ROLE beside a text COLOUR', () => {
    expect(cn('text-body', 'text-primary-foreground')).toBe('text-body text-primary-foreground');
    expect(cn('text-title-1', 'text-muted-foreground')).toBe('text-title-1 text-muted-foreground');
  });

  it('replaces one text role with another', () => {
    expect(cn('text-body', 'text-caption')).toBe('text-caption');
    expect(cn('text-label', 'text-title-2')).toBe('text-title-2');
  });

  it('knows the radius, shadow, weight, scale and motion roles', () => {
    expect(cn('rounded-card', 'rounded-pill')).toBe('rounded-pill');
    expect(cn('shadow-card', 'shadow-cta')).toBe('shadow-cta');
    expect(cn('shadow-card', 'shadow-primary/20')).toBe('shadow-card shadow-primary/20');
    expect(cn('font-sans', 'font-regular')).toBe('font-sans font-regular');
    expect(cn('font-regular', 'font-bold')).toBe('font-bold');
    expect(cn('scale-press', 'scale-hover')).toBe('scale-hover');
    expect(cn('duration-fast', 'duration-base')).toBe('duration-base');
    expect(cn('ease-out-marzi', 'ease-in')).toBe('ease-in');
  });

  it('knows every role the token theme defines — a new role cannot be missed here', () => {
    const t = tokensTailwind.tailwindThemeExtend;
    expect(ROLE_KEYS.text).toEqual(Object.keys(t.fontSize));
    expect(ROLE_KEYS.rounded).toEqual(Object.keys(t.borderRadius));
    expect(ROLE_KEYS.shadow).toEqual(Object.keys(t.boxShadow));
    expect(ROLE_KEYS.font).toEqual(Object.keys(t.fontWeight));
    expect(ROLE_KEYS.scale).toEqual(Object.keys(t.scale));
    expect(ROLE_KEYS.duration).toEqual(Object.keys(t.transitionDuration));
    expect(ROLE_KEYS.ease).toEqual(Object.keys(t.transitionTimingFunction));
  });
});
