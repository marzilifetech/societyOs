import { Stack } from 'expo-router';

import { useDesignSystem } from '@marzi/ui-native';

/**
 * The community stack. Notices, Training and Recognition draw their own
 * header, like every other staff screen; the rest keep the native one, now coloured from the design system
 * (it was hard-coded white, a bright bar across the top in dark mode).
 */
export default function CommunityLayout() {
  const ds = useDesignSystem();
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerTitle: 'Community',
        headerStyle: { backgroundColor: ds.colors.card },
        headerTintColor: ds.colors['primary-ink'],
        headerTitleStyle: { fontWeight: '700', color: ds.colors.foreground },
      }}
    >
      <Stack.Screen name="notices" options={{ headerShown: false }} />
      <Stack.Screen name="messages" options={{ headerShown: false }} />
      <Stack.Screen name="messages/[groupId]" options={{ headerShown: false }} />
      <Stack.Screen name="training" options={{ headerShown: false }} />
      <Stack.Screen name="recognition" options={{ headerShown: false }} />
    </Stack>
  );
}
