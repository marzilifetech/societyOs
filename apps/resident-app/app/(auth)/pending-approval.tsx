import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  Button,
  Card,
  Screen,
  ScreenHeader,
  Skeleton,
  Stack,
  Text,
  useDesignSystem,
  useReducedMotion,
} from '@marzi/ui-native';

import { api } from '../../src/lib/api';
import { useAuthStore } from '../../src/store/auth.store';

type Me = { name?: string; phone?: string; status?: string; adminNote?: string };
type ResidentProfile = {
  type?: string;
  documentsStatus?: string;
  flat?: { block?: string | null; number?: string } | null;
  user?: { name?: string } | null;
};

const POLL_MS = 15_000;
const isNotFound = (e: unknown) => (e as { status?: number } | null)?.status === 404;
const flatLabel = (f: ResidentProfile['flat']) =>
  f?.number ? `Flat ${f.block ? `${f.block}-` : ''}${f.number}` : null;

const STEPS = [
  'The society office checks your mobile number and flat.',
  'Once they approve you, the app opens by itself.',
  'If it takes long, please call the society office.',
];

/** A slow pulse while waiting; still when the phone asks for less motion. */
function WaitingMark() {
  const ds = useDesignSystem();
  const reduced = useReducedMotion();
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduced) {
      pulse.setValue(1);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.5, duration: 1200, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 1200, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduced]);

  return (
    <View style={styles.markWrap} accessibilityElementsHidden importantForAccessibility="no">
      <Animated.View style={[styles.mark, { backgroundColor: ds.colors.band, opacity: pulse }]}>
        <Ionicons
          name="hourglass-outline"
          size={ds.sizes.iconXl}
          color={ds.colors['primary-ink']}
        />
      </Animated.View>
    </View>
  );
}

/**
 * Between signing up and being let in: what is still needed (home details,
 * then ID documents), what happens next, and — if the office said no — why.
 * It checks every 15 seconds and opens the app once the resident is approved.
 */
export default function PendingApprovalScreen() {
  const updateUser = useAuthStore((s) => s.updateUser);
  const clearAuth = useAuthStore((s) => s.clearAuth);

  const meQuery = useQuery({
    queryKey: ['auth-me'],
    queryFn: () => api.get<Me>('/auth/me'),
    refetchInterval: POLL_MS,
  });
  const profileQuery = useQuery({
    queryKey: ['resident-profile-pending'],
    queryFn: () => api.get<ResidentProfile>('/residents/me'),
    retry: false,
    refetchInterval: POLL_MS,
  });

  const me = meQuery.data;
  const profile = profileQuery.data;

  useEffect(() => {
    if (!me?.status) return;
    void updateUser({ name: me.name, phone: me.phone, status: me.status });
    // Into the app only once the Resident row exists: the tabs need it, and
    // sending an ACTIVE user without one there bounced them straight back.
    if (me.status === 'ACTIVE' && profile) router.replace('/(tabs)');
  }, [me, profile, updateUser]);

  const checkAgain = () => {
    void meQuery.refetch();
    void profileQuery.refetch();
  };
  const switchNumber = async () => {
    await clearAuth();
    router.replace('/(auth)/society-select');
  };

  const checking = (meQuery.isPending || profileQuery.isPending) && !profile;
  // Only a 404 means "no profile yet". Any other failure is a failed check —
  // sending that resident to fill in their home again would be wrong.
  const needsSetup = profileQuery.isError && isNotFound(profileQuery.error);
  const checkFailed = (profileQuery.isError && !needsSetup && !profile) || (meQuery.isError && !me);
  const rejected = me?.status === 'REJECTED';
  const docsIn = profile?.documentsStatus === 'UPLOADED' || profile?.documentsStatus === 'VERIFIED';

  let title = 'Waiting for approval';
  let subtitle = 'The society office is checking your details.';
  if (rejected) {
    title = 'Not approved';
    subtitle = 'The society office did not approve this sign-up.';
  } else if (needsSetup) {
    title = 'Add your home details';
    subtitle = 'So the society office can confirm you live here.';
  }

  let body;
  if (checking) {
    body = <Skeleton height={160} radius={radiusRoles.card} />;
  } else {
    body = (
      <>
        {checkFailed ? (
          <Banner
            tone="warning"
            title="Your details could not be checked just now."
            body="Please check your connection."
            action={{ label: 'Check again', onPress: checkAgain }}
          />
        ) : null}
        {rejected ? (
          <Banner
            tone="danger"
            title="The office’s reason"
            body={me?.adminNote || 'Please call the society office to ask why.'}
          />
        ) : null}
        {profile ? (
          <Card padding="lg">
            <Stack gap="xs">
              <Text variant="headline">{profile.user?.name ?? me?.name ?? 'Resident'}</Text>
              {flatLabel(profile.flat) ? (
                <Text variant="body" tone="muted">
                  {flatLabel(profile.flat)}
                </Text>
              ) : null}
              <Text variant="body" tone="muted">
                {profile.type === 'OWNER' ? 'Owner' : 'Tenant'}
              </Text>
            </Stack>
          </Card>
        ) : null}
        {!rejected && !checkFailed ? (
          <Card padding="lg">
            <Stack gap="sm">
              <Text variant="headline" accessibilityRole="header">
                What happens next
              </Text>
              {STEPS.map((step, i) => (
                <View key={step} style={styles.step}>
                  <Text variant="bodyStrong">{`${i + 1}.`}</Text>
                  <Text variant="body" style={styles.flex1}>
                    {step}
                  </Text>
                </View>
              ))}
            </Stack>
          </Card>
        ) : null}
        <Stack gap="sm">
          {/* Home details come first: the documents hang on the Resident row
              they create, and uploading before it existed failed. */}
          {needsSetup ? (
            <Button
              icon="home-outline"
              fullWidth
              onPress={() => router.push('/(auth)/profile-setup')}
            >
              Add home details
            </Button>
          ) : null}
          {profile && !docsIn ? (
            <Button
              icon="document-attach-outline"
              tone={rejected ? 'outline' : 'primary'}
              fullWidth
              onPress={() => router.push('/(auth)/documents')}
            >
              Upload ID documents
            </Button>
          ) : null}
          <Button tone="outline" fullWidth onPress={() => void switchNumber()}>
            Use another number
          </Button>
        </Stack>
        <Text variant="caption" tone="muted" style={styles.center}>
          This page checks every 15 seconds and opens the app once you are approved.
        </Text>
      </>
    );
  }

  return (
    <Screen
      header={<ScreenHeader variant="large" title={title} subtitle={subtitle} />}
      onRefresh={checkAgain}
      refreshing={(meQuery.isRefetching || profileQuery.isRefetching) && !meQuery.isPending}
    >
      {rejected ? null : <WaitingMark />}
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  markWrap: { alignItems: 'center', paddingVertical: 8 },
  mark: {
    width: 96,
    height: 96,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  step: { flexDirection: 'row', gap: 8 },
  flex1: { flex: 1 },
  center: { textAlign: 'center' },
});
