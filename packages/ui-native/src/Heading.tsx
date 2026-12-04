import { View } from 'react-native';

import type { HeadingProps } from '@marzi/ui-core';

import { Text } from './Text';
import { useDesignSystem } from './useTokens';

const VARIANT = { 1: 'title1', 2: 'title2', 3: 'title3' } as const;

/**
 * A heading, announced as one. `underline` draws the website's maroon accent
 * bar under a section title (the `decoration-marzi-maroon` underline).
 */
export function Heading({ children, level, underline = false, testID }: HeadingProps) {
  const ds = useDesignSystem();
  return (
    <View testID={testID}>
      <Text variant={VARIANT[level]} accessibilityRole="header">
        {children}
      </Text>
      {underline ? (
        <View
          testID={testID ? `${testID}-underline` : undefined}
          style={{
            marginTop: 6,
            width: 48,
            height: 4,
            borderRadius: 2,
            backgroundColor: ds.colors.primary,
          }}
        />
      ) : null}
    </View>
  );
}
