import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { Badge, Banner, Tappable, Text, TextLink, useDesignSystem } from '@marzi/ui-native';

import type { GatePhoto } from '../../hooks/useGatePhoto';

const PHOTO_HEIGHT = 200;

/** The dashed "Take a photo" box, the photo once taken, and any failure beside it. */
export function GatePhotoField({ photo }: { photo: GatePhoto }) {
  const ds = useDesignSystem();
  const { uri, uploadedUrl, busy, error, take } = photo;
  return (
    <>
      {error ? <Banner tone="danger" title={error.title} body={error.body} /> : null}
      <Tappable
        onPress={() => void take()}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={uri ? 'Retake the photo' : 'Take a photo'}
        accessibilityState={{ busy, disabled: busy }}
        style={[
          styles.photoBox,
          { backgroundColor: ds.colors.card, borderColor: ds.colors['border-strong'] },
        ]}
      >
        {uri ? (
          <View style={styles.photoFill}>
            <Image source={{ uri }} style={styles.photo} resizeMode="cover" />
            {busy ? (
              <View
                style={[styles.overlay, styles.centred, { backgroundColor: `${ds.colors.card}CC` }]}
              >
                <ActivityIndicator color={ds.colors['primary-ink']} size="large" />
                <Text variant="label">Uploading…</Text>
              </View>
            ) : null}
            {!busy && uploadedUrl ? (
              <View style={styles.uploaded}>
                <Badge tone="success">Uploaded</Badge>
              </View>
            ) : null}
          </View>
        ) : (
          <View style={[styles.centred, styles.gapTight]}>
            <Ionicons name="camera" size={36} color={ds.colors['primary-ink']} />
            <Text variant="headline">Take a photo</Text>
            <Text variant="caption" tone="muted">
              Camera only, no gallery uploads
            </Text>
          </View>
        )}
      </Tappable>
      {uri && !busy ? (
        <View style={styles.centred}>
          <TextLink onPress={() => void take()}>Retake photo</TextLink>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  gapTight: { gap: 4 },
  centred: { alignItems: 'center', justifyContent: 'center' },
  photoBox: {
    height: PHOTO_HEIGHT,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: radiusRoles.card,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photoFill: { width: '100%', height: '100%' },
  photo: { width: '100%', height: '100%' },
  overlay: { ...StyleSheet.absoluteFillObject, gap: 8 },
  uploaded: { position: 'absolute', bottom: 8, right: 8 },
});
