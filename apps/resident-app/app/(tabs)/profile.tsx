import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router, type Href } from 'expo-router';
import { Fragment, useState } from 'react';
import { Image, Linking, StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import type { StatusTone } from '@marzi/ui-core';
import {
  Card,
  ConfirmDialog,
  Divider,
  ErrorState,
  ListRow,
  Screen,
  ScreenHeader,
  Skeleton,
  StatusChip,
  SwitchRow,
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { swallow } from '@societyos/mobile-core';

import { api } from '../../src/lib/api';
import { APP_NAME } from '../../src/lib/app-version';
import { HEALTH_ENABLED } from '../../src/lib/features';
import { useAccessibilityStore } from '../../src/store/accessibility.store';
import { useAuthStore } from '../../src/store/auth.store';
import { residentTypeLabel } from '../../src/utils/labels';

type Profile = {
  type?: string | null;
  showInDirectory?: boolean;
  flat?: { block?: string | null; number?: string | null } | null;
  user?: { name?: string | null; phone?: string | null } | null;
};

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

const PROFILE_KEY = ['resident-profile'] as const;
const DOCS_KEY = ['my-documents'] as const;

/** Where the KYC documents stand in the admin review cycle. */
const DOC_STATUS: Record<DocsStatus, { label: string; tone: StatusTone }> = {
  VERIFIED: { label: 'Verified', tone: 'success' },
  REJECTED: { label: 'Re-upload needed', tone: 'danger' },
  UPLOADED: { label: 'Under review', tone: 'progress' },
  PENDING: { label: 'Pending', tone: 'neutral' },
};

const LINKS: { icon: IoniconName; label: string; route: string }[] = [
  { icon: 'card-outline', label: 'Maintenance & dues', route: '/maintenance' },
  { icon: 'restaurant-outline', label: 'Canteen menu', route: '/canteen' },
  // Marzi's own events: the app no longer lists the society's.
  { icon: 'calendar-outline', label: 'Events', route: '/(tabs)/marzi' },
  // Gated by HEALTH_ENABLED (Play health policy) — see src/lib/features.ts.
  ...(HEALTH_ENABLED
    ? [{ icon: 'medkit-outline' as const, label: 'Medical appointments', route: '/medical' }]
    : []),
  { icon: 'chatbubble-ellipses-outline', label: 'Complaints & support', route: '/complaints' },
  // Always here: even with permission granted, people need battery saver,
  // Do Not Disturb and lock-screen fixes.
  {
    icon: 'notifications-outline',
    label: 'Notifications not arriving?',
    route: '/profile/notification-troubleshoot',
  },
  { icon: 'settings-outline', label: 'Settings', route: '/settings' },
];

function initialsOf(name: string): string | null {
  const parts = name.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || null;
}

export default function ProfileScreen() {
  const ds = useDesignSystem();
  const toast = useToast();
  const qc = useQueryClient();
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const seniorMode = useAccessibilityStore((s) => s.seniorMode);
  const setSeniorMode = useAccessibilityStore((s) => s.setSeniorMode);
  const [askingSignOut, setAskingSignOut] = useState(false);

  const profile = useQuery<Profile>({
    queryKey: PROFILE_KEY,
    queryFn: () => api.get<Profile>('/residents/me'),
  });

  // KYC documents — read-only here. Only a 404 (profile set up, documents
  // step skipped) means "none yet" and shows the upload nudge; any other
  // failure is an error, not a missing upload.
  const docs = useQuery<MyDocs | null>({
    queryKey: DOCS_KEY,
    queryFn: () =>
      api.get<MyDocs>('/residents/documents/me').catch((err: unknown) => {
        if ((err as { status?: number } | null)?.status === 404) return null;
        throw err;
      }),
  });

  /** The switch moves at once; a failed save puts it back and says so. */
  const directory = useMutation<unknown, Error, boolean, { prev?: Profile }>({
    mutationFn: (visible) => api.patch('/residents/me/directory-visibility', { visible }),
    onMutate: async (visible) => {
      await qc.cancelQueries({ queryKey: PROFILE_KEY });
      const prev = qc.getQueryData<Profile>(PROFILE_KEY);
      qc.setQueryData<Profile>(PROFILE_KEY, (old) =>
        old ? { ...old, showInDirectory: visible } : old,
      );
      return { prev };
    },
    onError: (err, _visible, ctx) => {
      if (ctx?.prev) qc.setQueryData(PROFILE_KEY, ctx.prev);
      toast.show({ tone: 'danger', message: `Not saved. ${err.message || 'Please try again.'}` });
    },
    onSuccess: () => toast.show({ tone: 'success', message: 'Saved.' }),
    onSettled: () => qc.invalidateQueries({ queryKey: PROFILE_KEY }),
  });

  const go = (route: string) => {
    void swallow(() => Haptics.selectionAsync());
    router.push(route as Href);
  };

  const signOut = async () => {
    setAskingSignOut(false);
    await clearAuth();
    router.replace('/(auth)/society-select');
  };

  const iconCircle = (icon: IoniconName, danger = false) => (
    <View
      style={[
        styles.iconCircle,
        { backgroundColor: danger ? ds.tones.danger.surface : ds.colors['band-subtle'] },
      ]}
    >
      <Ionicons
        name={icon}
        size={20}
        color={danger ? ds.tones.danger.ink : ds.colors['primary-ink']}
      />
    </View>
  );

  // ── Who is signed in ────────────────────────────────────────────────────
  let identity;
  if (profile.isPending) {
    identity = <Skeleton height={96} radius={radiusRoles.card} />;
  } else if (profile.isError && !profile.data) {
    identity = (
      <ErrorState
        body="Your profile could not be loaded. Please try again."
        onRetry={() => void profile.refetch()}
      />
    );
  } else {
    const p = profile.data;
    const name = p?.user?.name?.trim() || 'Your profile';
    const initials = p?.user?.name ? initialsOf(p.user.name) : null;
    const flat = p?.flat?.number
      ? `Flat ${[p.flat.block, p.flat.number].filter(Boolean).join('-')}`
      : '';
    const where = [flat, residentTypeLabel(p?.type)].filter(Boolean).join(' · ');
    identity = (
      <Card accessibilityLabel="Edit your personal details" onPress={() => go('/profile/edit')}>
        <View style={styles.identity}>
          <View style={[styles.avatar, { backgroundColor: ds.colors['band-subtle'] }]}>
            {initials ? (
              <Text variant="title3" style={{ color: ds.colors['primary-ink'] }}>
                {initials}
              </Text>
            ) : (
              <Ionicons name="person" size={28} color={ds.colors['primary-ink']} />
            )}
          </View>
          <View style={styles.flex1}>
            <Text variant="headline" numberOfLines={1}>
              {name}
            </Text>
            {p?.user?.phone ? (
              <Text variant="caption" tone="muted">
                {p.user.phone}
              </Text>
            ) : null}
            {where ? (
              <Text variant="caption" tone="muted">
                {where}
              </Text>
            ) : null}
          </View>
          <Ionicons name="chevron-forward" size={20} color={ds.colors['muted-foreground']} />
        </View>
      </Card>
    );
  }

  // ── KYC documents ───────────────────────────────────────────────────────
  /* Read-only: documents go through admin review, and re-uploading after
     that would restart it, which confused residents. Missing documents get
     a nudge to the upload screen instead of an edit button. */
  const d = docs.data;
  const hasDocs = !!d && !!(d.aadhaarUrl || d.panUrl || d.addressProofUrl);
  let documents;
  if (docs.isPending) {
    documents = <Skeleton height={120} radius={radiusRoles.card} />;
  } else if (docs.isError && docs.data === undefined) {
    documents = (
      <ErrorState
        body="Your documents could not be loaded. They are safe; please try again."
        onRetry={() => void docs.refetch()}
      />
    );
  } else if (!hasDocs || !d) {
    documents = (
      <Card padding="none">
        <ListRow
          title="Upload your identity documents"
          subtitle="Aadhaar, PAN and address proof. Needed once for the society office."
          leading={iconCircle('document-text-outline')}
          trailing="chevron"
          onPress={() => go('/(auth)/documents')}
        />
      </Card>
    );
  } else {
    let aadhaarCaption: string | null = null;
    if (d.aadhaarLast4) aadhaarCaption = `XXXX-XXXX-${d.aadhaarLast4}`;
    else if (d.aadhaarUrl) aadhaarCaption = 'Number not provided';
    documents = (
      <Card padding="none">
        <DocRow label="Aadhaar" imageUrl={d.aadhaarUrl} caption={aadhaarCaption} />
        <Divider />
        <DocRow label="PAN" imageUrl={d.panUrl} caption={d.panNumber} />
        <Divider />
        <DocRow label="Address proof" imageUrl={d.addressProofUrl} caption={null} />
        {d.status === 'REJECTED' ? (
          <>
            <Divider />
            <ListRow
              title="Documents were not accepted"
              subtitle="Upload them again for the society office"
              leading={iconCircle('alert-circle-outline', true)}
              trailing="chevron"
              onPress={() => go('/(auth)/documents')}
            />
          </>
        ) : null}
      </Card>
    );
  }

  return (
    <Screen
      header={<ScreenHeader variant="large" title="Profile" />}
      onRefresh={() => {
        void profile.refetch();
        void docs.refetch();
      }}
      refreshing={profile.isRefetching || docs.isRefetching}
    >
      {identity}

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <Text variant="overline" tone="muted">
            My documents
          </Text>
          {hasDocs && d ? (
            <StatusChip tone={DOC_STATUS[d.status]?.tone ?? 'neutral'}>
              {DOC_STATUS[d.status]?.label ?? d.status}
            </StatusChip>
          ) : null}
        </View>
        {documents}
      </View>

      <View style={styles.section}>
        <Text variant="overline" tone="muted">
          Quick links
        </Text>
        <Card padding="none">
          {LINKS.map((link, i) => (
            <Fragment key={link.route}>
              {i > 0 ? <Divider /> : null}
              <ListRow
                title={link.label}
                leading={iconCircle(link.icon)}
                trailing="chevron"
                onPress={() => go(link.route)}
              />
            </Fragment>
          ))}
        </Card>
      </View>

      <View style={styles.section}>
        <Text variant="overline" tone="muted">
          Display and privacy
        </Text>
        <Card padding="none">
          <SwitchRow
            label="Larger text and buttons"
            description="Bigger text, bigger buttons and stronger contrast."
            value={seniorMode}
            onValueChange={setSeniorMode}
          />
          <Divider />
          <SwitchRow
            label="Show me in the society directory"
            description="Lets other residents find you."
            value={profile.data?.showInDirectory ?? false}
            onValueChange={(visible) => directory.mutate(visible)}
            disabled={!profile.data || directory.isPending}
          />
        </Card>
      </View>

      <Card padding="none">
        <ListRow
          title="Sign out"
          subtitle="Sign back in anytime with your phone number"
          leading={iconCircle('log-out-outline', true)}
          onPress={() => setAskingSignOut(true)}
        />
      </Card>

      <ConfirmDialog
        testID="sign-out-dialog"
        visible={askingSignOut}
        title="Sign out?"
        body={`You will need your phone number to sign back in to ${APP_NAME}.`}
        confirmLabel="Sign out"
        cancelLabel="Stay signed in"
        onConfirm={() => void signOut()}
        onCancel={() => setAskingSignOut(false)}
      />
    </Screen>
  );
}

/**
 * One document: a thumbnail and its masked number. Tapping opens the image
 * in the phone's viewer (read-only). A missing one shows "Not uploaded" so
 * the list does not shift.
 */
function DocRow({
  label,
  imageUrl,
  caption,
}: {
  label: string;
  imageUrl: string | null;
  caption: string | null;
}) {
  const ds = useDesignSystem();
  const toast = useToast();
  const open = () => {
    if (!imageUrl) return;
    Linking.openURL(imageUrl).catch((err: unknown) => {
      console.warn('[profile] could not open a document', err);
      toast.show({
        tone: 'danger',
        message: 'That document could not be opened. Please try again.',
      });
    });
  };
  const thumb = imageUrl ? (
    <Image
      source={{ uri: imageUrl }}
      style={[styles.thumb, { backgroundColor: ds.colors.muted }]}
    />
  ) : (
    <View style={[styles.thumb, styles.center, { backgroundColor: ds.colors.muted }]}>
      <Ionicons name="image-outline" size={20} color={ds.colors['muted-foreground']} />
    </View>
  );
  return (
    <ListRow
      title={label}
      subtitle={imageUrl ? (caption ?? 'Tap to view') : 'Not uploaded'}
      leading={thumb}
      trailing={
        imageUrl ? (
          <Ionicons name="eye-outline" size={20} color={ds.colors['primary-ink']} />
        ) : undefined
      }
      onPress={imageUrl ? open : undefined}
    />
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1, gap: 2 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: { gap: 8 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  thumb: { width: 44, height: 44, borderRadius: radiusRoles.control },
  center: { alignItems: 'center', justifyContent: 'center' },
});
