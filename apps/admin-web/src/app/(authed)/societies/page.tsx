'use client';

import { useQuery } from '@tanstack/react-query';
import { Building2, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Banner,
  Button,
  ChipGroup,
  DataTable,
  PageHeader,
  Skeleton,
  StatusChip,
  Text,
  TextField,
  TextLink,
  type DataColumn,
} from '@marzi/ui-web';

import { SocietyStatusActions } from '@/components/admin/SocietyStatusActions';
import { api } from '@/lib/api';
import { plural } from '@/lib/display';
import {
  SOCIETY_FILTERS,
  societiesPath,
  societyFilterFrom,
  societyStatusView,
  type SocietyFilter,
} from '@/lib/societies';
import { useAuthStore } from '@/store/auth.store';

type SocietyRow = {
  id: string;
  name: string;
  shortCode: string | null;
  city: string;
  flatCount: number;
  userCount: number;
  status: string;
  suspendedReason: string | null;
};

const SOCIETIES = ['admin-societies'];

export default function SocietiesPage() {
  const router = useRouter();
  const params = useSearchParams();
  const isSuperAdmin = useAuthStore((s) => s.user?.role === 'SUPER_ADMIN');

  const filter = societyFilterFrom(params.get('status'));
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');

  // Search when typing pauses, not on every key: each is a request.
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  // The status lives in the URL, so a link to "Suspended" opens on it.
  const setFilter = (next: SocietyFilter) =>
    router.replace(next === 'ALL' ? '/societies' : `/societies?status=${next}`);

  const list = useQuery({
    queryKey: [...SOCIETIES, filter, query],
    queryFn: () => api.get<SocietyRow[]>(societiesPath(filter, query)),
    // Don't make the cross-society call unless the viewer can act on it.
    enabled: isSuperAdmin,
  });
  const rows = list.data ?? [];

  const columns: DataColumn<SocietyRow>[] = [
    {
      key: 'society',
      header: 'Society',
      cell: (s) => (
        <span className="flex flex-col">
          <TextLink asChild>
            <Link href={`/societies/${s.id}`}>{s.name}</Link>
          </TextLink>
          {s.shortCode ? (
            <Text as="span" variant="caption" tone="muted">
              {s.shortCode}
            </Text>
          ) : null}
          {s.status === 'SUSPENDED' && s.suspendedReason ? (
            <Text as="span" variant="caption" tone="muted">
              Reason: {s.suspendedReason}
            </Text>
          ) : null}
        </span>
      ),
    },
    { key: 'city', header: 'City', cell: (s) => s.city || '—' },
    { key: 'flats', header: 'Flats', numeric: true, cell: (s) => s.flatCount ?? 0 },
    { key: 'people', header: 'People', numeric: true, cell: (s) => s.userCount ?? 0 },
    {
      key: 'status',
      header: 'Status',
      cell: (s) => {
        const v = societyStatusView(s.status);
        return <StatusChip tone={v.tone}>{v.label}</StatusChip>;
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (s) => <SocietyStatusActions society={s} />,
    },
  ];

  if (!isSuperAdmin) {
    return (
      <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
        <PageHeader title="Societies" />
        <Banner
          tone="info"
          title="Only a platform super admin can manage societies."
          body="Sign in with a super admin account to onboard, suspend or archive a society."
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Societies"
        description={
          list.data
            ? `${plural(rows.length, 'society', 'societies')}${filter === 'ALL' ? '' : ` ${societyStatusView(filter).label.toLowerCase()}`}`
            : 'Onboard, suspend and archive the societies on the platform.'
        }
        actions={
          <Button icon={<Plus aria-hidden="true" />} onPress={() => router.push('/societies/new')}>
            Onboard a society
          </Button>
        }
      />

      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-2">
          <Text variant="label">Show</Text>
          <ChipGroup<SocietyFilter>
            accessibilityLabel="Show"
            value={[filter]}
            onChange={(v) => setFilter(v[0] ?? 'ALL')}
            options={SOCIETY_FILTERS.map((f) => ({
              value: f,
              label: f === 'ALL' ? 'All' : societyStatusView(f).label,
            }))}
          />
        </div>
        <TextField
          className="w-full md:w-80"
          label="Search"
          value={search}
          onChangeText={setSearch}
          placeholder="Name, city or code"
        />
      </div>

      <AsyncState
        state={resolveAsyncState(list, { isEmpty: () => rows.length === 0 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={64} />
            ))}
          </div>
        }
        onRetry={() => void list.refetch()}
        empty={
          filter === 'ALL' && !query
            ? {
                icon: <Building2 aria-hidden="true" />,
                title: 'No societies yet',
                body: 'Onboard the first society to start.',
                action: {
                  label: 'Onboard a society',
                  onPress: () => router.push('/societies/new'),
                },
              }
            : {
                icon: <Building2 aria-hidden="true" />,
                title: 'None match',
                body: 'Clear the search or choose another status.',
                compact: true,
              }
        }
      >
        <DataTable
          caption="Societies"
          density="compact"
          columns={columns}
          rows={rows}
          rowKey={(s) => s.id}
        />
      </AsyncState>
    </div>
  );
}
