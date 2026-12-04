import { Modal, View } from 'react-native';

import { radiusRoles, shadows } from '@marzi/tokens/native';
import type { ConfirmDialogProps } from '@marzi/ui-core';

import { Button } from './Button';
import { Text } from './Text';
import { useDesignSystem } from './useTokens';

/**
 * Ask before anything irreversible. Replaces `Alert.alert` (227 calls): the
 * OS alert uses the system's small type and ignores senior mode. The way out
 * is a full-size button, never only a tap outside; Android back cancels.
 */
export function ConfirmDialog({
  visible,
  title,
  body,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
  testID,
}: ConfirmDialogProps) {
  const ds = useDesignSystem();
  if (!visible) return null;
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          padding: ds.sizes.screenPadding,
          backgroundColor: `${ds.colors.scrim}80`,
        }}
      >
        <View
          testID={testID}
          accessibilityViewIsModal
          accessibilityRole="alert"
          style={{
            gap: ds.sizes.sectionGap,
            padding: ds.sizes.cardPaddingLg,
            borderRadius: radiusRoles.panel,
            backgroundColor: ds.colors.card,
            ...shadows.sheet,
          }}
        >
          <Text variant="title3">{title}</Text>
          {body ? (
            <Text variant="body" tone="muted">
              {body}
            </Text>
          ) : null}
          <View style={{ gap: 10 }}>
            <Button tone={destructive ? 'destructive' : 'primary'} fullWidth onPress={onConfirm}>
              {confirmLabel}
            </Button>
            <Button tone="outline" fullWidth onPress={onCancel}>
              {cancelLabel}
            </Button>
          </View>
        </View>
      </View>
    </Modal>
  );
}
