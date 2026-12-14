import { Redirect, Stack } from 'expo-router';

import { useDesignSystem } from '@marzi/ui-native';

import { HEALTH_ENABLED } from '../../src/lib/features';

/**
 * The Doctor Portal is part of the gated health module (see
 * src/lib/features.ts). While HEALTH_ENABLED is false — every Play build —
 * these routes are unreachable: they redirect home, so the Play Health Apps
 * Declaration can be answered truthfully. Each screen draws its own header;
 * the background follows the palette (it was hard-coded white).
 */
export default function DoctorLayout() {
  const ds = useDesignSystem();
  if (!HEALTH_ENABLED) return <Redirect href={'/(tabs)' as never} />;
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: ds.colors.background },
      }}
    />
  );
}
