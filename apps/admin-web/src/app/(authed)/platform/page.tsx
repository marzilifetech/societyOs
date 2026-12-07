'use client';

import { useQuery } from '@tanstack/react-query';
import { Building2, ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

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
  Text,
  TextLink,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { formatDate } from '@/lib/datetime';
import { plural } from '@/lib/display';
import { societyStatusView } from '@/lib/societies';
import { useAuthStore } from '@/store/auth.store';

/** Shaped by AdminService.computePlatformStats. */
type PlatformStats = {
  societies: { total: number; active: number; suspended: number; archived: number };
  users: { total: number };
  flats: { total: number };
  recentSocieties: {
    id: string;
    name: string;
    city: string;
    status: string;
    userCount: number;
    createdAt: string;
  }[];
};

const GUIDE: { status: string; body: string }[] = [
  { status: 'ACTIVE', body: 'Everyone there can sign in and use the apps.' },
  {
    status: 'SUSPENDED',
    body: 'Nobody there can sign in. Accounts and data are kept as they are; resume it to open sign-in again.',
  },
  {
    status: 'ARCHIVED',
    body: 'For a society leaving Marzi. Everyone is signed out and their accounts switched off. Restoring it switches back on the people who were active.',
  },
];

function GoTo({ href, label }: { href: string; label: string }) {
  return (
    <li>
      <Link
        href={href}
        className="flex min-h-12 items-center justify-between gap-3 rounded-control px-3 text-foreground no-underline hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Text as="span" variant="bodyStrong">
          {label}
        </Text>
        <ChevronRight aria-hidden="true" className="size-5 text-muted-foreground" />
      </Link>
    </li>
  );
}

function Overview({ data }: { data: PlatformStats }) {
  const router = useRouter();
  const { societies } = data;
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Societies" value={societies.total} hint={`${societies.active} active`} />
        <Stat
          label="Suspended"
          value={societies.suspended}
          hint={societies.suspended ? 'Nobody there can sign in' : undefined}
        />
        <Stat label="People with an account" value={data.users.total} hint="All societies" />
        <Stat label="Flats" value={data.flats.total} hint="All societies" />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card padding="md" className="flex flex-col gap-3 lg:col-span-2">
          <div className="flex items-center justify-between gap-3">
            <Text variant="headline" as="span">
              Recently onboarded
            </Text>
            <TextLink asChild>
              <Link href="/societies">All societies</Link>
            </TextLink>
          </div>
          {data.recentSocieties.length ? (
            <ul className="m-0 flex list-none flex-col divide-y divide-border p-0">
              {data.recentSocieties.map((s) => {
                const status = societyStatusView(s.status);
                return (
                  <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <TextLink asChild>
                        <Link href={`/societies/${s.id}`}>{s.name}</Link>
                      </TextLink>
                      <Text as="span" variant="caption" tone="muted">
                        {s.city} · joined {formatDate(s.createdAt)}
                      </Text>
                    </span>
                    <Text as="span" variant="caption" tone="muted">
                      {plural(s.userCount, 'person', 'people')}
                    </Text>
                    <StatusChip tone={status.tone}>{status.label}</StatusChip>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="flex flex-col items-start gap-3 py-2">
              <Text tone="muted">No societies yet. Onboard the first one to start.</Text>
              <Button
                size="sm"
                icon={<Plus aria-hidden="true" />}
                onPress={() => router.push('/societies/new')}
              >
                Onboard a society
              </Button>
            </div>
          )}
        </Card>

        <Card padding="md" className="flex flex-col gap-2">
          <Text variant="headline" as="span">
            Go to
          </Text>
          <ul className="m-0 flex list-none flex-col p-0">
            <GoTo
              href="/societies?status=SUSPENDED"
              label={`Suspended societies (${societies.suspended})`}
            />
            <GoTo
              href="/societies?status=ARCHIVED"
              label={`Archived societies (${societies.archived})`}
            />
            <GoTo href="/building-admins" label="Admins" />
            <GoTo href="/audit" label="Audit log" />
          </ul>
        </Card>
      </div>

      <Card padding="md" className="flex flex-col gap-4">
        <Text variant="headline" as="span">
          What each status means
        </Text>
        <dl className="m-0 grid grid-cols-1 gap-4 md:grid-cols-3">
          {GUIDE.map(({ status, body }) => {
            const v = societyStatusView(status);
            return (
              <div key={status} className="flex flex-col items-start gap-2">
                <dt>
                  <StatusChip tone={v.tone}>{v.label}</StatusChip>
                </dt>
                <Text as="dd" tone="muted">
                  {body}
                </Text>
              </div>
            );
          })}
        </dl>
      </Card>
    </div>
  );
}

export default function PlatformOverviewPage() {
  const router = useRouter();
  const isSuperAdmin = useAuthStore((s) => s.user?.role === 'SUPER_ADMIN');

  const query = useQuery({
    queryKey: ['platform-stats'],
    queryFn: () => api.get<PlatformStats>('/admin/platform/stats'),
    refetchInterval: 60_000,
    staleTime: 30_000,
    // Cross-society totals: only asked for by someone allowed to see them.
    enabled: isSuperAdmin,
  });

  return (
    <div className="flex max-w-6xl flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Platform"
        description="Every society on Marzi, in one place."
        actions={
          isSuperAdmin ? (
            <Button
              icon={<Plus aria-hidden="true" />}
              onPress={() => router.push('/societies/new')}
            >
              Onboard a society
            </Button>
          ) : undefined
        }
      />
      {isSuperAdmin ? (
        <AsyncState
          state={resolveAsyncState(query, { isEmpty: () => false })}
          loading={
            <div className="flex flex-col gap-5">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} height={104} />
                ))}
              </div>
              <Skeleton height={280} />
            </div>
          }
          onRetry={() => void query.refetch()}
          empty={{ icon: <Building2 aria-hidden="true" />, title: 'Nothing to show' }}
        >
          {query.data ? <Overview data={query.data} /> : null}
        </AsyncState>
      ) : (
        <Banner tone="info" title="Only a platform super admin can see totals across societies." />
      )}
    </div>
  );
}
