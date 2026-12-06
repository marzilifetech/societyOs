import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useEffect, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text, useDesignSystem } from '@marzi/ui-native';

import i18nInstance from '../../src/lib/i18n';
import { appNavigator } from '../../src/lib/navigation';
import { useLockStore } from '../../src/store/lock.store';
import { useSettingsStore } from '../../src/store/settings.store';

type TabIconName = ComponentProps<typeof Ionicons>['name'];

/** The count badge's diameter; its digits use the 12px floor (fontXs). */
const BADGE_SIZE = 20;

function Badge({ count }: { count: number }) {
  const ds = useDesignSystem();
  if (!count || count <= 0) return null;
  return (
    <View
      style={{
        position: 'absolute',
        top: -4,
        right: -12,
        minWidth: BADGE_SIZE,
        height: BADGE_SIZE,
        borderRadius: BADGE_SIZE / 2,
        backgroundColor: ds.colors.destructive,
        paddingHorizontal: 4,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        weight={700}
        maxFontSizeMultiplier={1}
        style={{
          color: ds.colors['destructive-foreground'],
          fontSize: ds.sizes.fontXs,
          lineHeight: BADGE_SIZE - 4,
        }}
      >
        {count > 9 ? '9+' : count}
      </Text>
    </View>
  );
}

/** Icon only — labels use the tab bar’s label slot so they aren’t squeezed into the icon area. */
function TabIcon({
  name,
  focusedName,
  focused,
  color,
  badge,
}: {
  name: TabIconName;
  focusedName: TabIconName;
  focused: boolean;
  color: string;
  badge?: number;
}) {
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={focused ? focusedName : name} size={focused ? 24 : 22} color={color} />
      <Badge count={badge ?? 0} />
    </View>
  );
}

function TabLabel({ text, focused, color }: { text: string; focused: boolean; color: string }) {
  const ds = useDesignSystem();
  return (
    <Text
      numberOfLines={1}
      weight={focused ? 600 : 500}
      style={[
        styles.label,
        // 14/17 overflowed the tab bar's content box: 4 (icon margin) + 24
        // (icon) + 2 + 17 (label) = 47px inside a 50px slot, before React
        // Navigation's own item padding — so descenders and the whole last
        // line were clipped ("Home"/"Profile" cut in half on device).
        // 12/15 (fontXs, the design system's floor) is also the conventional
        // tab-label size.
        { color, fontSize: ds.sizes.fontXs },
      ]}
    >
      {text}
    </Text>
  );
}

/**
 * React Navigation calls `tabBarLabel` as a plain function, not as a
 * component, so the hook-using label is returned as an element.
 */
function tabBarLabel(text: string) {
  return ({ focused, color }: { focused: boolean; color: string }) => (
    <TabLabel text={text} focused={focused} color={color} />
  );
}

export default function TabLayout() {
  const { t } = useTranslation(undefined, { i18n: i18nInstance });
  const ds = useDesignSystem();
  const badges = useSettingsStore((s) => s.badges);
  const insets = useSafeAreaInsets();
  const locked = useLockStore((s) => s.locked);

  // The signed-in shell is ready for navigation from outside the screen tree
  // (notification taps) once it is mounted AND unlocked — never on top of the
  // PIN lock. Held taps run now; see lib/navigation.ts.
  useEffect(() => (locked ? undefined : appNavigator.markReady()), [locked]);

  // Honour the device's safe-area inset (home indicator on iPhone, gesture
  // pill on Android). Previously paddingBottom was a hardcoded 10px, which
  // OVERRODE React Navigation's auto safe-area handling — on devices with
  // a non-zero bottom inset the system pill drew on top of the tab content,
  // leaving a visible "line" at the bottom of the screen. We also flatten
  // the default top hairline (borderTopWidth=0): it was near-invisible in
  // dark mode but turned into a stark horizontal line once light became
  // the default theme.
  const bottomPad = Math.max(insets.bottom, 8);
  // 56 left only 50px of content once paddingTop was applied, which the
  // icon + label stack did not fit into (see tabBarLabel below). 62 gives
  // the stack ~8px of headroom so labels are never clipped, on top of the
  // device's own bottom inset.
  const tabBarHeight = 62 + bottomPad;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: true,
        // Ink, not the fill: on the dark bar the ink role lifts to rose, where
        // maroon text would fail contrast.
        tabBarActiveTintColor: ds.colors['primary-ink'],
        tabBarInactiveTintColor: ds.colors['muted-foreground'],
        tabBarIconStyle: { marginTop: 4 },
        tabBarStyle: {
          height: tabBarHeight,
          paddingTop: 6,
          paddingBottom: bottomPad,
          paddingHorizontal: 0,
          backgroundColor: ds.colors.card,
          borderTopWidth: 0,
          elevation: 0,
          shadowOpacity: 0,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.home'),
          tabBarLabel: tabBarLabel(t('tabs.home')),
          tabBarIcon: ({ focused, color }) => (
            <TabIcon name="home-outline" focusedName="home" focused={focused} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="attendance"
        options={{
          title: t('tabs.duty'),
          tabBarLabel: tabBarLabel(t('tabs.duty')),
          tabBarIcon: ({ focused, color }) => (
            <TabIcon
              name="clipboard-outline"
              focusedName="clipboard"
              focused={focused}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="tasks"
        options={{
          title: t('tabs.tasks'),
          tabBarLabel: tabBarLabel(t('tabs.tasks')),
          tabBarIcon: ({ focused, color }) => (
            <TabIcon
              name="checkmark-circle-outline"
              focusedName="checkmark-circle"
              focused={focused}
              color={color}
              badge={badges.tasks}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('tabs.profile'),
          tabBarLabel: tabBarLabel(t('tabs.profile')),
          tabBarIcon: ({ focused, color }) => (
            <TabIcon name="person-outline" focusedName="person" focused={focused} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  label: { lineHeight: 15, marginTop: 2, textAlign: 'center' },
});
