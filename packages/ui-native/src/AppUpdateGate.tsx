import { useState } from 'react';
import { Linking } from 'react-native';

import type { AppUpdateGateProps } from '@marzi/ui-core';

import { AppUpdateBanner } from './AppUpdateBanner';
import { Button } from './Button';
import { FullScreenMessage } from './FullScreenMessage';
import { Text } from './Text';

/**
 * The update gate. Renders one of three things:
 *
 *   none / unknown → the app alone (a failed policy fetch must never block)
 *   flexible       → the app, with a dismissible banner above it
 *   immediate      → a full-screen blocker INSTEAD of the app
 *
 * The blocker has one large action and no "Skip", matching Google Play's
 * IMMEDIATE in-app update. Fetching the policy stays in each app
 * (`useAppUpdate`), which knows its own version code.
 */
export function AppUpdateGate({ policy, appName, children }: AppUpdateGateProps) {
  if (policy?.level === 'immediate') {
    return (
      <UpdateRequired appName={appName} url={policy.updateUrl} message={policy.updateMessage} />
    );
  }
  return (
    <>
      {policy?.level === 'flexible' ? (
        <AppUpdateBanner url={policy.updateUrl} message={policy.updateMessage} />
      ) : null}
      {children}
    </>
  );
}

function UpdateRequired({
  appName,
  url,
  message,
}: {
  appName: string;
  url: string;
  message: string | null;
}) {
  const [storeFailed, setStoreFailed] = useState(false);

  const openStore = () => {
    setStoreFailed(false);
    Linking.openURL(url).catch((err: unknown) => {
      // The store link would not open (no store app, a malformed URL). The
      // reader can still update by hand, so say how instead of doing nothing.
      console.warn('[AppUpdateGate] could not open the store', err);
      setStoreFailed(true);
    });
  };

  return (
    <FullScreenMessage
      testID="update-required"
      icon="cloud-download-outline"
      title="Please update the app"
      body={
        message ??
        `This version of ${appName} is too old to keep working safely. Updating takes a minute.`
      }
      footnote={
        <Text variant="caption" tone="muted" style={{ textAlign: 'center' }}>
          {appName} can be used again once it is updated.
        </Text>
      }
    >
      <Button size="lg" fullWidth onPress={openStore} accessibilityLabel={`Update ${appName} now`}>
        Update now
      </Button>
      {storeFailed ? (
        <Text
          variant="body"
          accessibilityLiveRegion="polite"
          style={{ textAlign: 'center' }}
        >{`The store did not open. Open the Play Store or App Store yourself and search for ${appName}.`}</Text>
      ) : null}
    </FullScreenMessage>
  );
}
