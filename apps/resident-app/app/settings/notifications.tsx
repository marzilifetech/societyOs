import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Fragment, useMemo } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Badge,
  Banner,
  Button,
  Card,
  Divider,
  ErrorState,
  ListRow,
  Screen,
  ScreenHeader,
  Skeleton,
  SwitchRow,
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { swallow } from '@societyos/mobile-core';

import { useNotificationPermission } from '../../src/hooks/useNotificationPermission';
import { api } from '../../src/lib/api';
import { UNFINISHED_SCREENS_ENABLED } from '../../src/lib/features';
import { openNotificationSettings } from '../../src/lib/push';

type Preference = {
  key: string;
  label: string;
  description: string;
  importance: string;
  mutable: boolean;
  enabled: boolean;
};

const PREFS_KEY = ['notification-preferences'] as const;

/**
 * Topic grouping. The backend returns a flat list of categories ordered by
 * internal importance, which reads as a wall of switches. Residents think in
 * terms of where the alert comes from (the gate, their home, the society), so
 * we group on that. A category the backend adds later still shows, under
 * "Other".
 */
const GROUPS: { title: string; caption: string; keys: string[] }[] = [
  {
    title: 'At your gate',
    caption: 'Who is arriving and what needs your approval',
    keys: ['visitors_gate', 'deliveries', 'daily_help', 'family_vehicle'],
  },
  {
    title: 'Your home',
    caption: 'Requests you raised and money you owe',
    keys: ['complaints', 'payments_dues'],
  },
  {
    title: 'Society updates',
    caption: 'Notices and community activity',
    keys: ['notices', 'community'],
  },
];

const back = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

