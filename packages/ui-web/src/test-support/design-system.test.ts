/**
 * The guard itself. If `classesOutsideDesignSystem` stopped rejecting a
 * palette class or a typo, every component suite built on it would pass while
 * proving nothing.
 */

import { describe, expect, it } from 'vitest';

import { arbitraryValues, classesOutsideDesignSystem } from './design-system';

describe('classesOutsideDesignSystem', () => {
  it('accepts roles, tones and token colours, with any variant and alpha', async () => {
    await expect(
      classesOutsideDesignSystem([
        'bg-primary',
        'text-primary-foreground',
        'hover:bg-primary/90',
        'bg-tone-success',
        'text-tone-danger-ink',
        'text-title-1',
        'text-body',
        'rounded-card',
        'rounded-full',
        'shadow-cta',
        'duration-fast',
        'ease-out-marzi',
        'motion-safe:active:scale-press',
        'focus-visible:ring-ring',
        'dark:bg-card',
        '[&_svg]:size-5',
        'min-h-12',
        'px-4',
        'group',
        'lucide',
        'lucide-circle-alert',
      ]),
    ).resolves.toEqual([]);
  });

  it('rejects Tailwind palette colours, ramp stops and plain white', async () => {
    await expect(
      classesOutsideDesignSystem(['bg-gray-100', 'text-red-600', 'bg-primary-500', 'bg-white']),
    ).resolves.toEqual(['bg-gray-100', 'text-red-600', 'bg-primary-500', 'bg-white']);
  });

  it('rejects Tailwind’s own sizes where the design system has roles', async () => {
    await expect(
      classesOutsideDesignSystem(['text-sm', 'rounded-lg', 'shadow-xl', 'duration-1000']),
    ).resolves.toEqual(['text-sm', 'rounded-lg', 'shadow-xl', 'duration-1000']);
  });

  it('rejects typos, which Tailwind itself ignores without a word', async () => {
    await expect(classesOutsideDesignSystem(['bg-primry', 'text-titel-1'])).resolves.toEqual([
      'bg-primry',
      'text-titel-1',
    ]);
  });
});

describe('arbitraryValues', () => {
  it('flags a typed-in size or colour, not an arbitrary selector', () => {
    expect(
      arbitraryValues(['text-[13px]', 'hover:bg-[#821A52]', '[&_svg]:size-5', 'px-4']),
    ).toEqual(['text-[13px]', 'hover:bg-[#821A52]']);
  });
});
