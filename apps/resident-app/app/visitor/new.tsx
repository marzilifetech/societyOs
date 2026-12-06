import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import {
  BottomSheet,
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

import { DateField } from '../../src/components/common/DateField';
import { api } from '../../src/lib/api';
import { uploadViaMedia } from '../../src/lib/photo-upload';
import { FREQUENCY_PRESETS, type Day } from '../../src/lib/visitorConfig';
import {
  WEEK,
  inviteError,
  invitePayload,
  phoneError,
  presetFor,
  type InviteForm,
} from '../../src/utils/visitor';

type CreateVisitorResponse = { id: string; qrToken: string };
type Photo = { uri: string; type?: string; name?: string };

const DAY_OPTIONS = WEEK.map((d) => ({ value: d, label: d }));
const PRESET_OPTIONS = FREQUENCY_PRESETS.map((p) => ({ value: p.label, label: p.label }));
const PHOTO_W = 96;
const PHOTO_H = 120;

async function uploadPhoto(photo: Photo): Promise<string> {
  const { publicUrl, s3Key } = await uploadViaMedia(photo.uri, {
    contentType: photo.type,
    filename: photo.name,
    visibility: 'public',
  });
  return publicUrl ?? s3Key;
}

/** Optional, so the guard can match a face to the pass. */
function PhotoPicker({
  photo,
  onPick,
  onRemove,
}: {
  photo: Photo | null;
  onPick: () => void;
  onRemove: () => void;
}) {
  const ds = useDesignSystem();
  if (photo) {
    return (
      <View style={[styles.photoRow, { gap: ds.sizes.cardPadding }]}>
        <Image
          source={{ uri: photo.uri }}
          style={[styles.photo, { backgroundColor: ds.colors.band }]}
          resizeMode="cover"
          accessibilityLabel="Your visitor's photo"
        />
        <View style={[styles.grow, { gap: ds.sizes.cardPadding / 2 }]}>
          <Button size="sm" tone="outline" onPress={onPick}>
            Change photo
          </Button>
          <Button size="sm" tone="ghost" onPress={onRemove}>
            Remove photo
          </Button>
        </View>
      </View>
    );
  }
  return (
    <Tappable
      onPress={onPick}
      accessibilityRole="button"
      accessibilityLabel="Add a photo of your visitor"
      style={[
        styles.addPhoto,
        {
          minHeight: PHOTO_H,
          borderColor: ds.colors['border-strong'],
          backgroundColor: ds.colors.card,
        },
      ]}
    >
      <Ionicons
        name="camera-outline"
        size={ds.sizes.iconLg}
        color={ds.colors['primary-ink']}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
      <Text variant="bodyStrong" tone="primary">
        Add a photo
      </Text>
      <Text variant="caption" tone="muted">
        Take one now or choose from your gallery
      </Text>
    </Tappable>
  );
}

/**
 * Invite a guest: they get a gate pass code to show security. A repeating pass
 * suits a cook, driver or tutor who comes on set days.
 */
export default function NewVisitorScreen() {
  const ds = useDesignSystem();
  const toast = useToast();
  const qc = useQueryClient();
  const [form, setForm] = useState<InviteForm>({ name: '', phone: '', purpose: '', vehicleNo: '' });
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [choosingPhoto, setChoosingPhoto] = useState(false);
  const [isRecurring, setIsRecurring] = useState(false);
  const [days, setDays] = useState<Day[]>([]);
  const [until, setUntil] = useState('');

  const repeat = { isRecurring, days, until };
  const error = inviteError(form, repeat);
  const set = (key: keyof InviteForm) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const pickPhoto = async (useCamera: boolean) => {
    setChoosingPhoto(false);
    const permission = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permission.status !== 'granted') {
      toast.show({
        tone: 'warning',
        message: useCamera
          ? 'Allow camera access in Settings to take a photo.'
          : 'Allow photo access in Settings to choose a photo.',
      });
      return;
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 0.7,
    };
    const result = useCamera
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled) return;
    const [asset] = result.assets;
    setPhoto({ uri: asset.uri, type: asset.mimeType, name: asset.fileName ?? undefined });
  };

  const create = useMutation<CreateVisitorResponse, Error, InviteForm>({
    mutationFn: async (data) => {
      const body = invitePayload(data, repeat);
      if (photo) body.photoUrl = await uploadPhoto(photo);
      return api.post<CreateVisitorResponse>('/visitors', body);
    },
    onSuccess: (data, sent) => {
      void qc.invalidateQueries({ queryKey: ['my-visitors'] });
      toast.show({ tone: 'success', message: `Gate pass ready for ${sent.name.trim()}.` });
      router.replace({ pathname: '/visitor/[id]', params: { id: data.id } });
    },
    onError: (err) =>
      toast.show({
        tone: 'danger',
        message: err.message || 'The pass was not made. Please try again.',
      }),
  });

  const submit = () => {
    if (error || create.isPending) return;
    create.mutate({ ...form, name: form.name.trim() });
  };

  const footer = (
    <>
      <Button size="lg" onPress={submit} disabled={!!error} loading={create.isPending}>
        Create gate pass
      </Button>
      {error ? (
        <Text variant="caption" tone="muted" style={styles.center}>
          {error}
        </Text>
      ) : null}
    </>
  );

  return (
    <Screen
      header={
        <ScreenHeader
          variant="compact"
          title="Invite a visitor"
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/visitors'))}
        />
      }
      footer={footer}
    >
      <Text variant="body" tone="muted">
        They get a gate pass code to show security. A one-time pass works for 24 hours.
      </Text>

      <TextField
        label="Name"
        value={form.name}
        onChangeText={set('name')}
        placeholder="e.g. Rajan Mehta"
        maxLength={80}
      />
      <TextField
        label="Phone (optional)"
        value={form.phone}
        onChangeText={set('phone')}
        onBlur={() => setPhoneTouched(true)}
        error={phoneTouched ? (phoneError(form.phone) ?? undefined) : undefined}
        hint="The guard can call them if needed."
        placeholder="e.g. 98765 43210"
        keyboardType="phone-pad"
        maxLength={16}
      />
      <TextField
        label="Purpose (optional)"
        value={form.purpose}
        onChangeText={set('purpose')}
        placeholder="e.g. Dinner, plumber, tuition"
        maxLength={120}
      />
      <TextField
        label="Vehicle number (optional)"
        value={form.vehicleNo}
        onChangeText={(v) => set('vehicleNo')(v.toUpperCase())}
        placeholder="e.g. MH 01 AB 1234"
        maxLength={16}
      />

      <View style={styles.field}>
        <Text variant="label">Photo (optional)</Text>
        <PhotoPicker
          photo={photo}
          onPick={() => setChoosingPhoto(true)}
          onRemove={() => setPhoto(null)}
        />
      </View>

      <Card padding="none" variant="flat">
        <SwitchRow
          label="Repeat on set days"
          description="For a cook, driver or tutor who comes regularly."
          value={isRecurring}
          onValueChange={setIsRecurring}
        />
      </Card>

      {isRecurring ? (
        <Card padding="lg" variant="flat">
          <View style={{ gap: ds.sizes.sectionGap }}>
            <View style={styles.group}>
              <Text variant="label">How often</Text>
              <ChipGroup
                accessibilityLabel="How often"
                options={PRESET_OPTIONS}
                value={[presetFor(days) ?? ''].filter(Boolean)}
                onChange={([label]) =>
                  setDays(FREQUENCY_PRESETS.find((p) => p.label === label)?.days ?? [])
                }
              />
            </View>
            <View style={styles.group}>
              <Text variant="label">Days</Text>
              <ChipGroup
                multiple
                accessibilityLabel="Days they come"
                options={DAY_OPTIONS}
                value={days}
                onChange={setDays}
              />
            </View>
            <DateField
              label="Last day (optional)"
              value={until}
              onChange={(iso) => setUntil(iso.slice(0, 10))}
              mode="date"
              minimumDate={new Date()}
            />
            <Text variant="caption" tone="muted">
              {until
                ? 'The pass stops working after this day.'
                : 'Without one, the pass lasts 90 days.'}
            </Text>
          </View>
        </Card>
      ) : null}

      <BottomSheet
        visible={choosingPhoto}
        title="Add a photo"
        onClose={() => setChoosingPhoto(false)}
        closeLabel="Cancel"
      >
        <Button tone="secondary" onPress={() => void pickPhoto(true)}>
          Take a photo
        </Button>
        <Button tone="outline" onPress={() => void pickPhoto(false)}>
          Choose from gallery
        </Button>
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  photoRow: { flexDirection: 'row', alignItems: 'center' },
  photo: { width: PHOTO_W, height: PHOTO_H, borderRadius: 12 },
  grow: { flex: 1 },
  addPhoto: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    gap: 6,
  },
  field: { gap: 6 },
  group: { gap: 8 },
  center: { textAlign: 'center' },
});
