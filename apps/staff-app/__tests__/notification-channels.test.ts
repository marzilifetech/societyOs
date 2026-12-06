/**
 * The Android notification channels' brand colour (the LED / accent an SOS
 * alert lights up in) comes from the design tokens, on both creation paths:
 * the Kotlin bridge the config plugin writes, which runs before any JS, and
 * the JS fallback in src/lib/notifications.ts.
 *
 * What would make these fail: either path keeping a hard-coded colour (both
 * carried the pre-rebrand #821A52 after the brand moved), or the two paths
 * disagreeing — Android locks a channel's settings to whichever creates it
 * first, so a disagreement shows up only on some phones.
 */
import { BRAND_PRIMARY } from '@marzi/tokens';

const mockSetChannel = jest.fn().mockResolvedValue(null);
jest.mock('expo-notifications', () => ({
  setNotificationChannelAsync: (...args: unknown[]) => mockSetChannel(...args),
  setNotificationChannelGroupAsync: jest.fn().mockResolvedValue(null),
  deleteNotificationChannelAsync: jest.fn().mockResolvedValue(null),
  AndroidImportance: { MAX: 5, HIGH: 4, DEFAULT: 3, LOW: 2, MIN: 1 },
  AndroidNotificationVisibility: { PUBLIC: 1, PRIVATE: 0, SECRET: -1 },
}));
jest.mock('../src/lib/native-notifications', () => ({ nativeChannelsReady: false }));
jest.mock('../src/lib/api', () => ({ api: {} }));
jest.mock('../src/lib/query-client', () => ({ clearQueryCache: jest.fn() }));

import { setupAndroidChannels } from '../src/lib/notifications';

it('the JS fallback lights SOS alerts in the brand colour from the tokens', async () => {
  await setupAndroidChannels();
  const sos = mockSetChannel.mock.calls.find(([id]) => id === 'emergency_sos');
  expect(sos?.[1]).toMatchObject({ enableLights: true, lightColor: BRAND_PRIMARY });
});

it('the Kotlin bridge uses the same colour, as an opaque ARGB literal', () => {
  const { CHANNELS_KT } = require('../plugins/withNativeNotifications') as {
    CHANNELS_KT: string;
  };
  const argb = `0xFF${BRAND_PRIMARY.slice(1).toUpperCase()}`;
  expect(CHANNELS_KT).toContain(`private const val BRAND_COLOR = ${argb}.toInt()`);
});
