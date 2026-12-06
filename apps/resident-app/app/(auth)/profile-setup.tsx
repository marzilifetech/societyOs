import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  BottomSheet,
  Button,
  Card,
  ChipGroup,
  Screen,
  ScreenHeader,
  Skeleton,
  Stack,
  SwitchRow,
  Tappable,
  Text,
  TextField,
  TextLink,
  useDesignSystem,
} from '@marzi/ui-native';

import { api } from '../../src/lib/api';
import { ONBOARDING_LOCATION_PROMPT } from '../../src/lib/features';
import { PRIVACY_POLICY_URL, openWebPage } from '../../src/lib/links';
import { useAuthStore } from '../../src/store/auth.store';
import { phoneError } from '../../src/utils/visitor';

type Flat = { id: string; block: string; floor: number; number: string };
type OnboardResponse = { user?: { name?: string; status?: string } };
type ResidentType = 'OWNER' | 'TENANT';

const RESIDENT_TYPES = [
  { value: 'OWNER', label: 'Owner' },
  { value: 'TENANT', label: 'Tenant' },
];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const flatName = (f: Flat) => `Flat ${f.block}-${f.number}`;
const back = () =>
  router.canGoBack() ? router.back() : router.replace('/(auth)/pending-approval');

/** Search by "B-302", "b302" or "floor 3": one society's flats, filtered here. */
function matches(f: Flat, q: string) {
  const label = `${f.block}-${f.number} floor ${f.floor}`.toLowerCase();
  return label.includes(q) || `${f.block}${f.number}`.toLowerCase().includes(q);
}

/**
 * A new resident's home details, sent to the society office for approval.
 * Every field says what it needs when "Send" is pressed — the button used to
 * grey out without a word, consent most of all — and a flat list that could
 * not load says so instead of opening empty.
 */
