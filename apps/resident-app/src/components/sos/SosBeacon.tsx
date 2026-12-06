import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { useDesignSystem, useReducedMotion } from '@marzi/ui-native';

const OUTER = 180;
const MID = 148;
const CORE = 112;
const PULSE_MS = 700;

export type BeaconTone = 'danger' | 'success' | 'neutral';

/**
 * Concentric rings round a solid core: red while help is needed, green once
 * someone answers or it is resolved, grey when cancelled. The outer ring
 * breathes while the alert is live, and holds still under reduced motion.
 *
 * Built on React Native's own Animated, not Reanimated: Reanimated could not
 * resolve a host instance under the NativeWind JSX interop this app is pinned
 * to, and the error boundary turned the whole SOS screen into "Something went
 * wrong" (see Tappable.tsx for the same class of problem).
 */
export function SosBeacon({
  tone,
  pulse = false,
  children,
}: {
  tone: BeaconTone;
  pulse?: boolean;
  children: ReactNode;
}) {
  const ds = useDesignSystem();
  const reduced = useReducedMotion();
  const fill = {
    danger: ds.colors.destructive,
    success: ds.colors.success,
    neutral: ds.colors['muted-foreground'],
  }[tone];

  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!pulse || reduced) {
      scale.setValue(1);
      return undefined;
    }
    const breathe = (toValue: number) =>
      Animated.timing(scale, {
        toValue,
        duration: PULSE_MS,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      });
    const loop = Animated.loop(Animated.sequence([breathe(1.08), breathe(1)]));
    loop.start();
    return () => loop.stop();
  }, [pulse, reduced, scale]);

  return (
    <View style={styles.box}>
      <Animated.View
        style={[styles.ring, styles.outer, { backgroundColor: fill, transform: [{ scale }] }]}
      />
      <View style={[styles.ring, styles.mid, { backgroundColor: fill }]} />
      <View style={[styles.core, { backgroundColor: fill, shadowColor: fill }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: OUTER, height: OUTER, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute' },
  outer: { width: OUTER, height: OUTER, borderRadius: OUTER / 2, opacity: 0.08 },
  mid: { width: MID, height: MID, borderRadius: MID / 2, opacity: 0.14 },
  core: {
    width: CORE,
    height: CORE,
    borderRadius: CORE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 10,
  },
});
