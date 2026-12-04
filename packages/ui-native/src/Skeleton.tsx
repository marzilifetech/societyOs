import { useEffect, useRef } from 'react';
import { Animated } from 'react-native';

import { motion } from '@marzi/tokens/native';
import type { SkeletonProps } from '@marzi/ui-core';

import { useReducedMotion } from './useReducedMotion';
import { useDesignSystem } from './useTokens';

/**
 * A placeholder shaped like the content that is coming. Pulses gently
 * (opacity, Animated API — NativeWind's animate-pulse crashed both apps),
 * stays still under reduced motion, and is hidden from screen readers: the
 * surrounding AsyncState announces "Loading".
 */
export function Skeleton({ width = '100%', height = 16, radius = 8, testID }: SkeletonProps) {
  const ds = useDesignSystem();
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduced) {
      opacity.setValue(1);
      return undefined;
    }
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.55,
          duration: motion.durationMs.max,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: motion.durationMs.max,
          useNativeDriver: true,
        }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [reduced, opacity]);

  return (
    <Animated.View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width, height, borderRadius: radius, backgroundColor: ds.colors.skeleton, opacity }}
    />
  );
}
