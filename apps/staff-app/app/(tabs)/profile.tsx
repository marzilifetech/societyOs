import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { router } from 'expo-router';
import { Fragment, useEffect, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { radiusRoles, shadows } from '@marzi/tokens/native';
import {
  Banner,
  Button,
  Card,
  ConfirmDialog,
  Divider,
  ListRow,
  Tappable,
  Text,
  TextField,
  TextLink,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { api } from '../../src/lib/api';
import { APP_VERSION_LABEL } from '../../src/lib/app-version';
import i18nInstance from '../../src/lib/i18n';
import { unregisterDeviceToken } from '../../src/lib/notifications';
import { uploadViaMedia } from '../../src/lib/photo-upload';
import { codeInWords, designationLabel } from '../../src/lib/staff-labels';
import { useAuthStore } from '../../src/store/auth.store';

type IconName = ComponentProps<typeof Ionicons>['name'];

interface StaffProfile {
  employeeId?: string;
  designation?: string;
  team?: string;
  joinedAt?: string;
  presentDays?: number;
  leaveBalance?: number;
  tasksDone?: number;
  photoUrl?: string;
  society?: { name?: string };
}

interface EmergencyContact {
  name?: string;
  phone?: string;
  relation?: string;
}

interface SalarySnapshot {
  netPay?: number;
  period?: string;
}

const AVATAR = 64;
const messageOf = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

export default function StaffProfileScreen() {
  const { t } = useTranslation(undefined, { i18n: i18nInstance });
  const ds = useDesignSystem();
  const toast = useToast();
  const { user, clearAuth } = useAuthStore();
  const qc = useQueryClient();
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const { data: profile } = useQuery<StaffProfile>({
    queryKey: ['staff-profile'],
    queryFn: () => api.get<StaffProfile>('/staff/profile'),
  });

  const { data: emergency } = useQuery<EmergencyContact>({
    queryKey: ['staff-emergency'],
    queryFn: async () => {
      try {
        return await api.get<EmergencyContact>('/staff/emergency-contact');
      } catch (err) {
        // No contact saved yet answers 404; the card then offers "Add".
        console.warn('[profile] emergency contact not loaded', err);
        return {};
      }
    },
  });

  const { data: latestSlip } = useQuery<SalarySnapshot[]>({
    queryKey: ['staff-salary', 'profile-snapshot'],
    queryFn: async () => {
      try {
        const res = await api.get<SalarySnapshot[]>('/staff/salary');
        return res ?? [];
      } catch (err) {
        console.warn('[profile] salary snapshot not loaded', err);
        return [];
      }
    },
  });

  // Profile photo upload, through the Marzi /media proxy (as resident
  // document uploads). The self-signed S3 PUT failed with 403: the backend's
  // IAM principal had no PutObject permission.
  const photoMutation = useMutation({
    mutationFn: async (uri: string) => {
      const compressed = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 600 } }], {
        compress: 0.7,
        format: ImageManipulator.SaveFormat.JPEG,
      });
      const result = await uploadViaMedia(compressed.uri, {
        contentType: 'image/jpeg',
        visibility: 'public',
        filename: 'profile.jpg',
      });
      if (!result.publicUrl) {
        // A public upload must come back with a CDN URL: saving an empty
        // string would clear the photo.
        throw new Error('Upload did not return a public URL');
      }
      await api.post('/staff/profile/photo', { photoUrl: result.publicUrl });
      return result.publicUrl;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['staff-profile'] });
      toast.show({ message: 'Photo updated', tone: 'success' });
    },
    onError: (err: unknown) =>
      toast.show({
        message: `Photo not updated. ${messageOf(err, 'Please try again.')}`,
        tone: 'danger',
      }),
  });

  const handlePhotoEdit = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: 'image/*',
      copyToCacheDirectory: true,
    });
    if (!res.canceled && res.assets?.[0]) photoMutation.mutate(res.assets[0].uri);
  };

  const signOut = async () => {
    setConfirmLogout(false);
    await clearAuth();
    router.replace('/(auth)/society-select' as never);
  };

  const deleteAccount = async () => {
    setConfirmDelete(false);
    setDeleteError(null);
    // Forget this phone's push token while the session still works.
    await unregisterDeviceToken();
    try {
      await api.post('/auth/delete', {});
    } catch (err: unknown) {
      // This used to be swallowed: the person was signed out and told the
      // account was gone while it still existed (a DPDP and Play policy
      // problem). Say so, next to the button, and keep them signed in.
      setDeleteError(
        `${messageOf(err, 'Something went wrong.')} Your account still exists. Please try again, or ask your society office.`,
      );
      return;
    }
    // The server has ended the session along with the account.
    await clearAuth({ revokeOnServer: false });
    router.replace('/(auth)/society-select' as never);
  };

  const initials = user?.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : '?';

  const slip = latestSlip?.[0];
  const projected = slip?.netPay ?? 0;
  const designation = designationLabel(profile?.designation);
  const onBand = ds.colors['primary-foreground'];
  const onBandSoft = ds.colors['primary-band-foreground'];

  const details: { label: string; value: string }[] = [
    { label: t('profile.designation'), value: designation ?? '—' },
    {
      label: t('profile.team'),
      value: profile?.team
        ? t(`profile.departments.${profile.team}`, { defaultValue: codeInWords(profile.team) })
        : '—',
    },
    { label: t('profile.phone'), value: user?.phone ?? '—' },
    { label: t('profile.employeeId'), value: profile?.employeeId ?? '—' },
    {
      label: t('profile.joinedAt'),
      value: profile?.joinedAt
        ? new Date(profile.joinedAt).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })
        : '—',
    },
    { label: t('profile.society'), value: profile?.society?.name ?? '—' },
  ];

  const links: { icon: IconName; label: string; href: string }[] = [
    { icon: 'folder-open-outline', label: t('profile.documents'), href: '/documents' },
    { icon: 'cash-outline', label: t('profile.salarySlips'), href: '/salary' },
    { icon: 'hand-left-outline', label: t('helpRequests.title'), href: '/help-requests' },
    { icon: 'calendar-outline', label: t('leave.requestTitle'), href: '/leave/new' },
    { icon: 'time-outline', label: t('leave.historyTitle'), href: '/leave/history' },
    // Community (BRD §4.6): group messages, training, recognition, and the
    // notices /welfare redirects to.
    { icon: 'chatbubbles-outline', label: t('profile.messages'), href: '/community/messages' },
    { icon: 'school-outline', label: t('profile.training'), href: '/community/training' },
    { icon: 'ribbon-outline', label: t('profile.recognition'), href: '/community/recognition' },
    { icon: 'megaphone-outline', label: t('profile.notices'), href: '/community/notices' },
    { icon: 'settings-outline', label: t('profile.settings'), href: '/settings' },
    // SOS, moved here from the Home FAB: still one tap from a tab.
    { icon: 'warning-outline', label: 'Emergency / SOS', href: '/sos' },
    { icon: 'help-circle-outline', label: t('profile.help'), href: '/settings/help' },
  ];

  return (
    <SafeAreaView
      testID="staff-profile"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Who they are, on the maroon band. */}
        <View
          style={[
            styles.band,
            {
              backgroundColor: ds.colors.primary,
              paddingHorizontal: ds.sizes.screenPadding,
              paddingTop: ds.sizes.sectionGap,
              paddingBottom: ds.sizes.sectionGap * 2.5,
              gap: ds.sizes.sectionGap,
            },
          ]}
        >
          <Text variant="title1" accessibilityRole="header" style={{ color: onBand }}>
            {t('profile.title')}
          </Text>
          <View style={styles.row}>
            <Tappable
              onPress={() => void handlePhotoEdit()}
              accessibilityRole="button"
              accessibilityLabel="Change profile photo"
              accessibilityState={{ busy: photoMutation.isPending }}
              disabled={photoMutation.isPending}
            >
              <View style={[styles.avatar, { backgroundColor: onBandSoft }]}>
                {profile?.photoUrl ? (
                  <Image
                    source={{ uri: profile.photoUrl }}
                    style={styles.avatarImage}
                    accessibilityIgnoresInvertColors
                  />
                ) : (
                  <Text variant="title2" tone="primary">
                    {initials}
                  </Text>
                )}
              </View>
              <View style={[styles.avatarBadge, shadows.card, { backgroundColor: onBand }]}>
                {photoMutation.isPending ? (
                  <ActivityIndicator size="small" color={ds.colors['primary-ink']} />
                ) : (
                  <Ionicons name="camera" size={14} color={ds.colors['primary-ink']} />
                )}
              </View>
            </Tappable>
            <View style={styles.flex1}>
              <Text variant="title3" style={{ color: onBand }}>
                {user?.name ?? '—'}
              </Text>
              {/* What they do, not the sign-in role ("STAFF" for everyone). */}
              {designation ? (
                <Text variant="body" style={{ color: onBandSoft }}>
                  {designation}
                </Text>
              ) : null}
            </View>
          </View>
        </View>

        <View
          style={{
            paddingHorizontal: ds.sizes.screenPadding,
            paddingBottom: ds.sizes.sectionGap * 2,
            gap: ds.sizes.sectionGap,
            marginTop: -ds.sizes.sectionGap * 1.5,
          }}
        >
          {/* This month in three numbers. */}
          <Card padding="none">
            <View style={styles.statRow}>
              <StatCell label={t('profile.statPresentDays')} value={profile?.presentDays ?? '—'} />
              <View style={[styles.vrule, { backgroundColor: ds.colors.border }]} />
              <StatCell
                label={t('profile.statLeaveBalance')}
                value={`${profile?.leaveBalance ?? 0}d`}
              />
              <View style={[styles.vrule, { backgroundColor: ds.colors.border }]} />
              <StatCell label={t('profile.statTasksDone')} value={profile?.tasksDone ?? '—'} />
            </View>
          </Card>

          {/* Earnings: display only. */}
          <View
            style={[
              styles.earnings,
              {
                backgroundColor: ds.colors.primary,
                borderRadius: radiusRoles.card,
                padding: ds.sizes.cardPaddingLg,
              },
            ]}
          >
            <Text variant="overline" style={{ color: onBandSoft }}>
              {t('profile.earnings')}
            </Text>
            <View style={styles.between}>
              <View>
                <Text variant="title2" style={[styles.tabular, { color: onBand }]}>
                  ₹{(slip?.netPay ?? 0).toLocaleString('en-IN')}
                </Text>
                <Text variant="caption" style={{ color: onBandSoft }}>
                  {slip?.period
                    ? t('profile.latestPeriod', { period: slip.period })
                    : t('profile.thisMonth')}
                </Text>
              </View>
              <View style={styles.end}>
                <Text variant="caption" style={{ color: onBandSoft }}>
                  {t('profile.projectedPayout')}
                </Text>
                <Text variant="bodyStrong" style={[styles.tabular, { color: onBand }]}>
                  ₹{projected.toLocaleString('en-IN')}
                </Text>
              </View>
            </View>
          </View>

          {/* Details. */}
          <Card padding="none">
            {details.map((row, i) => (
              <Fragment key={row.label}>
                {i > 0 ? <Divider /> : null}
                <InfoRow label={row.label} value={row.value} />
              </Fragment>
            ))}
          </Card>

          {/* Emergency contact. */}
          <Card>
            <View style={styles.between}>
              <Text variant="overline" tone="muted">
                {t('profile.emergencyContact')}
              </Text>
              <TextLink onPress={() => setEmergencyOpen(true)}>
                {emergency?.name ? t('common.edit') : t('profile.emergencyAdd')}
              </TextLink>
            </View>
            {emergency?.name ? (
              <View style={styles.gapTight}>
                <Text variant="bodyStrong">{emergency.name}</Text>
                <Text variant="body" tone="muted">
                  {emergency.phone ?? '—'} · {emergency.relation ?? '—'}
                </Text>
              </View>
            ) : (
              <Text variant="body" tone="muted" style={styles.gapTight}>
                {t('profile.emergencyEmpty')}
              </Text>
            )}
          </Card>

          {/* Everything else. */}
          <Card padding="none">
            {links.map((link, i) => (
              <Fragment key={link.href}>
                {i > 0 ? <Divider /> : null}
                <ListRow
                  title={link.label}
                  leading={<LinkIcon icon={link.icon} />}
                  trailing="chevron"
                  onPress={() => router.push(link.href as never)}
                />
              </Fragment>
            ))}
          </Card>

          <Button
            tone="outline"
            size="lg"
            fullWidth
            icon="log-out-outline"
            onPress={() => setConfirmLogout(true)}
          >
            {t('profile.logout')}
          </Button>

          <Tappable
            onPress={() => setConfirmDelete(true)}
            accessibilityRole="button"
            accessibilityLabel={t('profile.deleteAccount')}
            style={[styles.centred, { minHeight: ds.sizes.touchTarget }]}
          >
            <Text variant="body" tone="destructive">
              {t('profile.deleteAccount')}
            </Text>
          </Tappable>
          {deleteError ? (
            <Banner tone="danger" title="Account not deleted" body={deleteError} />
          ) : null}

          <Text variant="caption" tone="muted" style={styles.centredText}>
            {t('profile.version')} {APP_VERSION_LABEL} · Marzi Staff App
          </Text>
        </View>
      </ScrollView>

      <EmergencyContactSheet
        visible={emergencyOpen}
        onClose={() => setEmergencyOpen(false)}
        initial={emergency ?? {}}
        onSaved={() => {
          void qc.invalidateQueries({ queryKey: ['staff-emergency'] });
          toast.show({ message: 'Emergency contact saved', tone: 'success' });
        }}
      />

      <ConfirmDialog
        visible={confirmLogout}
        title="Sign out?"
        body="To sign in again you will need your phone number and a new code."
        confirmLabel="Sign out"
        onConfirm={() => void signOut()}
        onCancel={() => setConfirmLogout(false)}
      />
      <ConfirmDialog
        visible={confirmDelete}
        title="Delete your account?"
        body="This permanently deletes your account and personal data, as the DPDP Act allows. It cannot be undone."
        confirmLabel="Delete my account"
        destructive
        onConfirm={() => void deleteAccount()}
        onCancel={() => setConfirmDelete(false)}
      />
    </SafeAreaView>
  );
}

