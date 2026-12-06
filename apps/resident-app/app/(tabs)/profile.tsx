import { Ionicons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { View, TouchableOpacity, ScrollView, Alert, Switch, Image, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette, tones } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { Display, StatusPill } from '../../src/components/ui';
import { useTheme } from '../../src/hooks/useTheme';
import { api } from '../../src/lib/api';
import { HEALTH_ENABLED } from '../../src/lib/features';
import { useAccessibilityStore } from '../../src/store/accessibility.store';
import { useAuthStore } from '../../src/store/auth.store';
import { residentTypeLabel } from '../../src/utils/labels';

// Soft card shadow matching the redesign-kit RoundCard surface.
const cardShadow = {
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.06,
  shadowRadius: 14,
  elevation: 2,
} as const;

type DocsStatus = 'PENDING' | 'UPLOADED' | 'VERIFIED' | 'REJECTED';
type MyDocs = {
  status: DocsStatus;
  aadhaarLast4: string | null;
  aadhaarUrl: string | null;
  panNumber: string | null;
  panUrl: string | null;
  idProofUrl: string | null;
  addressProofUrl: string | null;
};

type IoniconName = keyof typeof Ionicons.glyphMap;

type MenuItem = { icon: IoniconName; label: string; route: string; tint: string };

/** Chip showing where the KYC documents stand in the admin review cycle. */
function DocStatusChip({ status }: { status: DocsStatus }) {
  switch (status) {
    case 'VERIFIED':
      return <StatusPill label="Verified" tone="resolved" />;
    case 'REJECTED':
      return <StatusPill label="Re-upload needed" tone="cancelled" />;
    case 'UPLOADED':
      return <StatusPill label="Under review" tone="active" />;
    default:
      return <StatusPill label="Pending" tone="neutral" />;
  }
}

/**
 * Single document row inside the My Documents card. Read-only thumbnail +
 * masked caption. Tap opens the full image in a viewer (no edit). When the
 * document is missing for whatever reason, renders a muted placeholder so
 * the layout doesn't shift.
 */
function DocRow({
  label,
  imageUrl,
  caption,
  t,
  showDivider,
}: {
  label: string;
  imageUrl: string | null;
  caption: string | null;
  t: any;
  showDivider?: boolean;
}) {
  const open = () => {
    if (!imageUrl) return;
    // Open the signed URL in the system image viewer — no edit affordance.
    Linking.openURL(imageUrl).catch(() => {
      /* swallow — the row still shows the thumbnail */
    });
  };
  return (
    <TouchableOpacity
      onPress={open}
      disabled={!imageUrl}
      accessibilityRole={imageUrl ? 'button' : 'text'}
      accessibilityLabel={imageUrl ? `View ${label}` : `${label} not uploaded`}
      className={`flex-row items-center ${showDivider ? 'border-t border-card-border' : ''}`}
      style={{
        minHeight: t.touchTarget,
        paddingHorizontal: t.cardPadding,
        paddingVertical: t.cardPadding * 0.75,
      }}
    >
      {imageUrl ? (
        <Image
          source={{ uri: imageUrl }}
          style={{ width: 44, height: 44, borderRadius: 8, backgroundColor: palette.card }}
        />
      ) : (
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 8,
            backgroundColor: palette.muted,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="image-outline" size={20} color={palette['muted-foreground']} />
        </View>
      )}
      <View style={{ marginLeft: 12, flex: 1 }}>
        <Text style={{ fontSize: t.fontBase }} className="text-foreground font-semibold">
          {label}
        </Text>
        <Text
          style={{ fontSize: t.fontSm }}
          className={imageUrl ? 'text-muted-foreground font-mono' : 'text-muted-foreground'}
        >
          {imageUrl ? (caption ?? 'Tap to view') : 'Not uploaded'}
        </Text>
      </View>
      {imageUrl ? <Ionicons name="eye-outline" size={t.iconSm} color={t.accentPrimary} /> : null}
    </TouchableOpacity>
  );
}

const MENU_ITEMS: MenuItem[] = [
  { icon: 'card', label: 'Maintenance & Dues', route: '/maintenance', tint: '#0EA5E9' },
  { icon: 'restaurant', label: 'Canteen Menu', route: '/canteen', tint: '#D97706' },
  { icon: 'sparkles', label: 'Events', route: '/events', tint: '#DB2777' },
  // 'Medical Appointments' is gated by HEALTH_ENABLED (Play health-policy) — see src/lib/features.ts.
  ...(HEALTH_ENABLED
    ? [
        {
          icon: 'medkit',
          label: 'Medical Appointments',
          route: '/medical',
          tint: '#16A34A',
        } as MenuItem,
      ]
    : []),
  {
    icon: 'chatbubble-ellipses',
    label: 'Complaints & Support',
    route: '/complaints',
    tint: '#7C3AED',
  },
  // Always-on entry to the troubleshoot screen — even when permission is
  // granted users may need to tweak battery saver / DnD / lockscreen.
  {
    icon: 'notifications-outline',
    label: 'Notifications troubleshooting',
    route: '/profile/notification-troubleshoot',
    tint: '#B45309',
  },
  { icon: 'settings-outline', label: 'Settings', route: '/settings', tint: '#821A52' },
];

export default function ProfileScreen() {
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const seniorMode = useAccessibilityStore((s) => s.seniorMode);
  const setSeniorMode = useAccessibilityStore((s) => s.setSeniorMode);
  const t = useTheme();
  const qc = useQueryClient();

  const { data: profile } = useQuery({
    queryKey: ['resident-profile'],
    queryFn: () => api.get<any>('/residents/me'),
  });

  // KYC documents — read-only on this screen. Only a 404 (profile-setup
  // completed but documents step skipped) means "none yet" and shows the
  // upload nudge; any other failure is an error, not a missing upload.
  const {
    data: myDocs,
    isError: docsError,
    refetch: refetchDocs,
  } = useQuery<MyDocs | null>({
    queryKey: ['my-documents'],
    queryFn: () =>
      api.get<MyDocs>('/residents/documents/me').catch((err: any) => {
        if (err?.status === 404) return null;
        throw err;
      }),
  });

  const directoryMutation = useMutation({
    mutationFn: (visible: boolean) => api.patch('/residents/me/directory-visibility', { visible }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['resident-profile'] }),
    onError: (err: Error) =>
      Alert.alert('Error', err.message ?? 'Could not update directory visibility.'),
  });

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await clearAuth();
          router.replace('/(auth)/society-select');
        },
      },
    ]);
  };

  const name = profile?.user?.name ?? 'Resident';
  const phone = profile?.user?.phone ?? '';
  const flatNo = profile ? `Flat ${profile.flat.block}-${profile.flat.number}` : '';
  const residentType = residentTypeLabel(profile?.type);

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View
          style={{
            paddingHorizontal: t.screenPadding,
            paddingTop: 16,
            paddingBottom: t.sectionGap,
          }}
        >
          <View className="flex-row justify-between items-center mb-6">
            <Display size="md">Profile</Display>
            {seniorMode && (
              <View className="bg-primary-50 border border-primary-500 rounded-full px-3 py-1">
                <Text className="text-primary-500 font-semibold" style={{ fontSize: t.fontXs }}>
                  Larger Fonts
                </Text>
              </View>
            )}
          </View>

          {/* No notification-permission warning here. Permission is requested
              once by NotificationOnboarding right after sign-in, and recovery
              lives in Settings → Notifications and the setup screen. */}

          {/* Profile Card */}
          <TouchableOpacity
            className="bg-card border border-card-border rounded-2xl flex-row items-center"
            style={{ padding: t.cardPadding, ...cardShadow }}
            onPress={() => router.push('/profile/edit' as any)}
            accessibilityRole="button"
            accessibilityLabel="Edit profile"
          >
            <View
              className="rounded-full bg-primary-50 items-center justify-center"
              style={{
                width: t.iconXl + 16,
                height: t.iconXl + 16,
                marginRight: t.cardPadding * 0.75,
              }}
            >
              <Ionicons name="person-circle" size={t.iconXl + 8} color={t.accentPrimary} />
            </View>
            <View className="flex-1">
              <Text className="text-foreground font-bold" style={{ fontSize: t.fontLg }}>
                {name}
              </Text>
              {phone ? (
                <Text className="text-muted-foreground" style={{ fontSize: t.fontSm }}>
                  {phone}
                </Text>
              ) : null}
              <Text className="text-muted-foreground mt-0.5" style={{ fontSize: t.fontXs }}>
                {flatNo}
                {residentType ? ` · ${residentType}` : ''}
              </Text>
              <Text className="text-primary-500 font-semibold mt-1" style={{ fontSize: t.fontXs }}>
                Edit profile →
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={t.iconSm} color={palette['muted-foreground']} />
          </TouchableOpacity>
        </View>

        {/* KYC Documents — read-only summary. Edit is intentionally NOT
            offered here: documents go through admin review (VERIFIED state)
            and re-uploading after that would re-trigger review, confusing
            elderly users. If they're not uploaded yet, the section nudges
            them to the upload screen instead of showing an edit button. */}
        <View style={{ paddingHorizontal: t.screenPadding, marginBottom: t.sectionGap }}>
          <View className="flex-row items-center justify-between mb-4">
            <Display size="sm">My Documents</Display>
            {myDocs && (myDocs.aadhaarUrl || myDocs.panUrl || myDocs.addressProofUrl) ? (
              <DocStatusChip status={myDocs.status} />
            ) : null}
          </View>

          {docsError && myDocs === undefined ? (
            <ErrorCard
              message="Your documents couldn't be loaded. Please try again — they are safe."
              onRetry={() => refetchDocs()}
            />
          ) : myDocs === undefined ? null : !myDocs ||
            (!myDocs.aadhaarUrl && !myDocs.panUrl && !myDocs.addressProofUrl) ? (
            // No documents uploaded — nudge card.
            <TouchableOpacity
              onPress={() => router.push('/(auth)/documents' as any)}
              accessibilityRole="button"
              accessibilityLabel="Upload your identity documents"
              className="bg-primary-50 border border-primary-500 rounded-2xl"
              style={{ padding: t.cardPadding }}
            >
              <View className="flex-row items-center">
                <View
                  className="rounded-full items-center justify-center"
                  style={{
                    width: t.iconXl,
                    height: t.iconXl,
                    backgroundColor: palette.card,
                    marginRight: 12,
                  }}
                >
                  <Ionicons name="document-text-outline" size={t.iconMd} color={t.accentPrimary} />
                </View>
                <View className="flex-1">
                  <Text className="text-primary-500 font-bold" style={{ fontSize: t.fontBase }}>
                    Upload KYC documents
                  </Text>
                  <Text
                    className="text-muted-foreground mt-0.5"
                    style={{ fontSize: t.fontSm, lineHeight: t.fontSm * t.lineHeightBase }}
                  >
                    Aadhaar, PAN, and address proof. Needed once for the society office.
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={t.iconSm} color={t.accentPrimary} />
              </View>
            </TouchableOpacity>
          ) : (
            // Documents present — show read-only thumbnails + masked numbers.
            <View
              className="bg-card border border-card-border rounded-2xl overflow-hidden"
              style={cardShadow}
            >
              <DocRow
                label="Aadhaar"
                imageUrl={myDocs.aadhaarUrl}
                caption={
                  myDocs.aadhaarLast4
                    ? `XXXX-XXXX-${myDocs.aadhaarLast4}`
                    : myDocs.aadhaarUrl
                      ? 'Number not provided'
                      : null
                }
                t={t}
              />
              <DocRow
                label="PAN"
                imageUrl={myDocs.panUrl}
                caption={myDocs.panNumber ?? null}
                t={t}
                showDivider
              />
              <DocRow
                label="Address proof"
                imageUrl={myDocs.addressProofUrl}
                caption={null}
                t={t}
                showDivider
              />
              {myDocs.status === 'REJECTED' ? (
                <TouchableOpacity
                  onPress={() => router.push('/(auth)/documents' as any)}
                  className="bg-tone-danger border-t border-tone-danger-border flex-row items-center"
                  style={{ minHeight: t.touchTarget, paddingHorizontal: t.cardPadding }}
                >
                  <Ionicons name="alert-circle" size={t.iconSm} color={tones.danger.ink} />
                  <Text
                    className="text-tone-danger-ink font-semibold ml-2"
                    style={{ fontSize: t.fontSm }}
                  >
                    Documents were rejected — tap to re-upload
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          )}
        </View>

        {/* Menu */}
        <View style={{ paddingHorizontal: t.screenPadding, marginBottom: t.sectionGap }}>
          <Display size="sm" style={{ marginBottom: 16 }}>
            Quick Links
          </Display>
          <View
            className="bg-card border border-card-border rounded-2xl overflow-hidden"
            style={cardShadow}
          >
            {MENU_ITEMS.map((item, idx) => (
              <TouchableOpacity
                key={item.route}
                className={`flex-row items-center ${idx < MENU_ITEMS.length - 1 ? 'border-b border-card-border' : ''}`}
                style={{
                  minHeight: t.touchTarget,
                  paddingHorizontal: t.cardPadding,
                  paddingVertical: t.cardPadding * 0.75,
                }}
                onPress={() => router.push(item.route as any)}
                accessibilityRole="button"
                accessibilityLabel={item.label}
              >
                <View
                  className="rounded-full items-center justify-center"
                  style={{
                    width: t.iconMd + 14,
                    height: t.iconMd + 14,
                    marginRight: 12,
                    backgroundColor: `${item.tint}1A`,
                  }}
                >
                  <Ionicons name={item.icon} size={t.iconSm} color={item.tint} />
                </View>
                <Text style={{ fontSize: t.fontBase }} className="flex-1 text-foreground">
                  {item.label}
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={t.iconSm}
                  color={palette['muted-foreground']}
                />
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Accessibility */}
        <View style={{ paddingHorizontal: t.screenPadding, marginBottom: t.sectionGap }}>
          <Display size="sm" style={{ marginBottom: 16 }}>
            Accessibility
          </Display>
          <View
            className="bg-card border border-card-border rounded-2xl overflow-hidden"
            style={cardShadow}
          >
            <View
              className="flex-row items-center"
              style={{
                minHeight: t.touchTarget,
                paddingHorizontal: t.cardPadding,
                paddingVertical: t.cardPadding * 0.75,
              }}
            >
              <View
                className="rounded-full items-center justify-center"
                style={{
                  width: t.iconMd + 14,
                  height: t.iconMd + 14,
                  marginRight: 12,
                  backgroundColor: `${t.accentPrimary}1A`,
                }}
              >
                <Ionicons name="eye-outline" size={t.iconSm} color={t.accentPrimary} />
              </View>
              <View className="flex-1 mr-3">
                <Text style={{ fontSize: t.fontBase }} className="text-foreground font-semibold">
                  Larger Fonts
                </Text>
                <Text
                  style={{ fontSize: t.fontSm, lineHeight: t.fontSm * t.lineHeightBase }}
                  className="text-muted-foreground mt-0.5"
                >
                  Larger text, bigger buttons, higher contrast
                </Text>
              </View>
              <Switch
                value={seniorMode}
                onValueChange={setSeniorMode}
                trackColor={{ false: palette.border, true: t.accentPrimary }}
                thumbColor={palette.card}
                accessibilityLabel={`Senior mode toggle. Currently ${seniorMode ? 'on' : 'off'}`}
                accessibilityRole="switch"
              />
            </View>
          </View>
        </View>

        {/* Privacy */}
        <View style={{ paddingHorizontal: t.screenPadding, marginBottom: t.sectionGap }}>
          <Display size="sm" style={{ marginBottom: 16 }}>
            Privacy
          </Display>
          <View
            className="bg-card border border-card-border rounded-2xl overflow-hidden"
            style={cardShadow}
          >
            <View
              className="flex-row items-center"
              style={{
                minHeight: t.touchTarget,
                paddingHorizontal: t.cardPadding,
                paddingVertical: t.cardPadding * 0.75,
              }}
            >
              <View
                className="rounded-full items-center justify-center"
                style={{
                  width: t.iconMd + 14,
                  height: t.iconMd + 14,
                  marginRight: 12,
                  backgroundColor: `${t.accentPrimary}1A`,
                }}
              >
                <Ionicons name="shield-checkmark" size={t.iconSm} color={t.accentPrimary} />
              </View>
              <View className="flex-1 mr-3">
                <Text style={{ fontSize: t.fontBase }} className="text-foreground font-semibold">
                  Show in society directory
                </Text>
                <Text
                  style={{ fontSize: t.fontSm, lineHeight: t.fontSm * t.lineHeightBase }}
                  className="text-muted-foreground mt-0.5"
                >
                  Allow other residents to find you
                </Text>
              </View>
              <Switch
                value={profile?.showInDirectory ?? false}
                onValueChange={(val) => directoryMutation.mutate(val)}
                disabled={directoryMutation.isPending}
                trackColor={{ false: palette.border, true: t.accentPrimary }}
                thumbColor={palette.card}
                accessibilityLabel={`Directory visibility toggle. Currently ${profile?.showInDirectory ? 'on' : 'off'}`}
                accessibilityRole="switch"
              />
            </View>
          </View>
        </View>

        {/* Sign Out */}
        <View style={{ paddingHorizontal: t.screenPadding, marginBottom: 32 }}>
          <TouchableOpacity
            className="bg-card border border-card-border rounded-2xl flex-row items-center justify-center gap-2"
            style={{
              minHeight: t.touchTarget,
              paddingVertical: t.cardPadding * 0.875,
              ...cardShadow,
            }}
            onPress={handleLogout}
            accessibilityRole="button"
            accessibilityLabel="Sign out of your account"
          >
            <Ionicons name="log-out-outline" size={t.iconSm} color={tones.danger.ink} />
            <Text style={{ fontSize: t.fontBase }} className="text-tone-danger-ink font-semibold">
              Sign Out
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
