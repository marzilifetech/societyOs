import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';

import { spacing } from '@marzi/tokens/native';

import { useDesignSystem } from './useTokens';

type Gap = keyof typeof spacing;

type StackProps = {
  children: ReactNode;
  gap?: Gap;
  align?: ViewStyle['alignItems'];
  testID?: string;
};

/** Children in a column with a token gap — instead of hand-set margins. */
export function Stack({ children, gap = 'base', align, testID }: StackProps) {
  return (
    <View testID={testID} style={{ gap: spacing[gap], alignItems: align }}>
      {children}
    </View>
  );
}

/** Children in a row with a token gap; wraps by default. */
export function Inline({
  children,
  gap = 'sm',
  align = 'center',
  wrap = true,
  testID,
}: StackProps & { wrap?: boolean }) {
  return (
    <View
      testID={testID}
      style={{
        flexDirection: 'row',
        gap: spacing[gap],
        alignItems: align,
        flexWrap: wrap ? 'wrap' : 'nowrap',
      }}
    >
      {children}
    </View>
  );
}

/** A hairline divider in the decorative border colour. */
export function Divider({ testID }: { testID?: string }) {
  const ds = useDesignSystem();
  return (
    <View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ height: 1, backgroundColor: ds.colors.border, alignSelf: 'stretch' }}
    />
  );
}
