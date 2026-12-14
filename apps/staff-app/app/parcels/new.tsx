import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Banner,
  Button,
  ChipGroup,
  Text,
  TextField,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { unwrapApiEnvelope } from '@societyos/api-client';

import {
  FlatField,
  FlatPickerSheet,
  type FlatRow,
} from '../../src/components/gate/FlatPickerSheet';
import { GatePhotoField } from '../../src/components/gate/GatePhotoField';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { useGatePhoto } from '../../src/hooks/useGatePhoto';
import { api } from '../../src/lib/api';

/** The couriers that bring parcels (not food), most common first; anything else is "Other". */
const COURIERS = [
  'Amazon',
  'Flipkart',
  'Meesho',
  'Myntra',
  'BlueDart',
  'Delhivery',
  'DTDC',
  'India Post',
  'Other',
] as const;
type Courier = (typeof COURIERS)[number];

const errorText = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

/**
 * Log a parcel left at the gate: which flat, which courier, a photo of the
 * label. The resident gets a push; the parcel waits in Parcels → Pending
 * until it is handed over.
 */
export default function NewParcelScreen() {
  const ds = useDesignSystem();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const qc = useQueryClient();

  const [flat, setFlat] = useState<FlatRow | null>(null);
  const [pickingFlat, setPickingFlat] = useState(false);
  const [courier, setCourier] = useState<Courier | null>(null);
  const [otherCourier, setOtherCourier] = useState('');
  const [tracking, setTracking] = useState('');
  const photo = useGatePhoto({
    blockedMessage: 'A photo of the parcel is required before it can be logged at the gate.',
    filenamePrefix: 'parcel',
  });

  const courierName = courier === 'Other' ? otherCourier.trim() : (courier ?? '');

  const missing: string[] = [];
  if (!flat?.primaryResidentId) missing.push(flat ? 'a flat with a resident' : 'flat');
  if (!courier) missing.push('courier');
  if (courier === 'Other' && !otherCourier.trim()) missing.push('courier name');
  if (!photo.uploadedUrl) missing.push('photo');

  const log = useMutation({
    mutationFn: async () => {
      const raw = await api.post<object>('/packages', {
        residentId: flat?.primaryResidentId,
        courierName,
        trackingNumber: tracking.trim() || undefined,
        photoUrl: photo.uploadedUrl,
      });
      return unwrapApiEnvelope<{ id: string }>(raw);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['staff-parcels'] });
      toast.show({
        message: `Parcel logged for Flat ${flat?.block}-${flat?.number}`,
        tone: 'success',
      });
      router.back();
    },
  });

  const canSubmit = missing.length === 0 && !log.isPending && !photo.busy;

  return (
    <SafeAreaView
      testID="staff-new-parcel"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title="Log parcel" subtitle="Left at the gate for a resident" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.fill}
      >
        <ScrollView
          contentContainerStyle={{
            padding: ds.sizes.screenPadding,
            gap: ds.sizes.sectionGap * 1.5,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Section title="1. Which flat?">
            <FlatField flat={flat} onPress={() => setPickingFlat(true)} />
          </Section>

          <Section title="2. Which courier?">
            <ChipGroup<Courier>
              accessibilityLabel="Courier"
              options={COURIERS.map((c) => ({ value: c, label: c }))}
              value={courier ? [courier] : []}
              onChange={(picked) => {
                if (picked[0]) setCourier(picked[0]);
              }}
            />
            {courier === 'Other' ? (
              <TextField
                label="Courier name"
                value={otherCourier}
                onChangeText={setOtherCourier}
                placeholder="Type the courier name"
                maxLength={80}
              />
            ) : null}
            <TextField
              label="Tracking number (optional)"
              value={tracking}
              onChangeText={setTracking}
              placeholder="From the label"
              maxLength={64}
            />
          </Section>

          <Section title="3. Photo of the parcel (required)">
            <GatePhotoField photo={photo} />
          </Section>
        </ScrollView>

        <View
          style={[
            styles.footer,
            {
              backgroundColor: ds.colors.card,
              borderTopColor: ds.colors.border,
              paddingHorizontal: ds.sizes.screenPadding,
              paddingBottom: insets.bottom + 12,
            },
          ]}
        >
          {log.isError ? (
            <Banner
              tone="danger"
              title="Parcel not logged"
              body={errorText(log.error, 'Please try again.')}
            />
          ) : null}
          <Button
            size="lg"
            fullWidth
            icon="cube-outline"
            disabled={!canSubmit}
            loading={log.isPending}
            onPress={() => log.mutate()}
          >
            Log parcel
          </Button>
          {missing.length > 0 ? (
            <Text variant="caption" tone="muted" style={styles.centredText}>
              Still needed: {missing.join(', ')}
            </Text>
          ) : null}
        </View>
      </KeyboardAvoidingView>

      <FlatPickerSheet
        visible={pickingFlat}
        onClose={() => setPickingFlat(false)}
        selectedFlatId={flat?.flatId}
        onPick={setFlat}
      />
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.gap}>
      <Text variant="headline" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gap: { gap: 12 },
  centredText: { textAlign: 'center' },
  footer: { borderTopWidth: 1, paddingTop: 12, gap: 8 },
});
