import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router, type Href } from 'expo-router';
import { Fragment, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  BottomSheet,
  Button,
  Card,
  ConfirmDialog,
  Divider,
  ListRow,
  Screen,
  ScreenHeader,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import { swallow } from '@societyos/mobile-core';

import { api } from '../../src/lib/api';
import { APP_NAME, APP_VERSION_LABEL } from '../../src/lib/app-version';
import { UNFINISHED_ROUTES, UNFINISHED_SCREENS_ENABLED } from '../../src/lib/features';
import { PRIVACY_POLICY_URL, SUPPORT_EMAIL, SUPPORT_URL, openWebPage } from '../../src/lib/links';
import { useAuthStore } from '../../src/store/auth.store';

type IoniconName = keyof typeof Ionicons.glyphMap;

type Item = {
  icon: IoniconName;
  label: string;
  /** An app route, or an https:// page opened in the in-app browser. */
  route: string;
  description: string;
};

type Section = { title: string; items: Item[] };

/**
 * Settings is the resident's single map of "everything about me and my home":
 * account-level places (family, vehicles, property, documents, dues, help)
 * that were otherwise reachable only from an unrelated entry point, grouped
 * in short labelled sections as platform settings are.
 */
const ALL_SECTIONS: Section[] = [
  {
    title: 'Account',
    items: [
      {
        icon: 'person-outline',
        label: 'Personal details',
        route: '/profile/edit',
        description: 'Your name and email',
      },
      {
        icon: 'people-outline',
        label: 'Family members',
        route: '/family',
        description: 'People living with you',
      },
      {
        // Nothing linked here before, so the family "Emergency contact"
        // switch led to a screen no one could open.
        icon: 'call-outline',
        label: 'Emergency contacts',
        route: '/security',
        description: 'Family, security and national numbers',
      },
      {
        icon: 'car-outline',
        label: 'Vehicles',
        route: '/vehicles',
        description: 'Cars and bikes registered to your flat',
      },
      {
        icon: 'home-outline',
        label: 'My property',
        route: '/property',
        description: 'Flat details and ownership',
      },
      {
        icon: 'construct-outline',
        label: 'Domestic help',
        route: '/domestic-help',
        description: 'Maids, cooks and drivers',
      },
      {
        icon: 'document-text-outline',
        label: 'Documents',
        route: '/documents',
        description: 'KYC and society paperwork',
      },
    ],
  },
  {
    title: 'Preferences',
    items: [
      {
        icon: 'notifications-outline',
        label: 'Notifications',
        route: '/settings/notifications',
        description: 'Choose what you get alerted about',
      },
      {
        icon: 'eye-outline',
        label: 'Accessibility',
        route: '/settings/accessibility',
        description: 'Larger text and higher contrast',
      },
      {
        icon: 'language-outline',
        label: 'Language',
        route: '/settings/language',
        description: 'Change the app language',
      },
    ],
  },
  {
    title: 'Bills & services',
    items: [
      {
        icon: 'card-outline',
        label: 'Maintenance & dues',
        route: '/maintenance',
        description: 'Bills, dues and what you have paid',
      },
      {
        icon: 'repeat-outline',
        label: 'Milk & newspaper',
        route: '/subscriptions',
        description: 'Daily deliveries you have set up',
      },
    ],
  },
  {
    title: 'Help & support',
    items: [
      {
        icon: 'help-buoy-outline',
        label: 'Help & contact',
        route: SUPPORT_URL,
        description: `Answers to common questions, or email ${SUPPORT_EMAIL}`,
      },
      {
        icon: 'shield-checkmark-outline',
        label: 'Privacy policy',
        route: PRIVACY_POLICY_URL,
        description: 'What we collect and how we protect it',
      },
      {
        icon: 'chatbubble-ellipses-outline',
        label: 'Send feedback',
        route: '/feedback',
        description: 'Tell us what could be better',
      },
      {
        icon: 'medkit-outline',
        label: 'Notifications not arriving?',
        route: '/profile/notification-troubleshoot',
        description: 'Step-by-step fixes for missing alerts',
      },
      {
        icon: 'flask-outline',
        label: 'Test my notifications',
        route: '/settings/notification-test',
        description: 'Check alerts work on this phone',
      },
    ],
  },
];

// Placeholder / developer rows are gated by UNFINISHED_SCREENS_ENABLED (off on iOS).
const SECTIONS = ALL_SECTIONS.map((section) => ({
  ...section,
  items: section.items.filter(
    (item) => UNFINISHED_SCREENS_ENABLED || !UNFINISHED_ROUTES.has(item.route),
  ),
})).filter((section) => section.items.length > 0);

function initialsOf(name: string): string | null {
  const parts = name.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || null;
}

const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'));

export default function SettingsScreen() {
  const ds = useDesignSystem();
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const user = useAuthStore((s) => s.user);
  const [asking, setAsking] = useState<'sign-out' | 'delete' | null>(null);

  // The name as it is now (shared with Home, Profile and Edit profile). The
  // sign-in copy kept showing the old name after an edit.
  const { data: profile } = useQuery<{ user?: { name?: string | null } }>({
    queryKey: ['resident-profile'],
    queryFn: () => api.get('/residents/me'),
  });
  const displayName = profile?.user?.name?.trim() || user?.name?.trim() || '';
  const initials = displayName ? initialsOf(displayName) : null;

  const go = (route: string) => {
    void swallow(() => Haptics.selectionAsync());
    if (route.startsWith('https://')) {
      openWebPage(route);
      return;
    }
    router.push(route as Href);
  };

  const signOut = async () => {
    setAsking(null);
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

  return (
    <Screen header={<ScreenHeader variant="large" title="Settings" onBack={back} />}>
      {/* Whose settings these are. */}
      <Card accessibilityLabel="Edit your personal details" onPress={() => go('/profile/edit')}>
        <View style={styles.identity}>
          <View style={[styles.avatar, { backgroundColor: ds.colors['band-subtle'] }]}>
            {initials ? (
              <Text variant="headline" style={{ color: ds.colors['primary-ink'] }}>
                {initials}
              </Text>
            ) : (
              <Ionicons name="person" size={24} color={ds.colors['primary-ink']} />
            )}
          </View>
          <View style={styles.flex1}>
            <Text variant="headline" numberOfLines={1}>
              {displayName || 'Your profile'}
            </Text>
            {user?.phone ? (
              <Text variant="caption" tone="muted" numberOfLines={1}>
                {user.phone}
              </Text>
            ) : null}
          </View>
          <Ionicons name="chevron-forward" size={20} color={ds.colors['muted-foreground']} />
        </View>
      </Card>

      {SECTIONS.map((section) => (
        <View key={section.title} style={styles.section}>
          <Text variant="overline" tone="muted">
            {section.title}
          </Text>
          <Card padding="none">
            {section.items.map((item, i) => (
              <Fragment key={item.route}>
                {i > 0 ? <Divider /> : null}
                <ListRow
                  title={item.label}
                  subtitle={item.description}
                  leading={iconCircle(item.icon)}
                  trailing="chevron"
                  onPress={() => go(item.route)}
                />
              </Fragment>
            ))}
          </Card>
        </View>
      ))}

      <View style={styles.section}>
        <Text variant="overline" tone="muted">
          Account actions
        </Text>
        <Card padding="none">
          <ListRow
            title="Sign out"
            subtitle="Sign back in anytime with your phone number"
            leading={iconCircle('log-out-outline')}
            onPress={() => setAsking('sign-out')}
          />
          <Divider />
          <ListRow
            title="Delete account"
            subtitle="Permanently remove your data from this society"
            leading={iconCircle('trash-outline', true)}
            onPress={() => setAsking('delete')}
          />
        </Card>
      </View>

      <Text
        variant="caption"
        tone="muted"
        style={styles.centerText}
        accessibilityLabel={`${APP_NAME}, version ${APP_VERSION_LABEL}`}
      >
        {APP_NAME} · {APP_VERSION_LABEL}
      </Text>

      <ConfirmDialog
        testID="sign-out-dialog"
        visible={asking === 'sign-out'}
        title="Sign out?"
        body={`You will need your phone number to sign back in to ${APP_NAME}.`}
        confirmLabel="Sign out"
        cancelLabel="Stay signed in"
        onConfirm={() => void signOut()}
        onCancel={() => setAsking(null)}
      />
      <DeleteAccountSheet visible={asking === 'delete'} onClose={() => setAsking(null)} />
    </Screen>
  );
}

/**
 * Deletes the account on the spot via POST /auth/delete, which anonymises
 * the resident, removes their KYC documents and revokes the session. App
 * Store Guideline 5.1.1(v) requires in-app deletion. On failure the resident
 * stays signed in and is told, in the sheet, so a deletion that did not
 * happen is never claimed.
 */
function DeleteAccountSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const remove = useMutation<unknown, Error>({
    mutationFn: () => api.post('/auth/delete', {}),
    onSuccess: async () => {
      onClose();
      await clearAuth();
      router.replace('/(auth)/society-select');
    },
  });

  return (
    <BottomSheet
      testID="delete-sheet"
      visible={visible}
      title="Delete your account?"
      onClose={onClose}
      closeLabel="Keep my account"
    >
      <View style={styles.sheet}>
        <Text variant="body">
          This permanently deletes your account and removes your profile, family members, vehicles
          and documents from your society. It cannot be undone.
        </Text>
        {remove.isError ? (
          <Banner
            tone="danger"
            title="Your account was not deleted"
            body={`Please check your connection and try again, or email ${SUPPORT_EMAIL}.`}
          />
        ) : null}
        <Button
          tone="destructive"
          fullWidth
          loading={remove.isPending}
          disabled={remove.isPending}
          onPress={() => remove.mutate()}
        >
          Delete my account
        </Button>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 52,
    height: 52,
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
  sheet: { gap: 16 },
  centerText: { textAlign: 'center' },
});
