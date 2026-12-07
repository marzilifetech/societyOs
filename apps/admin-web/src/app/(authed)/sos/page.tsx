'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  ConfirmDialog,
  PageHeader,
  Skeleton,
  StatusChip,
  showToast,
} from '@marzi/ui-web';

import { AlertCard } from '@/components/sos/AlertCard';
import { BroadcastPanel } from '@/components/sos/BroadcastPanel';
import { EmergencyContactsPanel } from '@/components/sos/EmergencyContactsPanel';
import { SosRecipientsPanel } from '@/components/sos/SosRecipientsPanel';
import { api } from '@/lib/api';
import { plural } from '@/lib/display';
import { SOS_REFRESH_SECONDS, sosRaisedBy, type SosAlert } from '@/lib/sos';

const failed = (fallback: string) => (err: unknown) =>
  showToast({ tone: 'danger', message: (err as Error)?.message || fallback });

/**
 * Open SOS alerts first — the reason anyone opens this page — then the tools
 * around them: a broadcast to everyone, the numbers residents see, and the
 * admin's own call list.
 */
export default function SosPage() {
  const qc = useQueryClient();
  const [resolving, setResolving] = useState<SosAlert | null>(null);

  const query = useQuery({
    queryKey: ['active-sos'],
    queryFn: () => api.get<SosAlert[]>('/sos/active'),
    refetchInterval: SOS_REFRESH_SECONDS * 1000,
  });
  const alerts = query.data ?? [];
  const refresh = () => qc.invalidateQueries({ queryKey: ['active-sos'] });

  const acknowledge = useMutation({
    mutationFn: (a: SosAlert) => api.patch(`/sos/${a.id}/acknowledge`, {}),
    onSuccess: (_d, a) => {
      showToast({
        tone: 'success',
        message: `Acknowledged. ${sosRaisedBy(a).name} is told that help is on the way.`,
      });
      void refresh();
    },
    onError: failed('Could not acknowledge the alert. Please try again.'),
  });
  const resolve = useMutation({
    mutationFn: (a: SosAlert) => api.patch(`/sos/${a.id}/resolve`, {}),
    onSuccess: (_d, a) => {
      showToast({ tone: 'success', message: `The SOS from ${sosRaisedBy(a).name} is resolved.` });
      void refresh();
    },
    onError: failed('Could not resolve the alert. Please try again.'),
  });

  const state = resolveAsyncState(query, { isEmpty: () => alerts.length === 0 });
  const busy = (m: { isPending: boolean; variables?: SosAlert }, a: SosAlert) =>
    m.isPending && m.variables?.id === a.id;

  return (
    <div className="flex flex-col gap-6 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="SOS alerts"
        description={`When someone presses SOS, every admin, building admin and staff member is alerted. This page checks for new alerts every ${SOS_REFRESH_SECONDS} seconds.`}
        actions={
          <span aria-live="polite">
            {alerts.length > 0 ? (
              <StatusChip tone="danger">{plural(alerts.length, 'open alert')}</StatusChip>
            ) : null}
          </span>
        }
      />

      <section aria-label="Open SOS alerts">
        <AsyncState
          state={state}
          loading={<Skeleton height={220} />}
          onRetry={() => void query.refetch()}
          empty={{
            title: 'No open SOS alerts',
            body: 'New alerts appear here on their own, at the top of the page.',
            icon: <ShieldCheck />,
          }}
        >
          <div className="flex flex-col gap-4">
            {alerts.map((a) => (
              <AlertCard
                key={a.id}
                alert={a}
                acknowledging={busy(acknowledge, a)}
                resolving={busy(resolve, a)}
                onAcknowledge={() => acknowledge.mutate(a)}
                onResolve={() => setResolving(a)}
              />
            ))}
          </div>
        </AsyncState>
      </section>

      <BroadcastPanel />
      <EmergencyContactsPanel />
      <SosRecipientsPanel />

      <ConfirmDialog
        visible={resolving != null}
        title={`Mark the SOS from ${resolving ? sosRaisedBy(resolving).name : 'this person'} as resolved?`}
        body="Do this only once they are safe. The alert leaves this list, and they are told it is closed."
        confirmLabel="Mark resolved"
        cancelLabel="Not yet"
        onConfirm={() => {
          if (resolving) resolve.mutate(resolving);
          setResolving(null);
        }}
        onCancel={() => setResolving(null)}
      />
    </div>
  );
}
