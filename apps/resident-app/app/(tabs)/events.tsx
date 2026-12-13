import { Redirect } from 'expo-router';

/**
 * The old society Events tab.
 *
 * The resident app shows Marzi's events only; society events stay with the
 * society's admin. Links to this screen still exist — in pushes already on
 * phones, in the notifications inbox — so it lands on Marzi events.
 */
export default function OldEventsTab() {
  return <Redirect href="/(tabs)/marzi" />;
}