export default function ProfileSetupScreen() {
  const ds = useDesignSystem();
  const societyId = useAuthStore((s) => s.societyId);
  const user = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);

  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState('');
  const [flatId, setFlatId] = useState('');
  const [residentType, setResidentType] = useState<ResidentType>('OWNER');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  // Off until the resident turns it on: consent is their own choice (DPDP
  // Act 2023), not a pre-ticked default.
  const [consent, setConsent] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [flatSearch, setFlatSearch] = useState('');
  const [locationOff, setLocationOff] = useState(false);

  useEffect(() => {
    if (!societyId) router.replace('/(auth)/society-select');
  }, [societyId]);

  // Location up front, so responders can find the resident in an SOS rather
  // than asking mid-crisis. Saying no never blocks the sign-up.
  useEffect(() => {
    if (!ONBOARDING_LOCATION_PROMPT) return;
    void (async () => {
      try {
        const existing = await Location.getForegroundPermissionsAsync();
        if (existing.status === 'granted') return;
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') setLocationOff(true);
      } catch (e) {
        // Optional: a phone that cannot answer is treated as "not now".
        console.warn('[profile-setup] location permission', e);
      }
    })();
  }, []);

  const flatsQuery = useQuery<Flat[]>({
    queryKey: ['society-flats', societyId],
    queryFn: () => api.get<Flat[]>(`/societies/${societyId}/flats`),
    enabled: !!societyId,
  });
  const flats = flatsQuery.data;
  const chosen = useMemo(() => flats?.find((f) => f.id === flatId), [flats, flatId]);
  const shown = useMemo(() => {
    const q = flatSearch.trim().toLowerCase();
    return q ? (flats ?? []).filter((f) => matches(f, q)) : (flats ?? []);
  }, [flats, flatSearch]);

  const send = useMutation<OnboardResponse, Error, Record<string, unknown>>({
    mutationFn: (body) => api.post<OnboardResponse>('/residents/onboard', body),
    onSuccess: async (res) => {
      await updateUser({
        name: res.user?.name ?? name.trim(),
        status: res.user?.status ?? 'PENDING',
      });
      router.replace('/(auth)/documents');
    },
  });

  const errors = {
    name: name.trim().length >= 2 ? undefined : 'Enter your full name.',
    email:
      !email.trim() || EMAIL.test(email.trim())
        ? undefined
        : 'Enter an email like name@example.com.',
    flat: flatId ? undefined : 'Choose your flat.',
    phone: phoneError(contactPhone) ?? undefined,
    consent: consent ? undefined : 'Please agree to continue.',
  };
  const shownError = (e?: string) => (showErrors ? e : undefined);

  const submit = () => {
    setShowErrors(true);
    if (Object.values(errors).some(Boolean)) return;
    const optional = (v: string) => v.trim() || undefined;
    send.mutate({
      name: name.trim(),
      email: optional(email),
      flatId,
      type: residentType,
      emergencyContactName: optional(contactName),
      emergencyContactPhone: optional(contactPhone),
      consentAccepted: consent,
    });
  };

  if (!societyId) return null;

  let flatField;
  if (flatsQuery.isPending) {
    flatField = <Skeleton height={ds.sizes.controlHeight} radius={radiusRoles.control} />;
  } else if (flatsQuery.isError && !flats) {
    flatField = (
      <Banner
        tone="warning"
        title="The flats could not be loaded."
        body="Please check your connection."
        action={{ label: 'Try again', onPress: () => void flatsQuery.refetch() }}
      />
    );
  } else {
    const edge = showErrors && errors.flat ? ds.tones.danger.ink : ds.colors['border-strong'];
    flatField = (
      <Tappable
        onPress={() => setPickerOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={
          chosen ? `${flatName(chosen)}, floor ${chosen.floor}. Change` : 'Choose your flat'
        }
        style={[
          styles.flatField,
          {
            minHeight: ds.sizes.controlHeight,
            borderColor: edge,
            backgroundColor: ds.colors.card,
            paddingHorizontal: ds.sizes.cardPadding,
          },
        ]}
      >
        <View style={styles.flex1}>
          {chosen ? (
            <>
              <Text variant="bodyStrong">{flatName(chosen)}</Text>
              <Text variant="caption" tone="muted">
                {`Floor ${chosen.floor}`}
              </Text>
            </>
          ) : (
            <Text variant="body" tone="muted">
              Choose your flat
            </Text>
          )}
        </View>
        <Ionicons name="chevron-down" size={ds.sizes.iconMd} color={ds.colors['primary-ink']} />
      </Tappable>
    );
  }

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Your home details"
          subtitle="The society office uses these to confirm you live here."
          onBack={back}
        />
      }
      footer={
        <Button
          icon="send"
          fullWidth
          loading={send.isPending}
          disabled={send.isPending}
          onPress={submit}
        >
          Send for approval
        </Button>
      }
    >
      {locationOff ? (
        <Banner
          tone="info"
          title="Location is off"
          body="If you ever raise an SOS, your location helps responders reach you. You can turn it on later in your phone’s settings."
        />
      ) : null}

      <TextField
        label="Your full name"
        value={name}
        onChangeText={setName}
        autoComplete="name"
        maxLength={80}
        error={shownError(errors.name)}
      />
      <TextField
        label="Email (optional)"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoComplete="email"
        error={shownError(errors.email)}
      />

      <Stack gap="sm">
        <Text variant="label">You are the</Text>
        <ChipGroup
          accessibilityLabel="You are the"
          options={RESIDENT_TYPES}
          value={[residentType]}
          onChange={(next) => next[0] && setResidentType(next[0] as ResidentType)}
        />
      </Stack>

      <Stack gap="xs">
        <Text variant="label">Your flat</Text>
        {flatField}
        {shownError(errors.flat) && !(flatsQuery.isError && !flats) ? (
          <Text variant="caption" tone="destructive">
            {errors.flat}
          </Text>
        ) : null}
      </Stack>

      <Stack gap="sm">
        <Text variant="headline" accessibilityRole="header">
          Emergency contact (optional)
        </Text>
        <TextField
          label="Their name"
          value={contactName}
          onChangeText={setContactName}
          maxLength={80}
        />
        <TextField
          label="Their mobile number"
          value={contactPhone}
          onChangeText={setContactPhone}
          keyboardType="phone-pad"
          autoComplete="tel"
          prefix="+91"
          error={shownError(errors.phone)}
        />
      </Stack>

      <Card padding="lg">
        <Stack gap="sm">
          <SwitchRow
            label="I agree to Marzi using these details"
            description="Only for resident verification, notices, billing and emergency support."
            value={consent}
            onValueChange={setConsent}
          />
          <TextLink onPress={() => void openWebPage(PRIVACY_POLICY_URL)}>
            Read our privacy policy
          </TextLink>
          {shownError(errors.consent) ? (
            <Text variant="caption" tone="destructive">
              {errors.consent}
            </Text>
          ) : null}
        </Stack>
      </Card>

      {chosen && name.trim() ? (
        <Text variant="body" tone="muted">
          {`${name.trim()} will be linked to ${flatName(chosen)} as ${
            residentType === 'OWNER' ? 'an owner' : 'a tenant'
          }.`}
        </Text>
      ) : null}

      {send.isError ? (
        <Banner
          tone="danger"
          title="Not sent"
          body={`${send.error.message || 'Something went wrong.'} Please try again.`}
        />
      ) : null}

      <BottomSheet
        visible={pickerOpen}
        title="Choose your flat"
        onClose={() => {
          setPickerOpen(false);
          setFlatSearch('');
        }}
      >
        <TextField
          label="Find your flat"
          value={flatSearch}
          onChangeText={setFlatSearch}
          placeholder="A-101 or floor 3"
        />
        <FlatList
          data={shown}
          keyExtractor={(f) => f.id}
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={7}
          keyboardShouldPersistTaps="handled"
          style={styles.list}
          ListEmptyComponent={
            <Text variant="body" tone="muted" style={styles.empty}>
              {`No flats match “${flatSearch.trim()}”`}
            </Text>
          }
          renderItem={({ item: f }) => {
            const selected = f.id === flatId;
            return (
              <Tappable
                onPress={() => {
                  setFlatId(f.id);
                  setPickerOpen(false);
                  setFlatSearch('');
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={`${flatName(f)}, floor ${f.floor}`}
                style={[styles.flatRow, { minHeight: ds.sizes.touchTargetLg }]}
              >
                <Ionicons
                  name={selected ? 'radio-button-on' : 'radio-button-off'}
                  size={ds.sizes.iconMd}
                  color={selected ? ds.colors['primary-ink'] : ds.colors['muted-foreground']}
                />
                <View style={styles.flex1}>
                  <Text variant="bodyStrong">{flatName(f)}</Text>
                  <Text variant="caption" tone="muted">
                    {`Floor ${f.floor}`}
                  </Text>
                </View>
              </Tappable>
            );
          }}
        />
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  flatField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: radiusRoles.control,
  },
  list: { maxHeight: 420 },
  empty: { paddingVertical: 24, textAlign: 'center' },
  flatRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
