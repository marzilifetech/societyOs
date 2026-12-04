import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * The ROLE keys @marzi/tokens adds to Tailwind's theme, by utility.
 *
 * Stock tailwind-merge only knows Tailwind's own scale, and guesses wrong
 * about the rest: it reads `text-body` as a text COLOUR (so `text-body
 * text-primary-foreground` lost the type role) and `font-regular` as a font
 * FAMILY (so it dropped `font-sans`). cn.test.ts pins these lists to the
 * generated theme, so a role added to the tokens fails the suite until it is
 * added here.
 */
export const ROLE_KEYS = {
  text: [
    'display',
    'title-1',
    'title-2',
    'title-3',
    'headline',
    'body',
    'bodyStrong',
    'label',
    'caption',
    'overline',
    'numeric',
  ],
  rounded: ['control', 'card', 'media', 'panel', 'sheet', 'badge', 'pill'],
  shadow: ['card', 'card-raised', 'cta', 'sheet'],
  font: ['regular', 'medium', 'semibold', 'bold'],
  scale: ['press', 'hover'],
  duration: ['fast', 'base', 'reveal'],
  ease: ['out-marzi'],
};

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: ROLE_KEYS.text }],
      rounded: [{ rounded: ROLE_KEYS.rounded }],
      shadow: [{ shadow: ROLE_KEYS.shadow }],
      'font-weight': [{ font: ROLE_KEYS.font }],
      scale: [{ scale: ROLE_KEYS.scale }],
      duration: [{ duration: ROLE_KEYS.duration }],
      ease: [{ ease: ROLE_KEYS.ease }],
    },
  },
});

/** Join class names; a later class of the same kind wins (so `className` overrides). */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
