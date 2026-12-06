import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  Button,
  Card,
  ChipGroup,
  Screen,
  ScreenHeader,
  SwitchRow,
  Tappable,
  Text,
  TextField,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { api } from '../../src/lib/api';
import { pickImageFromLibrary, uploadViaMedia } from '../../src/lib/photo-upload';

// Labels, as the API takes them. No 'Security': the API files it under
// OTHER, so it came back as "Other".
const ROLES = ['Cook', 'Maid', 'Driver', 'Gardener', 'Other'] as const;
type Role = (typeof ROLES)[number];
const ROLE_OPTIONS = ROLES.map((r) => ({ value: r, label: r }));

const back = () => (router.canGoBack() ? router.back() : router.replace('/domestic-help'));

export default function AddDomesticHelpScreen() {
  const ds = useDesignSystem();
  const toast = useToast();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role | null>(null);
  const [phone, setPhone] = useState('');
  const [gateAccess, setGateAccess] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const pickPhoto = async () => {
    const uri = await pickImageFromLibrary();
    if (!uri) return;
    setPhotoUri(uri);
    setPhotoFailed(false);
    setUploading(true);
    try {
      const { publicUrl, s3Key } = await uploadViaMedia(uri, { visibility: 'public' });
      setPhotoUrl(publicUrl ?? s3Key);
    } catch (err) {
      console.warn('[domestic-help] photo upload failed', err);
      setPhotoUri(null);
      setPhotoUrl(null);
      setPhotoFailed(true);
    } finally {
      setUploading(false);
    }
  };

  const registerHelper = useMutation<unknown, Error, { name: string; role: Role }>({
    mutationFn: (v) =>
      api.post('/domestic-help', {
        name: v.name,
        role: v.role,
        phone: phone.trim(),
        gateAccess,
        photoUrl: photoUrl || undefined,
      }),
    onSuccess: (_res, v) => {
      void qc.invalidateQueries({ queryKey: ['domestic-help'] });
      toast.show({ tone: 'success', message: `${v.name} is registered.` });
      back();
    },
  });

  const errors = {
    name: name.trim() ? undefined : 'Enter their name.',
    role: role ? undefined : 'Choose what they do.',
  };

  const submit = () => {
    setShowErrors(true);
    if (errors.name || !role) return;
    registerHelper.mutate({ name: name.trim(), role });
  };

  let photoCaption = 'Add a photo';
  if (uploading) photoCaption = 'Uploading…';
  else if (photoUri) photoCaption = 'Change photo';

  return (
    <Screen
      header={<ScreenHeader variant="large" title="Add a helper" onBack={back} />}
      footer={
        <Button
          fullWidth
          loading={registerHelper.isPending}
          disabled={registerHelper.isPending || uploading}
          onPress={submit}
        >
          Register helper
        </Button>
      }
    >
      <View style={styles.center}>
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={`${photoCaption} of them`}
          onPress={() => void pickPhoto()}
          disabled={uploading}
          style={[
            styles.photo,
            { backgroundColor: ds.colors['band-subtle'], borderColor: ds.colors['card-border'] },
          ]}
        >
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={styles.photoImage} />
          ) : (
            <Ionicons name="camera-outline" size={32} color={ds.colors['primary-ink']} />
          )}
        </Tappable>
        <Text variant="caption" tone="muted">
          {photoCaption} (optional)
        </Text>
      </View>
      {photoFailed ? (
        <Banner
          tone="warning"
          title="The photo did not upload"
          body="You can register without one, or tap the camera to try again."
        />
      ) : null}

      <TextField
        label="Full name"
        value={name}
        onChangeText={setName}
        placeholder="e.g. Lakshmi Devi"
        autoComplete="name"
        error={showErrors ? errors.name : undefined}
      />

      <View style={styles.gap}>
        <Text variant="label">What they do</Text>
        <ChipGroup
          accessibilityLabel="What they do"
          options={ROLE_OPTIONS}
          value={role ? [role] : []}
          onChange={(next) => setRole(next[0] ?? null)}
        />
        {showErrors && errors.role ? (
          <Text
            variant="caption"
            style={{ color: ds.tones.danger.ink }}
            accessibilityLiveRegion="polite"
          >
            {errors.role}
          </Text>
        ) : null}
      </View>

      <TextField
        label="Phone (optional)"
        value={phone}
        onChangeText={setPhone}
        placeholder="+91 98765 43210"
        keyboardType="phone-pad"
      />

      <Card padding="none">
        <SwitchRow
          label="Gate access"
          description="Let them in with a gate QR scan."
          value={gateAccess}
          onValueChange={setGateAccess}
        />
      </Card>

      {registerHelper.isError ? (
        <Banner
          tone="danger"
          title="Not registered"
          body={`${registerHelper.error.message || 'Something went wrong.'} Please try again.`}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: 6 },
  gap: { gap: 8 },
  photo: {
    width: 96,
    height: 96,
    borderRadius: radiusRoles.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photoImage: { width: 96, height: 96 },
});
