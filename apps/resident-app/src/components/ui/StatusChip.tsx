import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { View } from 'react-native';

import { palette, tones } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { useTheme } from '../../hooks/useTheme';

export type StatusTone =
  | 'neutral'
  | 'info'
  | 'pending'
  | 'progress'
  | 'success'
  | 'warning'
  | 'danger'
  | 'cancelled';

interface StatusChipProps {
  label: string;
  tone?: StatusTone;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Compact (sm) keeps the chip ≥36, regular keeps ≥44 to remain tappable when used as a button. */
  size?: 'sm' | 'md';
}

const TONE_COLORS: Record<StatusTone, { bg: string; fg: string; border: string }> = {
  neutral: { bg: tones.neutral.surface, fg: tones.neutral.ink, border: tones.neutral.border },
  info: { bg: tones.info.surface, fg: tones.info.ink, border: tones.info.border },
  pending: { bg: tones.progress.surface, fg: tones.progress.ink, border: tones.progress.border },
  // "In progress" is amber everywhere (ui-core's status map); it was a maroon
  // tint here, which read as the brand rather than as a state.
  progress: { bg: tones.progress.surface, fg: tones.progress.ink, border: tones.progress.border },
  success: { bg: tones.success.surface, fg: tones.success.ink, border: tones.success.border },
  warning: { bg: tones.warning.surface, fg: tones.warning.ink, border: tones.warning.border },
  danger: { bg: tones.danger.surface, fg: tones.danger.ink, border: tones.danger.border },
  cancelled: {
    bg: tones.neutral.surface,
    fg: palette['muted-foreground'],
    border: tones.neutral.border,
  },
};

export function StatusChip({ label, tone = 'neutral', icon, size = 'sm' }: StatusChipProps) {
  const t = useTheme();
  const c = TONE_COLORS[tone];
  const padY = size === 'sm' ? 4 : 8;
  const padX = size === 'sm' ? 10 : 14;
  const font = size === 'sm' ? t.fontXs : t.fontSm;
  const iconSize = size === 'sm' ? 12 : 16;

  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={`Status: ${label}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        alignSelf: 'flex-start',
        paddingVertical: padY,
        paddingHorizontal: padX,
        borderRadius: 4, // paper design — slight-rounded rectangle, not pill
        backgroundColor: c.bg,
        borderWidth: 1,
        borderColor: c.border,
      }}
    >
      {icon ? <Ionicons name={icon} size={iconSize} color={c.fg} /> : null}
      <Text
        numberOfLines={1}
        style={{
          fontSize: font,
          fontWeight: '600',
          color: c.fg,
          letterSpacing: 0.2,
        }}
      >
        {label}
      </Text>
    </View>
  );
}
