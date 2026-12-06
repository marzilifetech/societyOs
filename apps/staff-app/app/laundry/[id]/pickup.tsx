import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  Button,
  Card,
  Tappable,
  Text,
  TextField,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { flatLabel, type ResidentBrief } from '@societyos/api-client';
import { swallow } from '@societyos/mobile-core';

import { QueryScreen } from '../../../src/components/QueryScreen';
import { StepHeading, TaskActionFrame } from '../../../src/components/task/TaskActionFrame';
import { api } from '../../../src/lib/api';
import { ensurePermission } from '../../../src/lib/permissions';
import { uploadMediaAndGetKey } from '../../../src/lib/photo-upload';
import { compressImage } from '../../../src/lib/upload';

/**
 * GET /laundry/:id includes the resident with `user` and `flat` objects. The
 * screen read `resident.name` (never sent) and rendered `resident.flat`, an
 * object, straight into <Text>, which crashes React Native.
 */
type LaundryBooking = {
  id: string;
  garmentCount?: number | null;
  itemsDescription?: string | null;
  specialInstructions?: string | null;
  resident?: ResidentBrief | null;
};

/** The server takes a whole number from 1 to 500 (MarkPickedUpDto). */
function countError(raw: string): string | null {
  if (!raw.trim()) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 500 ? null : 'Enter a whole number from 1 to 500.';
}

export default function LaundryPickupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery({
    queryKey: ['laundry', id],
    queryFn: () => api.get<LaundryBooking>(`/laundry/${encodeURIComponent(id)}`),
    enabled: !!id,
  });

  return (
    <QueryScreen query={query} title="Laundry pickup">
      {(booking) => <Pickup id={id} booking={booking} />}
    </QueryScreen>
  );
}

function Pickup({ id, booking }: { id: string; booking: LaundryBooking }) {
  const ds = useDesignSystem();
  const toast = useToast();
  const qc = useQueryClient();
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [garmentCount, setGarmentCount] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);
  const release = () => {
    submitting.current = false;
    setBusy(false);
  };

  const needsConfirm = !!booking.specialInstructions && !confirmed;
  const badCount = countError(garmentCount);

  let hint: string | null = null;
  if (!garmentCount.trim()) hint = 'Enter how many garments you received.';
  else if (!photo) hint = 'Take a photo of the items first.';
  else if (needsConfirm) hint = 'Confirm you have read the special instructions.';
  const ready = !hint && !badCount;

  const takePhoto = async () => {
    setPhotoError(null);
    const perm = await ensurePermission('camera', {
      blockedMessage: 'A photo of the items is needed to log a laundry pickup.',
    });
    if (!perm.granted) return;
    try {
      const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 });
      const uri = result.canceled ? undefined : result.assets?.[0]?.uri;
      if (uri) setPhoto(await compressImage(uri, { maxWidth: 1200 }));
    } catch (e: unknown) {
      setPhotoError(e instanceof Error && e.message ? e.message : 'Please try again.');
    }
  };

  const handlePickup = async () => {
    if (submitting.current || !ready || !photo) return;
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const photoUrl = await uploadMediaAndGetKey(photo, {
        contentType: 'image/jpeg',
        filename: `laundry-${id}-${Date.now()}.jpg`,
      });
      await api.patch(`/laundry/${encodeURIComponent(id)}/pickup`, {
        photoUrl,
        garmentCount: Number(garmentCount),
      });
      void swallow(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
      void qc.invalidateQueries({ queryKey: ['laundry'] });
      toast.show({ message: 'Laundry marked as picked up', tone: 'success' });
      router.back();
    } catch (e: unknown) {
      setError(e instanceof Error && e.message ? e.message : 'Please try again.');
    } finally {
      release();
    }
  };

  const flat = flatLabel(booking.resident?.flat);

  return (
    <TaskActionFrame
      testID="staff-laundry-pickup"
      title="Laundry pickup"
      action={{
        label: 'Mark picked up',
        icon: 'checkmark-done',
        onPress: () => void handlePickup(),
        disabled: busy || !ready,
        loading: busy,
      }}
      error={error ? { title: 'Couldn’t log the pickup', body: error } : null}
      hint={hint}
    >
      <Card padding="lg">
        <View style={styles.gap}>
          <Text variant="overline" tone="muted">
            Resident
          </Text>
          <Text variant="bodyStrong">
            {booking.resident?.user?.name ?? 'Resident'}
            {flat ? ` · Flat ${flat}` : ''}
          </Text>
          {booking.itemsDescription ? <Text variant="body">{booking.itemsDescription}</Text> : null}
          <Text variant="caption" tone="muted">
            Expected count: {booking.garmentCount ?? 'not given'}
          </Text>
        </View>
      </Card>

      {booking.specialInstructions ? (
        <Card variant="tinted" tint="warning" padding="lg">
          <View style={styles.gap}>
            <Text variant="overline" style={{ color: ds.tones.warning.ink }}>
              Special instructions
            </Text>
            <Text variant="body">{booking.specialInstructions}</Text>
            <Tappable
              onPress={() => setConfirmed((v) => !v)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: confirmed }}
              accessibilityLabel="I have read the special instructions"
              style={styles.check}
            >
              <Ionicons
                name={confirmed ? 'checkbox' : 'square-outline'}
                size={26}
                color={confirmed ? ds.colors['primary-ink'] : ds.colors['border-strong']}
              />
              <Text variant="body" style={styles.flex1}>
                I have read the special instructions
              </Text>
            </Tappable>
          </View>
        </Card>
      ) : null}

      <Card padding="lg">
        <TextField
          label="Garments received"
          value={garmentCount}
          onChangeText={setGarmentCount}
          keyboardType="number-pad"
          maxLength={3}
          placeholder={booking.garmentCount ? String(booking.garmentCount) : undefined}
          hint={booking.garmentCount ? `The resident said ${booking.garmentCount}.` : undefined}
          error={badCount ?? undefined}
        />
      </Card>

      <Card padding="lg">
        <StepHeading title="Photo of the items" detail="Required" />
        {photoError ? <Banner tone="danger" title="Camera unavailable" body={photoError} /> : null}
        {photo ? (
          <View style={styles.gap}>
            <Image
              source={{ uri: photo }}
              style={styles.photo}
              resizeMode="cover"
              accessibilityLabel="Photo of the received items"
            />
            <Button tone="outline" icon="camera" disabled={busy} onPress={() => void takePhoto()}>
              Retake photo
            </Button>
          </View>
        ) : (
          <Tappable
            onPress={() => void takePhoto()}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Take a photo of the items"
            style={[styles.empty, { borderColor: ds.colors['border-strong'] }]}
          >
            <Ionicons name="camera-outline" size={36} color={ds.colors['primary-ink']} />
            <Text variant="bodyStrong" tone="muted">
              Take a photo
            </Text>
          </Tappable>
        )}
      </Card>
    </TaskActionFrame>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  gap: { gap: 8 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  photo: { width: '100%', aspectRatio: 16 / 9, borderRadius: radiusRoles.control },
  empty: {
    alignItems: 'center',
    gap: 8,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: radiusRoles.control,
    paddingVertical: 40,
  },
});
