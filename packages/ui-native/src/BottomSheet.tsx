import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radiusRoles, shadows } from '@marzi/tokens/native';
import type { BottomSheetProps } from '@marzi/ui-core';

import { IconButton } from './IconButton';
import { Text } from './Text';
import { useReducedMotion } from './useReducedMotion';
import { useDesignSystem } from './useTokens';

/**
 * A sheet from the bottom of the screen with a heading and ALWAYS a visible,
 * named close button — a swipe or a tap outside is not discoverable for
 * everyone. Android back closes it. Slides in, or fades under reduced motion.
 */
export function BottomSheet({
  visible,
  title,
  children,
  onClose,
  closeLabel = 'Close',
  testID,
}: BottomSheetProps) {
  const ds = useDesignSystem();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  if (!visible) return null;
  return (
    <Modal
      transparent
      visible
      animationType={reduced ? 'fade' : 'slide'}
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          onPress={onClose}
          style={{ flex: 1, backgroundColor: `${ds.colors.scrim}80` }}
        />
        <View
          testID={testID}
          accessibilityViewIsModal
          style={{
            backgroundColor: ds.colors.card,
            borderTopLeftRadius: radiusRoles.sheet,
            borderTopRightRadius: radiusRoles.sheet,
            paddingHorizontal: ds.sizes.screenPadding,
            paddingTop: 8,
            paddingBottom: insets.bottom + ds.sizes.sectionGap,
            gap: ds.sizes.sectionGap,
            maxHeight: '85%',
            ...shadows.sheet,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text variant="title3" accessibilityRole="header" style={{ flex: 1 }}>
              {title}
            </Text>
            <IconButton icon="close" accessibilityLabel={closeLabel} onPress={onClose} />
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}
