'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Building2 } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Banner,
  Button,
  Card,
  PageHeader,
  Skeleton,
  Stat,
  StatusChip,
  SwitchRow,
  Text,
  TextField,
  TextLink,
} from '@marzi/ui-web';

import { SocietyStatusActions } from '@/components/admin/SocietyStatusActions';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/datetime';
import {
  societyErrors,
  societyFormFrom,
  societyStatusView,
  updateSocietyPayload,
  type SocietyForm,
} from '@/lib/societies';
import { useAuthStore } from '@/store/auth.store';

/** Shaped by AdminService.getSocietyDetail. */
type SocietyDetail = {
  id: string;
  name: string;
  shortCode: string | null;
  address: string;
  city: string;
  pincode: string;
  contactEmail: string | null;
  contactPhone: string | null;
  showInDirectory: boolean;
  status: string;
  suspendedAt: string | null;
  suspendedReason: string | null;
  archivedAt: string | null;
  createdAt: string;
  stats: { flats: number; users: number; staff: number; activeResidents: number };
};

const BACK = (
  <TextLink asChild>
    <Link href="/societies">
      <ArrowLeft aria-hidden="true" className="size-5" />
      Societies
    </Link>
  </TextLink>
);

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 py-3 sm:flex-row sm:gap-4">
      <Text as="dt" variant="label" tone="muted" className="sm:w-40 sm:shrink-0">
        {label}
      </Text>
      <Text as="dd" className="break-words">
        {value}
      </Text>
    </div>
  );
}

function EditForm({ society, onDone }: { society: SocietyDetail; onDone: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<SocietyForm>(() => societyFormFrom(society));
  const [tried, setTried] = useState(false);
  const errors = societyErrors(form);
  const shown = (k: keyof SocietyForm) => (tried ? errors[k] : undefined);
  const set = (k: keyof SocietyForm) => (value: string) => setForm((f) => ({ ...f, [k]: value }));

  const save = useMutation({
    mutationFn: () => api.patch(`/admin/societies/${society.id}`, updateSocietyPayload(form)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['society-detail', society.id] });
      void qc.invalidateQueries({ queryKey: ['admin-societies'] });
      toast.success('Society saved.');
      onDone();
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  return (
    <Card padding="md" className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <TextField
          className="md:col-span-2"
          label="Society name"
          value={form.name}
          onChangeText={set('name')}
          maxLength={120}
          error={shown('name')}
        />
        <TextField
          className="md:col-span-2"
          label="Address"
          value={form.address}
          onChangeText={set('address')}
          multiline
          rows={2}
          maxLength={500}
          error={shown('address')}
        />
        <TextField
          label="City"
          value={form.city}
          onChangeText={set('city')}
          maxLength={80}
          error={shown('city')}
        />
        <TextField
          label="Pincode"
          value={form.pincode}
          onChangeText={set('pincode')}
          keyboardType="number-pad"
          maxLength={8}
          error={shown('pincode')}
        />
        <TextField
          label="Contact phone (optional)"
          hint="Shown to residents."
          value={form.contactPhone}
          onChangeText={set('contactPhone')}
          keyboardType="phone-pad"
          maxLength={20}
          error={shown('contactPhone')}
        />
        <TextField
          label="Contact email (optional)"
          hint="Shown to residents."
          value={form.contactEmail}
          onChangeText={set('contactEmail')}
          keyboardType="email-address"
          error={shown('contactEmail')}
        />
      </div>
      <SwitchRow
        label="List in the app’s society directory"
        description="People choosing their society before signing in can find it."
        value={form.showInDirectory}
        onValueChange={(showInDirectory) => setForm((f) => ({ ...f, showInDirectory }))}
      />
      <div className="flex flex-wrap gap-3">
        <Button
          loading={save.isPending}
          onPress={() => {
            setTried(true);
            if (Object.keys(errors).length === 0) save.mutate();
          }}
        >
          Save changes
        </Button>
        <Button tone="ghost" onPress={onDone}>
          Cancel
        </Button>
      </div>
    </Card>
  );
}

function Details({ society }: { society: SocietyDetail }) {
  const [editing, setEditing] = useState(false);
  const status = societyStatusView(society.status);
  const contact =
    [society.contactPhone, society.contactEmail].filter(Boolean).join(' · ') || 'None given';

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StatusChip tone={status.tone}>{status.label}</StatusChip>
        <SocietyStatusActions society={society} />
      </div>
      {society.status === 'SUSPENDED' ? (
        <Banner
          tone="warning"
          title={`Suspended${society.suspendedAt ? ` on ${formatDate(society.suspendedAt)}` : ''}. Nobody there can sign in.`}
          body={society.suspendedReason ? `Reason: ${society.suspendedReason}` : undefined}
        />
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Flats" value={society.stats.flats} />
        <Stat label="Active residents" value={society.stats.activeResidents} />
        <Stat label="Staff" value={society.stats.staff} />
        <Stat label="People with an account" value={society.stats.users} />
      </div>

      {editing ? (
        <EditForm society={society} onDone={() => setEditing(false)} />
      ) : (
        <Card padding="md" className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <Text variant="headline">Details</Text>
            <Button size="sm" tone="outline" onPress={() => setEditing(true)}>
              Edit
            </Button>
          </div>
          <dl className="m-0 divide-y divide-border">
            <Row label="Address" value={`${society.address}, ${society.city} ${society.pincode}`} />
            <Row label="Join code" value={society.shortCode ?? 'None'} />
            <Row label="Contact" value={contact} />
            <Row label="App directory" value={society.showInDirectory ? 'Listed' : 'Not listed'} />
            <Row label="On the platform since" value={formatDate(society.createdAt)} />
          </dl>
        </Card>
      )}
    </div>
  );
}

export default function SocietyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const isSuperAdmin = useAuthStore((s) => s.user?.role === 'SUPER_ADMIN');

  // The route is SUPER_ADMIN-only; don't ask unless the viewer is one.
  const query = useQuery({
    queryKey: ['society-detail', id],
    queryFn: () => api.get<SocietyDetail>(`/admin/societies/${id}`),
    enabled: isSuperAdmin,
  });
  const society = query.data;

  return (
    <div className="flex max-w-4xl flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title={society?.name ?? 'Society'}
        description={society ? `${society.city} · ${society.pincode}` : undefined}
        back={BACK}
      />
      {isSuperAdmin ? (
        <AsyncState
          state={resolveAsyncState(query, { isEmpty: () => false })}
          loading={
            <div className="flex flex-col gap-4">
              <Skeleton height={96} />
              <Skeleton height={280} />
            </div>
          }
          onRetry={() => void query.refetch()}
          empty={{ icon: <Building2 aria-hidden="true" />, title: 'Society not found' }}
        >
          {society ? <Details key={society.id} society={society} /> : null}
        </AsyncState>
      ) : (
        <Banner
          tone="info"
          title="Only a platform super admin can manage societies."
          body="Sign in with a super admin account to see or change this society."
        />
      )}
    </div>
  );
}
