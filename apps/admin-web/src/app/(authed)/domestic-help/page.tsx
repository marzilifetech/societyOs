'use client';

import { useQuery } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  ChipGroup,
  DataTable,
  PageHeader,
  Skeleton,
  StatusChip,
  Text,
  type DataColumn,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { humanizeEnum, plural } from '@/lib/display';
import { DOMESTIC_ROLES, roleCounts, type DomesticRole } from '@/lib/domestic-help';
import { initials } from '@/lib/staff';

/** GET /admin/domestic-help — every resident's helpers, society-wide. */
interface DomesticHelper {
  id: string;
  name: string;
  role: string;
  phone: string;
  photoUrl?: string | null;
  isActive: boolean;
  /** May the guard let them in without calling the flat? */
  gateAccess?: boolean;
  resident?: { id: string; name: string | null; unit?: { flatNumber: string } };
}

type Filter = 'ALL' | DomesticRole;

/*
 * A directory. The page used to offer "Mark attendance" and an attendance
 * log, but both endpoints (POST/GET /domestic-help/:id/attendance) answer
 * only the resident who employs the helper, so for an admin they always
 * failed. An admin attendance route would be an API change.
 */

const COLUMNS: DataColumn<DomesticHelper>[] = [
  {
    key: 'name',
    header: 'Helper',
    cell: (h) => (
      <div className="flex items-center gap-3">
        <span className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-label text-foreground">
          {h.photoUrl ? (
            <Image src={h.photoUrl} alt="" fill sizes="40px" className="object-cover" />
          ) : (
            <span aria-hidden="true">{initials(h.name)}</span>
          )}
        </span>
        <div className="flex flex-col">
          <Text variant="bodyStrong">{h.name}</Text>
          <Text variant="caption" tone="muted">
            {h.phone}
          </Text>
        </div>
      </div>
    ),
  },
  { key: 'role', header: 'Work', cell: (h) => humanizeEnum(h.role) || '—' },
  {
    key: 'employer',
    header: 'Works for',
    cell: (h) =>
      h.resident ? (
        <div className="flex flex-col">
          <Text>{h.resident.name ?? '—'}</Text>
          {h.resident.unit?.flatNumber ? (
            <Text variant="caption" tone="muted">
              {h.resident.unit.flatNumber}
            </Text>
          ) : null}
        </div>
      ) : (
        '—'
      ),
  },
  {
    key: 'gate',
    header: 'At the gate',
    cell: (h) =>
      h.gateAccess ? (
        <StatusChip tone="info">Let in without a call</StatusChip>
      ) : (
        <StatusChip tone="neutral">Flat is called</StatusChip>
      ),
  },
  {
    key: 'status',
    header: 'Status',
    cell: (h) =>
      h.isActive ? (
        <StatusChip tone="success">Active</StatusChip>
      ) : (
        <StatusChip tone="neutral">Inactive</StatusChip>
      ),
  },
];

export default function DomesticHelpPage() {
  const [filter, setFilter] = useState<Filter>('ALL');
  const query = useQuery({
    queryKey: ['domestic-help'],
    queryFn: () => api.get<DomesticHelper[]>('/admin/domestic-help'),
  });
  const all = query.data ?? [];
  const rows = filter === 'ALL' ? all : all.filter((h) => h.role === filter);
  const counts = roleCounts(all);

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Domestic help"
        description={
          query.data
            ? `${plural(all.length, 'helper')} residents have registered`
            : 'Cooks, maids, drivers and others residents employ.'
        }
      />

      <div className="flex flex-col gap-2">
        <Text variant="label">Work</Text>
        <ChipGroup<Filter>
          accessibilityLabel="Work"
          value={[filter]}
          onChange={(v) => setFilter(v[0] ?? 'ALL')}
          options={(['ALL', ...DOMESTIC_ROLES] as Filter[]).map((r) => {
            const label = r === 'ALL' ? 'All' : humanizeEnum(r);
            return { value: r, label: query.data ? `${label} (${counts[r]})` : label };
          })}
        />
      </div>

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => rows.length === 0 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={64} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <Users aria-hidden="true" />,
          title: filter === 'ALL' ? 'No helpers registered yet' : 'No one does this work',
          body:
            filter === 'ALL'
              ? 'Helpers residents add in the app will appear here.'
              : 'Choose another kind of work to see the rest.',
        }}
      >
        <DataTable
          caption="Domestic help"
          density="compact"
          columns={COLUMNS}
          rows={rows}
          rowKey={(h) => h.id}
        />
      </AsyncState>
    </div>
  );
}
