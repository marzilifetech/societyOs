import { Redirect } from 'expo-router';

import { ComingSoonScreen } from '../../src/components/ComingSoonScreen';
import { UNFINISHED_SCREENS_ENABLED } from '../../src/lib/features';

// Gated off on iOS (App Review: placeholder / developer screen) — see src/lib/features.ts.
export default function TravelScreenGate() {
  if (!UNFINISHED_SCREENS_ENABLED) return <Redirect href={'/(tabs)' as any} />;
  return <TravelScreen />;
}

function TravelScreen() {
  return (
    <ComingSoonScreen
      title="Travel"
      message="Travel pause isn't available in your community yet. We'll notify you when it launches."
    />
  );
}
