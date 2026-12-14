import { Ionicons } from '@expo/vector-icons';
import { useQuery, useMutation } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Badge,
  Banner,
  BottomSheet,
  Button,
  ChipGroup,
  Divider,
  Skeleton,
  Tappable,
  Text,
  TextField,
  TextLink,
  useDesignSystem,
} from '@marzi/ui-native';

import { unwrapApiEnvelope } from '@societyos/api-client';

import { AppHeader } from '../../src/components/ui/AppHeader';
import { DELIVERY_PARTNERS } from '../../src/constants/delivery-partners';
import { api } from '../../src/lib/api';
import { ensurePermission } from '../../src/lib/permissions';
import { uploadViaMedia } from '../../src/lib/photo-upload';
import { compressImage } from '../../src/lib/upload';
import { isPlausiblePlate, normalisePlate } from '../../src/lib/vehicle-plate';

type FlatRow = {
  flatId: string;
  block: string;
  number: string;
  primaryResidentId: string | null;
  primaryResidentName: string | null;
};

type ResidentLookup = {
  residentId: string;
  flatId: string;
  block: string;
  number: string;
  name: string | null;
};

type VisitorLookup = {
  name: string;
  photoUrl: string | null;
  type: 'GUEST' | 'DELIVERY';
  deliveryPartner: string | null;
};

/**
 * What the guard picks. The server stores CAB, SERVICE and DAILY_HELP as a
 * GUEST with the kind leading the purpose ("Cab · Uber"), so `purpose` carries
 * each kind's own answer: the cab company, the service, the role.
 */
type VisitKind = 'GUEST' | 'DELIVERY' | 'CAB' | 'SERVICE' | 'DAILY_HELP';

const KINDS: { value: VisitKind; label: string }[] = [
  { value: 'GUEST', label: 'Guest' },
  { value: 'DELIVERY', label: 'Delivery' },
  { value: 'CAB', label: 'Cab' },
  { value: 'SERVICE', label: 'Service' },
  { value: 'DAILY_HELP', label: 'Daily help' },
];

const PARTNERS = [...DELIVERY_PARTNERS, 'Other'];
const PHOTO_HEIGHT = 200;

const errorText = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

/**
 * Staff "+ Add Entry" form.
 *
 * Primary path: flat picker → kind of visit → photo → submit.
 * Fallback path: resident phone → auto-resolves flat.
 *
 * All form state lives in useState; nothing is persisted across navigations
 * (a guard who backs out of this screen mid-entry is restarting fresh —
 * the assumption is they were interrupted by something else at the gate
 * and want a clean slate when they come back). On successful submit we
 * route to /entry/awaiting/[visitId] which polls until the resident decides.
 *
 * Every failure is shown on the form, beside what failed: a modal alert at
 * the gate has to be dismissed before the guard can try again.
 */
