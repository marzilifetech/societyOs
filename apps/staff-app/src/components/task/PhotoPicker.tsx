import { Ionicons } from '@expo/vector-icons';
import { Image, ScrollView, StyleSheet, View } from 'react-native';

import { palettes, radiusRoles } from '@marzi/tokens/native';
import { Tappable, Text, useDesignSystem } from '@marzi/ui-native';

import type { PhotoAttachments } from '../../hooks/usePhotoAttachments';

const THUMB = 120;
/** The remove button sits on a photo, so it takes the dark palette's roles. */
const ON_PHOTO = palettes.dark;

/**
 * Taken photos with a remove button each, plus a camera tile. Pairs with
 * usePhotoAttachments.
 */
export function PhotoPicker({
  attachments,
  label,
  disabled,
}: {
  attachments: PhotoAttachments;
  /** e.g. "Tap to take a before photo". */
  label: string;
  disabled?: boolean;
}) {
  const ds = useDesignSystem();
  const { photos, takePhoto, removePhoto, isFull } = attachments;
  const dashed = { borderColor: ds.colors['border-strong'] };

  if (photos.length === 0) {
    return (
      <Tappable
        onPress={() => void takePhoto()}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: !!disabled }}
        style={[styles.empty, dashed]}
      >
        <Ionicons name="camera-outline" size={36} color={ds.colors['primary-ink']} />
        <Text variant="bodyStrong" tone="muted">
          {label}
        </Text>
      </Tappable>
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {photos.map((uri, i) => (
        <View key={uri}>
          <Image source={{ uri }} style={styles.thumb} resizeMode="cover" />
          {!disabled ? (
            <Tappable
              onPress={() => removePhoto(uri)}
              accessibilityRole="button"
              accessibilityLabel={`Remove photo ${i + 1}`}
              hitSlop={10}
              style={[styles.remove, { backgroundColor: `${ON_PHOTO.scrim}99` }]}
            >
              <Ionicons name="close" size={16} color={ON_PHOTO.foreground} />
            </Tappable>
          ) : null}
        </View>
      ))}
      {!isFull && !disabled ? (
        <Tappable
          onPress={() => void takePhoto()}
          accessibilityRole="button"
          accessibilityLabel="Take another photo"
          style={[styles.add, dashed]}
        >
          <Ionicons name="add" size={28} color={ds.colors['primary-ink']} />
        </Tappable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8 },
  empty: {
    alignItems: 'center',
    gap: 8,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: radiusRoles.control,
    paddingVertical: 40,
  },
  thumb: { width: THUMB, height: THUMB, borderRadius: radiusRoles.control },
  remove: {
    position: 'absolute',
    right: 4,
    top: 4,
    width: 32,
    height: 32,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  add: {
    width: THUMB,
    height: THUMB,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: radiusRoles.control,
  },
});