export default function NotificationSettingsScreen() {
  const ds = useDesignSystem();
  const toast = useToast();
  const qc = useQueryClient();
  const { status: permission, refresh: refreshPermission } = useNotificationPermission();

  const query = useQuery<Preference[]>({
    queryKey: PREFS_KEY,
    queryFn: () => api.get<Preference[]>('/notifications/preferences'),
  });

  /**
   * A switch saves the moment it is flipped: a Save button lost every change
   * when the resident backed out. The switch moves at once (optimistic); a
   * failed save puts it back and says so.
   */
  const save = useMutation<void, Error, { key: string; enabled: boolean }, { prev?: Preference[] }>(
    {
      mutationFn: ({ key, enabled }) =>
        api.patch<void>('/notifications/preferences', { prefs: [{ category: key, enabled }] }),
      onMutate: async ({ key, enabled }) => {
        await qc.cancelQueries({ queryKey: PREFS_KEY });
        const prev = qc.getQueryData<Preference[]>(PREFS_KEY);
        qc.setQueryData<Preference[]>(PREFS_KEY, (old) =>
          old?.map((p) => (p.key === key ? { ...p, enabled } : p)),
        );
        return { prev };
      },
      onError: (err, _vars, ctx) => {
        if (ctx?.prev) qc.setQueryData(PREFS_KEY, ctx.prev);
        void swallow(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
        toast.show({
          tone: 'danger',
          message: `Not saved. ${err.message || 'Please try again.'}`,
        });
      },
      onSuccess: () => toast.show({ tone: 'success', message: 'Saved.' }),
      onSettled: () => qc.invalidateQueries({ queryKey: PREFS_KEY }),
    },
  );

  const prefs = useMemo(() => query.data ?? [], [query.data]);
  const { groups, alwaysOn, other } = useMemo(() => {
    const byKey = new Map(prefs.map((p) => [p.key, p]));
    const claimed = new Set(GROUPS.flatMap((g) => g.keys));
    return {
      groups: GROUPS.map((g) => ({
        ...g,
        items: g.keys.map((k) => byKey.get(k)).filter((p): p is Preference => !!p && p.mutable),
      })).filter((g) => g.items.length > 0),
      alwaysOn: prefs.filter((p) => !p.mutable),
      other: prefs.filter((p) => p.mutable && !claimed.has(p.key)),
    };
  }, [prefs]);

  // Category switches mean nothing while the phone blocks every alert.
  const blocked = permission === 'denied' || permission === 'undetermined';

  const toggle = (pref: Preference, next: boolean) => {
    void swallow(() => Haptics.selectionAsync());
    save.mutate({ key: pref.key, enabled: next });
  };

  const enablePermission = async () => {
    await openNotificationSettings();
    // The hook re-checks on foreground too; refresh now so the banner clears
    // the moment the resident comes back.
    refreshPermission();
  };

  const switches = (items: Preference[]) =>
    items.map((p, i) => (
      <Fragment key={p.key}>
        {i > 0 ? <Divider /> : null}
        <SwitchRow
          label={p.label}
          description={p.description || undefined}
          value={p.enabled}
          onValueChange={(next) => toggle(p, next)}
          disabled={blocked}
        />
      </Fragment>
    ));

  let body;
  if (query.isPending) {
    body = (
      <>
        <Skeleton height={140} radius={radiusRoles.card} />
        <Skeleton height={140} radius={radiusRoles.card} />
      </>
    );
  } else if (query.isError && !query.data) {
    body = <ErrorState onRetry={() => void query.refetch()} />;
  } else {
    body = (
      <>
        {groups.map((g) => (
          <View key={g.title} style={styles.section}>
            <Text variant="headline">{g.title}</Text>
            <Text variant="caption" tone="muted">
              {g.caption}
            </Text>
            <Card padding="none">{switches(g.items)}</Card>
          </View>
        ))}

        {other.length > 0 ? (
          <View style={styles.section}>
            <Text variant="headline">Other</Text>
            <Card padding="none">{switches(other)}</Card>
          </View>
        ) : null}

        {alwaysOn.length > 0 ? (
          <View style={styles.section}>
            <Text variant="headline">Always on</Text>
            <Text variant="caption" tone="muted">
              Safety and account alerts stay on so you never miss an emergency.
            </Text>
            <Card padding="none">
              {alwaysOn.map((p, i) => (
                <Fragment key={p.key}>
                  {i > 0 ? <Divider /> : null}
                  <ListRow
                    title={p.label}
                    subtitle={p.description || undefined}
                    trailing={<Badge tone="warning">Always</Badge>}
                  />
                </Fragment>
              ))}
            </Card>
          </View>
        ) : null}
      </>
    );
  }

  const linkIcon = (name: keyof typeof Ionicons.glyphMap) => (
    <Ionicons name={name} size={20} color={ds.colors['primary-ink']} />
  );

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Notifications"
          subtitle="Changes save at once. Urgent safety alerts cannot be switched off."
          onBack={back}
        />
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      {blocked ? (
        <View style={styles.section}>
          <Banner
            tone="warning"
            title="Notifications are turned off"
            body={`${
              Platform.OS === 'android' ? 'Android' : 'iOS'
            } is blocking alerts from this app, so none of the settings below apply yet.`}
          />
          <Button icon="notifications-outline" fullWidth onPress={() => void enablePermission()}>
            Turn on notifications
          </Button>
        </View>
      ) : null}

      {body}

      {/* Where to go when alerts misbehave. */}
      <Card padding="none">
        {/* The test screen is off on iOS (it redirects home), so its row is too. */}
        {UNFINISHED_SCREENS_ENABLED ? (
          <>
            <ListRow
              title="Test my notifications"
              leading={linkIcon('flask-outline')}
              trailing="chevron"
              onPress={() => router.push('/settings/notification-test')}
            />
            <Divider />
          </>
        ) : null}
        <ListRow
          title="Notifications not arriving?"
          leading={linkIcon('medkit-outline')}
          trailing="chevron"
          onPress={() => router.push('/profile/notification-troubleshoot')}
        />
        <Divider />
        <ListRow
          title="System notification settings"
          subtitle="Opens your phone’s settings"
          leading={linkIcon('settings-outline')}
          trailing="chevron"
          onPress={() => void Linking.openSettings()}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
});