export default function AddEntryScreen() {
  const ds = useDesignSystem();
  const insets = useSafeAreaInsets();

  // ── Form state ─────────────────────────────────────────────────────────
  const [selectedFlat, setSelectedFlat] = useState<FlatRow | null>(null);
  const [residentId, setResidentId] = useState<string | null>(null);
  const [residentPhone, setResidentPhone] = useState('');
  const [visitorName, setVisitorName] = useState('');
  const [visitorPhone, setVisitorPhone] = useState('');
  const [purpose, setPurpose] = useState('');
  const [kind, setKind] = useState<VisitKind>('GUEST');
  const [cabCompany, setCabCompany] = useState('');
  const [vehicleNo, setVehicleNo] = useState('');
  const [service, setService] = useState('');
  const [role, setRole] = useState('');
  const [partner, setPartner] = useState<string>('');
  const [otherPartner, setOtherPartner] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoUploadedUrl, setPhotoUploadedUrl] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<{ title: string; body: string } | null>(null);

  // ── UI state ───────────────────────────────────────────────────────────
  const [flatPickerOpen, setFlatPickerOpen] = useState(false);
  const [flatSearch, setFlatSearch] = useState('');
  const [partnerPickerOpen, setPartnerPickerOpen] = useState(false);

  // ── Backend queries ────────────────────────────────────────────────────
  const { data: flats = [], isLoading: flatsLoading } = useQuery({
    queryKey: ['staff-flats'],
    queryFn: async () => {
      const raw = await api.get<object>('/staff/flats');
      return unwrapApiEnvelope<FlatRow[]>(raw);
    },
    staleTime: 5 * 60_000,
  });

  // Resident phone -> resident + flat. Manual trigger via mutation rather
  // than a useQuery key so we can debounce/blur explicitly.
  const lookupResidentPhone = useMutation({
    mutationFn: async (phone: string) => {
      const raw = await api.get<object>(
        `/staff/residents/lookup?phone=${encodeURIComponent(phone)}`,
      );
      return unwrapApiEnvelope<ResidentLookup>(raw);
    },
    onSuccess: (data) => {
      const matching = flats.find((f) => f.flatId === data.flatId);
      // Flat is present in DB but the list hasn't refreshed — accept the
      // lookup anyway so submit still works.
      setSelectedFlat(
        matching ?? {
          flatId: data.flatId,
          block: data.block,
          number: data.number,
          primaryResidentId: data.residentId,
          primaryResidentName: data.name,
        },
      );
      setResidentId(data.residentId);
    },
  });

  // Visitor phone -> last-known name + photo. Best-effort pre-fill; a miss is
  // normal for a new visitor, so its error is never shown.
  const lookupVisitorPhone = useMutation({
    mutationFn: async (phone: string) => {
      const raw = await api.get<object>(
        `/staff/visitors/lookup?phone=${encodeURIComponent(phone)}`,
      );
      return unwrapApiEnvelope<VisitorLookup>(raw);
    },
    onSuccess: (data) => {
      if (!visitorName && data.name) setVisitorName(data.name);
      if (data.type === 'DELIVERY' && kind === 'GUEST') setKind('DELIVERY');
      if (data.deliveryPartner && !partner) setPartner(data.deliveryPartner);
    },
  });

  const filteredFlats = useMemo(() => {
    const q = flatSearch.trim().toLowerCase();
    if (!q) return flats;
    return flats.filter((f) => {
      const label = `${f.block}-${f.number} ${f.primaryResidentName ?? ''}`.toLowerCase();
      return label.includes(q);
    });
  }, [flats, flatSearch]);

  // ── Submit ─────────────────────────────────────────────────────────────
  const createEntry = useMutation({
    mutationFn: async () => {
      if (!residentId) throw new Error('Pick a flat or look up by phone first');
      if (!visitorName.trim()) throw new Error('Visitor name is required');
      if (!photoUploadedUrl) throw new Error('Take a photo before submitting');
      let finalPartner: string | undefined;
      let finalPurpose = purpose.trim() || undefined;
      const plate = normalisePlate(vehicleNo);
      if (kind === 'CAB') {
        if (!isPlausiblePlate(plate)) throw new Error('Type the cab’s vehicle number');
        finalPurpose = cabCompany.trim() || undefined;
      }
      if (kind === 'SERVICE') {
        if (!service.trim()) throw new Error('Say what the service is');
        finalPurpose = service.trim();
      }
      if (kind === 'DAILY_HELP') {
        if (!role.trim()) throw new Error('Say what their role is');
        finalPurpose = role.trim();
      }
      if (kind === 'DELIVERY') {
        if (!partner) throw new Error('Pick a delivery partner');
        if (partner === 'Other' && !otherPartner.trim()) throw new Error('Type the courier name');
        finalPartner = partner === 'Other' ? `Other: ${otherPartner.trim()}` : partner;
      }
      const raw = await api.post<object>('/visitors/at-gate', {
        residentId,
        name: visitorName.trim(),
        phone: visitorPhone.trim() || undefined,
        purpose: finalPurpose,
        type: kind === 'DELIVERY' ? 'DELIVERY' : 'GUEST',
        deliveryPartner: finalPartner,
        photoUrl: photoUploadedUrl,
        entryKind: kind === 'CAB' || kind === 'SERVICE' || kind === 'DAILY_HELP' ? kind : undefined,
        vehicleNo: kind === 'CAB' ? plate : undefined,
      });
      return unwrapApiEnvelope<{ id: string }>(raw);
    },
    onSuccess: (visit) => {
      router.replace(`/entry/awaiting/${visit.id}` as never);
    },
  });

  // ── Photo capture ──────────────────────────────────────────────────────
  const takePhoto = async () => {
    if (photoBusy) return;
    setPhotoError(null);
    // Told the user to "Open Settings → Permissions → Camera" and then left
    // them to find it. ensurePermission takes them there, and knows the
    // difference between a refusal it can re-ask and one only settings can fix
    // (re-requesting the latter shows nothing at all on Android 13+).
    const perm = await ensurePermission('camera', {
      blockedMessage:
        'A photo of the visitor is required before an entry can be logged at the gate.',
    });
    if (!perm.granted) return;
    let shot: string | undefined;
    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.7,
        allowsEditing: false,
        exif: false,
      });
      shot = result.canceled ? undefined : result.assets?.[0]?.uri;
    } catch (err: unknown) {
      setPhotoError({ title: 'Camera unavailable', body: errorText(err, 'Please try again.') });
      return;
    }
    if (!shot) return;
    // A visitor photo at full camera resolution was ~3 MB over mobile data
    // while the visitor waited at the gate; 1024px is plenty to recognise a face.
    const uri = await compressImage(shot, { maxWidth: 1024, quality: 0.7 });
    setPhotoUri(uri);
    setPhotoUploadedUrl(null);
    setPhotoBusy(true);
    try {
      const uploaded = await uploadViaMedia(uri, {
        contentType: 'image/jpeg',
        visibility: 'public',
        filename: `entry-${Date.now()}.jpg`,
      });
      if (!uploaded.publicUrl) {
        throw new Error('Upload did not return a URL');
      }
      setPhotoUploadedUrl(uploaded.publicUrl);
    } catch (err: unknown) {
      setPhotoError({
        title: 'Photo upload failed',
        body: errorText(err, 'Take the photo again.'),
      });
      setPhotoUri(null);
    } finally {
      setPhotoBusy(false);
    }
  };

  const closeFlatPicker = () => {
    setFlatPickerOpen(false);
    setFlatSearch('');
  };

  // ── Render ────────────────────────────────────────────────────────────
  const missing: string[] = [];
  if (!residentId) missing.push(selectedFlat ? 'a flat with a resident' : 'flat');
  if (!visitorName.trim()) missing.push('visitor name');
  if (kind === 'DELIVERY' && !partner) missing.push('delivery partner');
  if (kind === 'DELIVERY' && partner === 'Other' && !otherPartner.trim()) {
    missing.push('courier name');
  }
  if (kind === 'CAB' && !isPlausiblePlate(normalisePlate(vehicleNo))) {
    missing.push('vehicle number');
  }
  if (kind === 'SERVICE' && !service.trim()) missing.push('what service');
  if (kind === 'DAILY_HELP' && !role.trim()) missing.push('their role');
  if (!photoUploadedUrl) missing.push('photo');
  const canSubmit = missing.length === 0 && !createEntry.isPending;

  const fieldBox = {
    backgroundColor: ds.colors.card,
    borderColor: ds.colors.input,
    minHeight: ds.sizes.controlHeight + 8,
  };
  const partnerLabel = partner === 'Other' ? 'Other' : partner;

  return (
    <SafeAreaView
      testID="staff-add-entry"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <AppHeader title="Add Entry" subtitle="A visitor at the gate" />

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
          {/* Section 1 — flat picker */}
          <Section title="1. Which flat?">
            <Tappable
              onPress={() => setFlatPickerOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Pick a flat"
              accessibilityValue={
                selectedFlat
                  ? { text: `Flat ${selectedFlat.block}-${selectedFlat.number}` }
                  : undefined
              }
              style={[styles.picker, fieldBox]}
            >
              <Ionicons name="home" size={20} color={ds.colors['primary-ink']} />
              <View style={styles.flex1}>
                {selectedFlat ? (
                  <>
                    <Text variant="bodyStrong">
                      Flat {selectedFlat.block}-{selectedFlat.number}
                    </Text>
                    <Text variant="caption" tone="muted">
                      {selectedFlat.primaryResidentName ?? 'No resident assigned'}
                    </Text>
                  </>
                ) : (
                  <Text variant="body" tone="muted">
                    Search by flat number or resident name
                  </Text>
                )}
              </View>
              <Ionicons name="chevron-down" size={18} color={ds.colors['muted-foreground']} />
            </Tappable>

            <TextField
              label="Resident’s phone"
              value={residentPhone}
              onChangeText={setResidentPhone}
              onBlur={() => {
                const trimmed = residentPhone.trim();
                if (trimmed.length >= 4) lookupResidentPhone.mutate(trimmed);
              }}
              placeholder="98765 43210"
              keyboardType="phone-pad"
              hint={
                lookupResidentPhone.isPending
                  ? 'Looking up the resident…'
                  : 'Don’t know the flat? Their phone finds it.'
              }
              error={
                lookupResidentPhone.isError
                  ? errorText(lookupResidentPhone.error, 'No resident with that phone.')
                  : undefined
              }
            />
          </Section>

          {/* Section 2 — visitor identity */}
          <Section title="2. Who’s here?">
            <TextField
              label="Visitor name"
              value={visitorName}
              onChangeText={setVisitorName}
              placeholder="Full name"
            />
            <TextField
              label="Visitor phone (optional)"
              value={visitorPhone}
              onChangeText={setVisitorPhone}
              onBlur={() => {
                const trimmed = visitorPhone.trim();
                if (trimmed.length >= 4) lookupVisitorPhone.mutate(trimmed);
              }}
              placeholder="98765 43210"
              keyboardType="phone-pad"
              hint={lookupVisitorPhone.isPending ? 'Checking past visits…' : undefined}
            />
            {/* A cab, service or daily help answers its own question below. */}
            {kind === 'GUEST' || kind === 'DELIVERY' ? (
              <TextField
                label="Purpose of visit (optional)"
                value={purpose}
                onChangeText={setPurpose}
                placeholder="e.g. Birthday party, meeting"
              />
            ) : null}
          </Section>

          {/* Section 3 — kind of visit */}
          <Section title="3. What kind of visit?">
            <ChipGroup<VisitKind>
              accessibilityLabel="Kind of visit"
              options={KINDS}
              value={[kind]}
              onChange={(picked) => {
                if (picked[0]) setKind(picked[0]);
              }}
            />

            {kind === 'CAB' ? (
              <>
                <TextField
                  label="Vehicle number"
                  value={vehicleNo}
                  onChangeText={setVehicleNo}
                  placeholder="KA 01 AB 1234"
                  maxLength={16}
                  hint="Spaces and dashes are fine."
                />
                <TextField
                  label="Cab company (optional)"
                  value={cabCompany}
                  onChangeText={setCabCompany}
                  placeholder="Uber, Ola, Rapido"
                  maxLength={40}
                />
              </>
            ) : null}
            {kind === 'SERVICE' ? (
              <TextField
                label="What service?"
                value={service}
                onChangeText={setService}
                placeholder="Plumber, electrician, AC repair"
                maxLength={40}
              />
            ) : null}
            {kind === 'DAILY_HELP' ? (
              <TextField
                label="Their role"
                value={role}
                onChangeText={setRole}
                placeholder="Cook, maid, driver, nurse"
                maxLength={40}
              />
            ) : null}

            {kind === 'DELIVERY' ? (
              <>
                <Tappable
                  onPress={() => setPartnerPickerOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Pick a delivery partner"
                  accessibilityValue={partnerLabel ? { text: partnerLabel } : undefined}
                  style={[styles.picker, fieldBox]}
                >
                  <Ionicons name="bicycle" size={20} color={ds.colors['primary-ink']} />
                  <Text
                    variant={partner ? 'bodyStrong' : 'body'}
                    tone={partner ? 'default' : 'muted'}
                    style={styles.flex1}
                  >
                    {partnerLabel || 'Which delivery partner?'}
                  </Text>
                  <Ionicons name="chevron-down" size={18} color={ds.colors['muted-foreground']} />
                </Tappable>
                {partner === 'Other' ? (
                  <TextField
                    label="Courier name"
                    value={otherPartner}
                    onChangeText={setOtherPartner}
                    placeholder="Type the courier name"
                    maxLength={60}
                  />
                ) : null}
              </>
            ) : null}
          </Section>

          {/* Section 4 — photo */}
          <Section title="4. Photo (required)">
            {photoError ? (
              <Banner tone="danger" title={photoError.title} body={photoError.body} />
            ) : null}
            <Tappable
              onPress={() => void takePhoto()}
              disabled={photoBusy}
              accessibilityRole="button"
              accessibilityLabel={photoUri ? 'Retake the photo' : 'Take a photo'}
              accessibilityState={{ busy: photoBusy, disabled: photoBusy }}
              style={[
                styles.photoBox,
                {
                  backgroundColor: ds.colors.card,
                  borderColor: ds.colors['border-strong'],
                },
              ]}
            >
              {photoUri ? (
                <View style={styles.photoFill}>
                  <Image source={{ uri: photoUri }} style={styles.photo} resizeMode="cover" />
                  {photoBusy ? (
                    <View
                      style={[
                        styles.overlay,
                        styles.centred,
                        { backgroundColor: `${ds.colors.card}CC` },
                      ]}
                    >
                      <ActivityIndicator color={ds.colors['primary-ink']} size="large" />
                      <Text variant="label">Uploading…</Text>
                    </View>
                  ) : null}
                  {!photoBusy && photoUploadedUrl ? (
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
            {photoUri && !photoBusy ? (
              <View style={styles.centred}>
                <TextLink onPress={() => void takePhoto()}>Retake photo</TextLink>
              </View>
            ) : null}
          </Section>
        </ScrollView>

        {/* Submit bar (sticky) */}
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
          {createEntry.isError ? (
            <Banner
              tone="danger"
              title="Entry not sent"
              body={errorText(createEntry.error, 'Please try again.')}
            />
          ) : null}
          <Button
            size="lg"
            fullWidth
            icon="send"
            disabled={!canSubmit}
            loading={createEntry.isPending}
            onPress={() => createEntry.mutate()}
          >
            Submit entry
          </Button>
          {missing.length > 0 ? (
            <Text variant="caption" tone="muted" style={styles.centredText}>
              Still needed: {missing.join(', ')}
            </Text>
          ) : null}
        </View>
      </KeyboardAvoidingView>

      {/* Flat picker */}
      <BottomSheet
        visible={flatPickerOpen}
        title="Choose flat"
        onClose={closeFlatPicker}
        testID="flat-sheet"
      >
        <TextField
          label="Search"
          value={flatSearch}
          onChangeText={setFlatSearch}
          placeholder="e.g. A-302 or Sharma"
        />
        {flatsLoading ? (
          <View style={styles.gap}>
            <Skeleton height={48} />
            <Skeleton height={48} />
            <Skeleton height={48} />
          </View>
        ) : (
          <FlatList
            style={styles.sheetList}
            data={filteredFlats}
            keyExtractor={(f) => f.flatId}
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={7}
            keyboardShouldPersistTaps="handled"
            ItemSeparatorComponent={Divider}
            ListEmptyComponent={
              <Text variant="body" tone="muted" style={[styles.centredText, styles.empty]}>
                {flatSearch ? `No flats match “${flatSearch}”` : 'No flats yet'}
              </Text>
            }
            renderItem={({ item }) => (
              <PickRow
                title={`Flat ${item.block}-${item.number}`}
                subtitle={item.primaryResidentName ?? 'No resident assigned'}
                selected={item.flatId === selectedFlat?.flatId}
                onPress={() => {
                  setSelectedFlat(item);
                  setResidentId(item.primaryResidentId);
                  closeFlatPicker();
                }}
              />
            )}
          />
        )}
      </BottomSheet>

      {/* Partner picker. "Other" is always last, so a courier not on the
          list still has a clean path. */}
      <BottomSheet
        visible={partnerPickerOpen}
        title="Delivery partner"
        onClose={() => setPartnerPickerOpen(false)}
        testID="partner-sheet"
      >
        <FlatList
          style={styles.sheetList}
          data={PARTNERS}
          keyExtractor={(p) => p}
          initialNumToRender={PARTNERS.length}
          maxToRenderPerBatch={10}
          windowSize={7}
          ItemSeparatorComponent={Divider}
          renderItem={({ item }) => (
            <PickRow
              title={item}
              selected={partner === item}
              onPress={() => {
                setPartner(item);
                setPartnerPickerOpen(false);
              }}
            />
          )}
        />
      </BottomSheet>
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

/** One choice in a picker sheet: a radio, named with its detail. */
function PickRow({
  title,
  subtitle,
  selected,
  onPress,
}: {
  title: string;
  subtitle?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const ds = useDesignSystem();
  return (
    <Tappable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      style={[styles.pickRow, { minHeight: ds.sizes.listRowMinHeight }]}
    >
      <Ionicons
        name={selected ? 'radio-button-on' : 'radio-button-off'}
        size={22}
        color={selected ? ds.colors['primary-ink'] : ds.colors['muted-foreground']}
      />
      <View style={styles.flex1}>
        <Text variant="bodyStrong" tone={selected ? 'primary' : 'default'}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone="muted">
            {subtitle}
          </Text>
        ) : null}
      </View>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  gap: { gap: 12 },
  gapTight: { gap: 4 },
  centred: { alignItems: 'center', justifyContent: 'center' },
  centredText: { textAlign: 'center' },
  empty: { paddingVertical: 32 },
  picker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: radiusRoles.control,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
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
  footer: { borderTopWidth: 1, paddingTop: 12, gap: 8 },
  sheetList: { flexShrink: 1 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
});
