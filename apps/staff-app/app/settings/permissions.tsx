import type { Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { StatusTone } from '@marzi/ui-core';
import { Button, ListRow, StatusChip, Text, useDesignSystem } from '@marzi/ui-native';

import { RowIcon, SettingsGroup } from '../../src/components/settings/SettingsGroup';
import { AppHeader } from '../../src/components/ui/AppHeader';
import {
  checkPermission,
  ensurePermission,
  openAppSettings,
  type PermissionKind,
  type PermissionOutcome,
} from '../../src/lib/permissions';

/**
 * Every permission the app uses, why, and the fix for any that is off.
 *
 * Permissions used to surface only at the moment they failed, so a guard whose
 * location was blocked had no way to learn that was why check-in kept
 * refusing. A guard with the camera blocked cannot log a gate entry, and
 * nobody finds out until someone is standing at the gate; checking all four
 * before a shift is the point.
 */
const ITEMS: {
  kind: PermissionKind;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  why: string;
}[] = [
  {
    kind: 'notifications',
    icon: 'notifications-outline',
    title: 'Notifications',
    why: 'New tasks, gate entries and emergencies reach you here first.',
  },
  {
    kind: 'location',
    icon: 'location-outline',
    title: 'Location',
    why: 'Confirms you are on premises at check-in, and is attached to an SOS.',
  },
  {
    kind: 'camera',
    icon: 'camera-outline',
    title: 'Camera',
    why: 'Visitor photos, before and after task proof, and scanning gate passes.',
  },
  {
    kind: 'photos',
    icon: 'images-outline',
    title: 'Photos',
    why: 'Attaching an existing photo or document to a task or upload.',
  },
];

const STATE: Record<PermissionOutcome, { label: string; tone: StatusTone }> = {
  granted: { label: 'Allowed', tone: 'success' },
  denied: { label: 'Not allowed', tone: 'warning' },
  blocked: { label: 'Blocked', tone: 'danger' },
  unavailable: { label: 'Unavailable', tone: 'neutral' },
};

export default function PermissionsScreen() {
  const ds = useDesignSystem();
  const [state, setState] = useState<Partial<Record<PermissionKind, PermissionOutcome>>>({});
  const [busy, setBusy] = useState<PermissionKind | null>(null);

  const refresh = useCallback(async () => {
    const entries = await Promise.all(
      ITEMS.map(async (i) => [i.kind, (await checkPermission(i.kind)).outcome] as const),
    );
    setState(Object.fromEntries(entries));
  }, []);

  // Re-read on return: the fix for a blocked permission happens in the phone's
  // settings app, so coming back is the only way this screen learns of it.
  useEffect(() => {
    void refresh();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const handleFix = async (kind: PermissionKind) => {
    setBusy(kind);
    try {
      await ensurePermission(kind, { withRationale: false });
      await refresh();
    } finally {
      setBusy(null);
    }
  };

  const anyBlocked = Object.values(state).some((s) => s === 'blocked');

  return (
    <SafeAreaView
      testID="staff-permissions"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title="Permissions" />
      <ScrollView contentContainerStyle={[styles.content, { padding: ds.sizes.screenPadding }]}>
        <Text variant="body" tone="muted">
          The app asks for these only when it needs them. Anything not allowed stops the matching
          part of your work from going through.
        </Text>
        <SettingsGroup>
          {ITEMS.map((item) => {
            const outcome = state[item.kind];
            const meta = outcome ? STATE[outcome] : null;
            const fixable = outcome === 'denied' || outcome === 'blocked';
            return (
              <View key={item.kind} style={[styles.item, { padding: ds.sizes.cardPadding }]}>
                <View style={styles.row}>
                  <RowIcon icon={item.icon} />
                  <View style={styles.flex1}>
                    <Text variant="bodyStrong">{item.title}</Text>
                    <Text variant="caption" tone="muted">
                      {item.why}
                    </Text>
                  </View>
                  {meta ? <StatusChip tone={meta.tone}>{meta.label}</StatusChip> : null}
                </View>
                {fixable ? (
                  <View style={styles.fix}>
                    <Button
                      size="sm"
                      tone={outcome === 'blocked' ? 'outline' : 'primary'}
                      loading={busy === item.kind}
                      disabled={busy === item.kind}
                      accessibilityLabel={
                        outcome === 'blocked'
                          ? `Open phone settings for ${item.title.toLowerCase()}`
                          : `Allow ${item.title.toLowerCase()}`
                      }
                      onPress={() => void handleFix(item.kind)}
                    >
                      {outcome === 'blocked'
                        ? 'Open phone settings'
                        : `Allow ${item.title.toLowerCase()}`}
                    </Button>
                  </View>
                ) : null}
              </View>
            );
          })}
        </SettingsGroup>
        {anyBlocked ? (
          <SettingsGroup>
            <ListRow
              leading={<RowIcon icon="settings-outline" />}
              title="Open this app in phone settings"
              trailing="chevron"
              onPress={() => void openAppSettings()}
            />
          </SettingsGroup>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  content: { gap: 16 },
  item: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fix: { alignSelf: 'flex-start' },
});