function StatCell({ label, value }: { label: string; value: string | number }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.statCell}>
      <Text variant="title3" style={styles.tabular}>
        {value}
      </Text>
      <Text variant="caption" tone="muted" style={styles.centredText}>
        {label}
      </Text>
    </View>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  const ds = useDesignSystem();
  return (
    <View
      style={[
        styles.infoRow,
        { paddingHorizontal: ds.sizes.cardPadding, minHeight: ds.sizes.listRowMinHeight },
      ]}
    >
      <Text variant="body" tone="muted">
        {label}
      </Text>
      <Text variant="bodyStrong" style={styles.infoValue}>
        {value}
      </Text>
    </View>
  );
}

function LinkIcon({ icon }: { icon: IconName }) {
  const ds = useDesignSystem();
  return (
    <View style={[styles.linkIcon, { backgroundColor: ds.colors.band }]}>
      <Ionicons name={icon} size={ds.sizes.iconSm} color={ds.colors['primary-ink']} />
    </View>
  );
}

function EmergencyContactSheet({
  visible,
  onClose,
  initial,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  initial: EmergencyContact;
  onSaved: () => void;
}) {
  const ds = useDesignSystem();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(initial.name ?? '');
  const [phone, setPhone] = useState(initial.phone ?? '');
  const [relation, setRelation] = useState(initial.relation ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The sheet mounts with the screen, usually before the saved contact has
  // loaded, so its first values are empty. Fill the fields each time it opens:
  // "Edit" shows the saved contact, and Save can never write a blank form over
  // it. Only on open: a refetch never overwrites what is being typed, and
  // Cancel drops unsaved edits.
  useEffect(() => {
    if (!visible) return;
    setName(initial.name ?? '');
    setPhone(initial.phone ?? '');
    setRelation(initial.relation ?? '');
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refill on open only (see above)
  }, [visible]);

  const canSave = name.trim().length > 0 && phone.trim().length > 0;

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.put('/staff/emergency-contact', { name, phone, relation });
      onSaved();
      onClose();
    } catch (err: unknown) {
      setError(messageOf(err, 'Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.sheetFrame}
      >
        <Pressable
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          onPress={onClose}
          style={[styles.fill, { backgroundColor: `${ds.colors.scrim}80` }]}
        />
        <View
          accessibilityViewIsModal
          style={[
            shadows.sheet,
            {
              backgroundColor: ds.colors.card,
              borderTopLeftRadius: radiusRoles.sheet,
              borderTopRightRadius: radiusRoles.sheet,
              padding: ds.sizes.screenPadding,
              paddingBottom: insets.bottom + ds.sizes.sectionGap,
              gap: ds.sizes.sectionGap,
            },
          ]}
        >
          <Text variant="title3" accessibilityRole="header">
            Emergency contact
          </Text>
          <TextField label="Name" value={name} onChangeText={setName} placeholder="Full name" />
          <TextField
            label="Phone"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            autoComplete="tel"
            placeholder="Phone number"
          />
          <TextField
            label="Relation"
            value={relation}
            onChangeText={setRelation}
            placeholder="Spouse, parent…"
          />
          {error ? <Banner tone="danger" title="Not saved" body={error} /> : null}
          <View style={styles.row}>
            <View style={styles.flex1}>
              <Button tone="outline" fullWidth onPress={onClose}>
                Cancel
              </Button>
            </View>
            <View style={styles.flex1}>
              <Button
                fullWidth
                onPress={() => void save()}
                disabled={!canSave}
                loading={saving}
                accessibilityLabel="Save emergency contact"
              >
                Save
              </Button>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  band: { borderBottomLeftRadius: radiusRoles.panel, borderBottomRightRadius: radiusRoles.panel },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  end: { alignItems: 'flex-end' },
  centred: { alignItems: 'center', justifyContent: 'center' },
  centredText: { textAlign: 'center' },
  gapTight: { gap: 2, marginTop: 8 },
  tabular: { fontVariant: ['tabular-nums'] },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: { width: AVATAR, height: AVATAR },
  avatarBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statRow: { flexDirection: 'row', alignItems: 'stretch' },
  statCell: { flex: 1, alignItems: 'center', paddingVertical: 16, paddingHorizontal: 4, gap: 2 },
  vrule: { width: StyleSheet.hairlineWidth, marginVertical: 12 },
  earnings: { gap: 8 },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    paddingVertical: 10,
  },
  infoValue: { flexShrink: 1, textAlign: 'right' },
  linkIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetFrame: { flex: 1, justifyContent: 'flex-end' },
});
