import {
  Text as RNText,
  StyleSheet,
  type TextProps as RNTextProps,
  type TextStyle,
} from 'react-native';

import { fontForWeight, textRoles, type TextRoleName } from '@marzi/tokens/native';
import type { TextTone } from '@marzi/ui-core';

import { useDesignSystem, type DesignSystem } from './useTokens';

export type TextProps = RNTextProps & {
  /** A text role from the design system; sets size, weight, line height and tracking. */
  variant?: TextRoleName;
  tone?: TextTone;
  /** Overrides the role's weight. */
  weight?: 400 | 500 | 600 | 700 | 800;
};

/** Without a role, OS font scaling is still capped so a layout cannot explode. */
const DEFAULT_MAX_FONT_SCALE = 2;

/**
 * A NativeWind font class (`font-bold`, `font-heading`, `font-mono`). In both
 * apps it sets the FAMILY — a Bricolage file — as well as the weight, so it
 * owns the face: a default laid over it would turn bold labels regular.
 */
const FONT_CLASS = /(^|\s)font-/;

function toneColor(ds: DesignSystem, tone: TextTone): string {
  const c = ds.colors;
  switch (tone) {
    case 'muted':
      return c['muted-foreground'];
    case 'primary':
      // Maroon as text: `primary` is a fill, too dim for words in dark mode.
      return c['primary-ink'];
    case 'emphasis':
      return c.emphasis;
    case 'inverse':
      return c['primary-foreground'];
    case 'link':
      return c.link;
    case 'destructive':
      return ds.tones.danger.ink;
    case 'success':
      return ds.tones.success.ink;
    default:
      return c.foreground;
  }
}

function weightOf(fw: TextStyle['fontWeight'] | undefined): number | undefined {
  if (fw == null) return undefined;
  if (fw === 'bold') return 700;
  if (fw === 'normal') return 400;
  return Number(fw) || undefined;
}

/**
 * React Native's Text, carrying the design system. A drop-in: every RN prop
 * works, and without `variant`/`tone` it only
 *   - maps the weight to its Bricolage file once fonts are loaded (each weight
 *     is its own family on RN; `fontWeight` goes back to normal so Android
 *     does not double-bold the already-bold file),
 *   - keeps the system face and the real weight until fonts are ready, and for
 *     Indic scripts (Bricolage has no Indic glyphs), with taller lines there,
 *   - caps OS font scaling (per role; 2× otherwise),
 *   - respects an explicit `fontFamily` (icon fonts, monospace).
 */
export function Text({ variant, tone, weight, style, maxFontSizeMultiplier, ...rest }: TextProps) {
  const ds = useDesignSystem();
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  const role = variant ? textRoles[variant] : undefined;
  const indic = ds.script === 'indic';

  const roleStyle: TextStyle = {};
  if (role) {
    const size = ds.sizes[role.size];
    roleStyle.fontSize = size;
    roleStyle.lineHeight = Math.round(size * role.lineHeight * (indic ? 1.15 : 1));
    if ('letterSpacing' in role) roleStyle.letterSpacing = role.letterSpacing;
    if ('tabular' in role && role.tabular) roleStyle.fontVariant = ['tabular-nums'];
    roleStyle.color = ds.colors.foreground;
  }

  const resolvedWeight = weight ?? weightOf(flat.fontWeight) ?? role?.weight ?? 400;
  const { className } = rest as { className?: unknown };
  const classOwnsFace = typeof className === 'string' && FONT_CLASS.test(className);
  const useBrandFace = ds.fontsReady && !indic && !flat.fontFamily && !classOwnsFace;
  let faceStyle: TextStyle = {};
  if (useBrandFace) {
    faceStyle = { fontFamily: fontForWeight(resolvedWeight), fontWeight: 'normal' };
  } else if ((role || weight) && !classOwnsFace) {
    faceStyle = { fontWeight: String(resolvedWeight) as TextStyle['fontWeight'] };
  }

  return (
    <RNText
      maxFontSizeMultiplier={
        maxFontSizeMultiplier ?? role?.maxFontSizeMultiplier ?? DEFAULT_MAX_FONT_SCALE
      }
      style={[roleStyle, tone ? { color: toneColor(ds, tone) } : null, style, faceStyle]}
      {...rest}
    />
  );
}
