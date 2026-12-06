import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Image, Linking, StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { Banner, Button, Card, Stack, Text, useDesignSystem } from '@marzi/ui-native';

import { describeUploadError, uploadKycDocument, type UploadState } from './kyc';

type Source = 'camera' | 'library';

/**
 * One document photo: taken or chosen, uploaded privately, with its state in
 * words. A failed upload keeps the photo for "Try again"; a refused camera or
 * gallery says how to allow it, instead of an alert with nowhere to go.
 */
export function UploadCard({
  label,
  description,
  state,
  onChange,
  missing,
}: {
  label: string;
  description: string;
  state: UploadState;
  onChange: (next: UploadState) => void;
  /** What is missing, once the resident has tried to send. */
  missing?: string;
}) {
  const ds = useDesignSystem();
  const [refused, setRefused] = useState<Source | null>(null);

  const upload = async (localUri: string, mime: string) => {
    onChange({ localUri, mime, key: '', uploading: true, error: null });
    try {
      const key = await uploadKycDocument(localUri, mime);
      onChange({ localUri, mime, key, uploading: false, error: null });
    } catch (err) {
      onChange({ localUri, mime, key: '', uploading: false, error: describeUploadError(err) });
    }
  };

  const pick = async (source: Source) => {
    const perm =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== 'granted') {
      setRefused(source);
      return;
    }
    setRefused(null);
    const options = { mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.8 };
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return;
    await upload(asset.uri, asset.mimeType ?? 'image/jpeg');
  };

  let status = null;
  if (state.uploading) {
    status = (
      <Text variant="body" tone="muted">
        Uploading…
      </Text>
    );
  } else if (state.key) {
    status = (
      <View style={styles.status}>
        <Ionicons name="checkmark-circle" size={ds.sizes.iconMd} color={ds.tones.success.ink} />
        <Text variant="bodyStrong" tone="success">
          Uploaded
        </Text>
      </View>
    );
  }

  return (
    <Card padding="lg">
      <Stack gap="sm">
        <Text variant="headline">{label}</Text>
        <Text variant="body" tone="muted">
          {description}
        </Text>

        {refused ? (
          <Banner
            tone="warning"
            title={refused === 'camera' ? 'Camera access is off' : 'Photo access is off'}
            body={
              refused === 'camera'
                ? 'Allow it in Settings to take a photo, or choose one from the gallery.'
                : 'Allow it in Settings to choose a photo, or take one with the camera.'
            }
            action={{ label: 'Open Settings', onPress: () => void Linking.openSettings() }}
          />
        ) : null}
        {state.error && state.localUri ? (
          <Banner
            tone="danger"
            title="Not uploaded"
            body={state.error}
            action={{
              label: 'Try again',
              onPress: () => void upload(state.localUri, state.mime || 'image/jpeg'),
            }}
          />
        ) : null}

        {state.localUri ? (
          <View style={styles.preview}>
            <Image
              source={{ uri: state.localUri }}
              accessibilityIgnoresInvertColors
              style={[styles.image, state.uploading && styles.dim]}
              resizeMode="cover"
            />
            <View style={styles.flex1}>{status}</View>
          </View>
        ) : null}

        <Button
          tone={state.localUri ? 'outline' : 'secondary'}
          icon="camera-outline"
          fullWidth
          disabled={state.uploading}
          accessibilityLabel={`${label}: take a photo`}
          onPress={() => void pick('camera')}
        >
          {state.localUri ? 'Take it again' : 'Take a photo'}
        </Button>
        <Button
          tone="outline"
          icon="images-outline"
          fullWidth
          disabled={state.uploading}
          accessibilityLabel={`${label}: choose from gallery`}
          onPress={() => void pick('library')}
        >
          From gallery
        </Button>
        {missing ? (
          <Text variant="caption" tone="destructive">
            {missing}
          </Text>
        ) : null}
      </Stack>
    </Card>
  );
}

const styles = StyleSheet.create({
  preview: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  image: { width: 96, height: 96, borderRadius: radiusRoles.control },
  dim: { opacity: 0.5 },
  flex1: { flex: 1 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
