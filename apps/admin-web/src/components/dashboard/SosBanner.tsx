'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { plural } from '@marzi/ui-core';
import { Banner } from '@marzi/ui-web';

import { useActiveSos } from '@/components/dashboard/queries';
import { isSnoozed } from '@/lib/dashboard';
import { useAuthStore } from '@/store/auth.store';

/**
 * Open SOS alerts, above everything else on the dashboard. Dismissing it
 * snoozes it for ten minutes on this browser, then it comes back while any
 * alert is still open.
 */
export function SosBanner() {
  const router = useRouter();
  const societyId = useAuthStore(
    (s: { user: { societyId: string } | null }) => s.user?.societyId ?? 'default',
  );
  const { data: alerts } = useActiveSos();
  const key = `sos-dismissed-${societyId}`;
  const [snoozed, setSnoozed] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(key);
    const still = isSnoozed(stored, new Date());
    if (stored && !still) localStorage.removeItem(key);
    setSnoozed(still);
  }, [key]);

  const count = alerts?.length ?? 0;
  if (count === 0 || snoozed) return null;

  return (
    <Banner
      tone="danger"
      title={`${plural(count, 'open SOS alert')}. Someone needs help now.`}
      body="Open the SOS page to see who, where, and to respond."
      action={{ label: 'Open SOS alerts', onPress: () => router.push('/sos') }}
      onDismiss={() => {
        localStorage.setItem(key, String(Date.now()));
        setSnoozed(true);
      }}
      testID="dashboard-sos-banner"
    />
  );
}
