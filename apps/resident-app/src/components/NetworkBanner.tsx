import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';

import { OfflineBanner } from '@marzi/ui-native';

/**
 * "No internet connection" above every screen while the phone is offline —
 * the shared OfflineBanner, shown from NetInfo.
 *
 * Only `isConnected === false` counts. `null` is NetInfo's "I do not know
 * yet", the normal state for the first moments after a cold start; read as
 * offline, it flashed the banner at everyone on launch, which teaches people
 * to ignore it the one time it is true.
 */
export function NetworkBanner() {
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsOffline(state.isConnected === false);
    });
    return unsubscribe;
  }, []);

  return isOffline ? <OfflineBanner /> : null;
}
