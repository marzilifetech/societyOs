'use client';

import { ArrowLeft, Download, Pencil, UserX } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Badge,
  Banner,
  Button,
  Card,
  ConfirmDialog,
  Heading,
  PageHeader,
  Skeleton,
  StatusChip,
  Text,
  TextLink,
} from '@marzi/ui-web';

import { EditResidentDialog } from '@/components/residents/detail/EditResidentDialog';
import {
  DocumentsSection,
  EmergencyFacts,
  ProfileFacts,
  Section,
} from '@/components/residents/detail/ResidentSections';
import {
  useResidentDetail,
  type ResidentDetail,
} from '@/components/residents/detail/useResidentDetail';
import { RejectResidentDialog } from '@/components/residents/ResidentDialogs';
import { residentStatusView } from '@/lib/residents';
import { useAuthStore } from '@/store/auth.store';

type DialogName = 'edit' | 'reject' | 'reject-documents' | 'moved-out' | 'remove';

function LoadingDetail() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton height={56} />
      {Array.from({ length: 3 }, (_, i) => (
        <Card key={i} padding="lg">
          <div className="flex flex-col gap-3">
            <Skeleton height={24} />
            <Skeleton height={64} />
          </div>
        </Card>
      ))}
    </div>
  );
}

/** Who they are at a glance: status, whether they use the app, admin role. */
function Chips({ r }: { r: ResidentDetail }) {
  const status = residentStatusView(r.status);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusChip tone={status.tone}>{status.label}</StatusChip>
      {r.appActivatedAt ? (
        <StatusChip tone="success">Using the app</StatusChip>
      ) : (
        <StatusChip tone="neutral">Not signed in yet</StatusChip>
      )}
      {r.isSocietyAdmin ? <Badge tone="info">{r.adminRoleName ?? 'Admin'}</Badge> : null}
    </div>
  );
}

export default function ResidentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const role = useAuthStore((s) => s.user?.role);
  const d = useResidentDetail(id);
  const [dialog, setDialog] = useState<DialogName | null>(null);
  const close = () => setDialog(null);

  const r = d.detail.data;
  const state = resolveAsyncState(d.detail, { isEmpty: () => !r });
  const reviewing = d.reviewDocuments.isPending ? (d.reviewDocuments.variables ?? null) : null;

  return (
    <div className="flex max-w-4xl flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <TextLink asChild className="w-fit">
        <Link href="/residents">
          <ArrowLeft aria-hidden="true" className="size-5" />
          All residents
        </Link>
      </TextLink>

      <AsyncState
        state={state}
        loading={<LoadingDetail />}
        onRetry={() => void d.detail.refetch()}
        empty={{
          title: 'Resident not found',
          body: 'They may have been removed. Go back to all residents.',
          icon: <UserX />,
        }}
      >
        {r ? (
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-3">
              <PageHeader
                title={r.name || 'Unnamed resident'}
                description={[r.phone, r.email].filter(Boolean).join(' · ') || undefined}
                actions={
                  <>
                    <Button
                      tone="outline"
                      icon={<Pencil aria-hidden="true" />}
                      onPress={() => setDialog('edit')}
                    >
                      Edit
                    </Button>
                    <Button
                      tone="ghost"
                      icon={<Download aria-hidden="true" />}
                      loading={d.exportData.isPending}
                      onPress={() => d.exportData.mutate()}
                      accessibilityLabel="Export their personal data"
                    >
                      Export their data
                    </Button>
                  </>
                }
              />
              <Chips r={r} />
            </div>

            {r.status === 'PENDING' ? (
              <Card variant="tinted" tint="warning" padding="lg">
                <section
                  aria-labelledby="resident-approval"
                  className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex flex-col gap-1">
                    <Heading level={2} id="resident-approval" className="text-title-3">
                      Waiting for your approval
                    </Heading>
                    <Text variant="body" tone="muted">
                      Check their flat and documents below, then let them in or turn them away.
                    </Text>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-3">
                    <Button loading={d.approve.isPending} onPress={() => d.approve.mutate()}>
                      Approve
                    </Button>
                    <Button tone="outline" onPress={() => setDialog('reject')}>
                      Reject
                    </Button>
                  </div>
                </section>
              </Card>
            ) : null}

            {r.status === 'REJECTED' && r.adminNote ? (
              <Banner
                tone="danger"
                title="Request turned away"
                body={`Reason given: ${r.adminNote}`}
              />
            ) : null}

            <Section id="resident-profile" title="Profile">
              <ProfileFacts r={r} />
            </Section>

            <Section id="resident-emergency" title="Emergency contact">
              <EmergencyFacts r={r} />
            </Section>

            <DocumentsSection
              r={r}
              docs={d.documents.data}
              busy={reviewing}
              onVerify={() => d.reviewDocuments.mutate('VERIFIED')}
              onReject={() => setDialog('reject-documents')}
            />

            {r.status !== 'INACTIVE' || role !== 'SUPER_ADMIN' ? (
              <Section id="resident-leaving" title="Moving out">
                <Text variant="body" tone="muted">
                  Mark them as moved out when they leave the society. Remove a record only if it was
                  added by mistake.
                </Text>
                <div className="flex flex-wrap gap-3">
                  {r.status !== 'INACTIVE' ? (
                    <Button tone="outline" onPress={() => setDialog('moved-out')}>
                      Mark as moved out
                    </Button>
                  ) : null}
                  {/* The backend refuses this to super admins. */}
                  {role !== 'SUPER_ADMIN' ? (
                    <Button tone="ghost" onPress={() => setDialog('remove')}>
                      Remove resident
                    </Button>
                  ) : null}
                </div>
              </Section>
            ) : null}

            <EditResidentDialog
              resident={r}
              open={dialog === 'edit'}
              saving={d.update.isPending}
              onClose={close}
              onSave={(form) => d.update.mutate(form, { onSuccess: close })}
            />
            <RejectResidentDialog
              name={dialog === 'reject' ? (r.name ?? 'this request') : null}
              saving={d.reject.isPending}
              onClose={close}
              onReject={(reason) => d.reject.mutate(reason, { onSuccess: close })}
            />
            <ConfirmDialog
              visible={dialog === 'reject-documents'}
              title="Reject their documents?"
              body="They are not told automatically. Let them know which documents to upload again."
              confirmLabel="Reject documents"
              cancelLabel="Keep as they are"
              destructive
              onConfirm={() => {
                d.reviewDocuments.mutate('REJECTED');
                close();
              }}
              onCancel={close}
            />
            <ConfirmDialog
              visible={dialog === 'moved-out'}
              title={`Mark ${r.name ?? 'them'} as moved out?`}
              body="Today is recorded as their move-out date and their status becomes Inactive."
              confirmLabel="Mark as moved out"
              cancelLabel="Cancel"
              onConfirm={() => {
                d.markLeft.mutate();
                close();
              }}
              onCancel={close}
            />
            <ConfirmDialog
              visible={dialog === 'remove'}
              title={`Remove ${r.name ?? 'this resident'}?`}
              body="They disappear from the residents list. This cannot be undone from the console."
              confirmLabel="Remove resident"
              cancelLabel="Keep them"
              destructive
              onConfirm={() => {
                d.remove.mutate();
                close();
              }}
              onCancel={close}
            />
          </div>
        ) : null}
      </AsyncState>
    </div>
  );
}
