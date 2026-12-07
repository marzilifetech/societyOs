'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Package as PackageIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  ChipGroup,
  DataTable,
  PageHeader,
  Skeleton,
  StatusChip,
  Text,
  TextField,
  useConfirm,
  type DataColumn,
} from '@marzi/ui-web';

import { PageStepper } from '@/components/ui/PageStepper';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/datetime';
import { flatLabel, personName } from '@/lib/display';
import {
  canCollect,
  matchesPackageSearch,
  PACKAGE_STATUSES,
  packageStatusView,
} from '@/lib/packages';
import { hasNextPage } from '@/lib/paging';

type Package = {
  id: string;
  courierName: string;
  trackingNumber?: string | null;
  description?: string | null;
  status: string;
  arrivedAt: string;
  collectedAt?: string | null;
  resident?: {
    user?: { name: string | null } | null;
    flat?: { number: string; block: string } | null;
  } | null;
};

const FILTERS = ['ALL', ...PACKAGE_STATUSES] as const;
type Filter = (typeof FILTERS)[number];
/** The API's ceiling per request: most societies see every waiting package at once. */
const PAGE_SIZE = 100;

export default function PackagesPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');

  // Newest first. The page state never changed before, so only the latest 30
  // packages could ever be seen.
  const query = useQuery({
    queryKey: ['admin-packages', page],
    queryFn: () => api.get<Package[]>(`/packages?page=${page}&limit=${PAGE_SIZE}`),
  });
  const onPage = query.data ?? [];
  const rows = onPage.filter(
    (p) => (filter === 'ALL' || p.status === filter) && matchesPackageSearch(p, search),
  );
  const waiting = onPage.filter((p) => canCollect(p.status)).length;
  const narrowed = filter !== 'ALL' || Boolean(search.trim());

  const collect = useMutation({
    mutationFn: (id: string) => api.patch(`/packages/${id}/collect`, {}),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-packages'] });
      toast.success('Marked as collected');
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  async function confirmCollect(p: Package) {
    const ok = await confirm({
      title: `Mark ${personName(p.resident)}’s package as collected?`,
      body: `${p.courierName}${p.trackingNumber ? ` · ${p.trackingNumber}` : ''}. It leaves the waiting list.`,
      confirmLabel: 'Mark collected',
    });
    if (ok) collect.mutate(p.id);
  }

  const columns: DataColumn<Package>[] = [
    {
      key: 'resident',
      header: 'Resident',
      cell: (p) => (
        <div className="flex flex-col">
          <Text variant="bodyStrong">{personName(p.resident)}</Text>
          <Text variant="caption" tone="muted">
            {flatLabel(p.resident?.flat)}
          </Text>
        </div>
      ),
    },
    {
      key: 'courier',
      header: 'Courier',
      cell: (p) => (
        <div className="flex flex-col">
          <Text>{p.courierName || '—'}</Text>
          {p.trackingNumber ? (
            <Text variant="caption" tone="muted">
              {p.trackingNumber}
            </Text>
          ) : null}
        </div>
      ),
    },
    { key: 'arrived', header: 'Arrived', cell: (p) => formatDateTime(p.arrivedAt) || '—' },
    {
      key: 'status',
      header: 'Status',
      cell: (p) => {
        const view = packageStatusView(p.status);
        return <StatusChip tone={view.tone}>{view.label}</StatusChip>;
      },
    },
    {
      key: 'action',
      header: 'Actions',
      hideHeader: true,
      cell: (p) =>
        canCollect(p.status) ? (
          <Button
            size="sm"
            tone="outline"
            loading={collect.isPending && collect.variables === p.id}
            disabled={collect.isPending}
            accessibilityLabel={`Mark ${personName(p.resident)}’s package as collected`}
            onPress={() => void confirmCollect(p)}
          >
            Mark collected
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      <PageHeader
        title="Packages"
        description={
          query.data
            ? `${waiting} awaiting collection${page > 1 ? ' on this page' : ''}`
            : 'Deliveries the gate has taken in for residents.'
        }
      />

      <div className="flex flex-wrap items-end gap-4">
        <TextField
          className="w-full md:w-96"
          label="Search"
          value={search}
          onChangeText={setSearch}
          placeholder="Name, courier, tracking number or flat"
          hint={
            page > 1 || hasNextPage(onPage.length, PAGE_SIZE)
              ? 'Searches the packages on this page.'
              : undefined
          }
        />
      </div>
      <div className="flex flex-col gap-2">
        <Text variant="label">Status</Text>
        <ChipGroup<Filter>
          accessibilityLabel="Status"
          value={[filter]}
          onChange={(v) => setFilter(v[0] ?? 'ALL')}
          options={FILTERS.map((s) => ({
            value: s,
            label: s === 'ALL' ? 'All' : packageStatusView(s).label,
          }))}
        />
      </div>

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => rows.length === 0 && page === 1 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={64} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <PackageIcon aria-hidden="true" />,
          title: narrowed ? 'No packages match' : 'No packages yet',
          body: narrowed
            ? 'Clear the search or choose another status.'
            : 'Packages the gate takes in will appear here.',
        }}
      >
        <div className="flex flex-col gap-4">
          <DataTable
            caption="Packages"
            density="compact"
            columns={columns}
            rows={rows}
            rowKey={(p) => p.id}
            empty={<Text tone="muted">None on this page match.</Text>}
          />
          <PageStepper
            page={page}
            rowsOnPage={onPage.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      </AsyncState>
    </div>
  );
}
