import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { Text, useDesignSystem } from '@marzi/ui-native';

type Props = {
  /** 30 daily averages, 0..5 (0 on a day with no reviews). */
  data: number[];
  height?: number;
};

/**
 * The 30-day rating line, as wide as its card. It was a fixed 320 wide, which
 * overflowed a 360-wide phone once the screen and card padding were taken off.
 */
export function TrendChart({ data, height = 120 }: Props) {
  const ds = useDesignSystem();
  const [width, setWidth] = useState(0);
  // Non-finite entries become 0: NaN in <Polyline points> crashes the parser.
  const safe = (data ?? []).map((v) => (Number.isFinite(v) ? v : 0));
  const rated = safe.filter((v) => v > 0);

  if (safe.length === 0) {
    return (
      <View style={[styles.empty, { backgroundColor: ds.colors['band-subtle'] }]}>
        <Text variant="caption" tone="muted">
          No ratings in the last 30 days
        </Text>
      </View>
    );
  }

  const max = 5;
  const padX = 12;
  const padY = 12;
  const innerW = Math.max(0, width - padX * 2);
  const innerH = height - padY * 2;
  const stepX = safe.length > 1 ? innerW / (safe.length - 1) : 0;
  const at = (v: number, i: number) => ({
    x: padX + i * stepX,
    y: padY + innerH - (Math.max(0, Math.min(max, v)) / max) * innerH,
  });
  const points = safe
    .map((v, i) => {
      const p = at(v, i);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');
  const summary = rated.length
    ? `Rating over the last 30 days: ${rated.length} days with reviews, averaging ${(
        rated.reduce((s, v) => s + v, 0) / rated.length
      ).toFixed(1)}`
    : 'No ratings in the last 30 days';

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={summary}
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
    >
      {width > 0 ? (
        <Svg width={width} height={height}>
          {[0, 1, 2, 3, 4].map((i) => (
            <Line
              key={i}
              x1={padX}
              y1={padY + (innerH * i) / 4}
              x2={width - padX}
              y2={padY + (innerH * i) / 4}
              stroke={ds.colors.border}
              strokeWidth={1}
            />
          ))}
          <Polyline points={points} fill="none" stroke={ds.colors['primary-ink']} strokeWidth={2} />
          {safe.map((v, i) => {
            const p = at(v, i);
            // Keyed by position on the x axis: one point per day, each at its own x.
            return <Circle key={p.x} cx={p.x} cy={p.y} r={2} fill={ds.colors['primary-ink']} />;
          })}
        </Svg>
      ) : (
        <View style={{ height }} />
      )}
      <View style={styles.axis}>
        <Text variant="caption" tone="muted">
          30 days ago
        </Text>
        <Text variant="caption" tone="muted">
          Today
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { paddingVertical: 32, alignItems: 'center', borderRadius: 12 },
  axis: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12 },
});
