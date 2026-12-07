'use client';

import { useQuery } from '@tanstack/react-query';
import { Building2, Users, Home, ArrowUpRight, Plus, ShieldAlert } from 'lucide-react';
import Link from 'next/link';

import {
  Card,
  CardHeader,
  Stat,
  Button,
  SocietyStatusPill,
  EmptyState,
} from '@/components/primitives';
import { api } from '@/lib/api';
import { plural } from '@/lib/display';
import { useAuthStore } from '@/store/auth.store';

type PlatformStats = {
  societies: { total: number; active: number; suspended: number; archived: number };
  users: { total: number };
  flats: { total: number };
  recentSocieties: {
    id: string;
    name: string;
    city: string;
    status: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
    userCount: number;
    createdAt: string;
  }[];
};

export default function PlatformOverviewPage() {
  const { user } = useAuthStore();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const { data, isLoading } = useQuery({
    queryKey: ['platform-stats'],
    queryFn: () => api.get<PlatformStats>('/admin/platform/stats'),
    refetchInterval: 60_000,
    staleTime: 30_000,
    enabled: isSuperAdmin,
  });

  // Render-conditional role gate (not early-return) — keeps hook ordering
  // stable across role/state changes mid-session.
  if (!isSuperAdmin) {
    return (
      <div className="p-8">
        <Card>
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold text-gray-950">Platform console</h2>
              <p className="mt-0.5 text-[13px] text-gray-500">
                Only platform super-admins can view cross-society totals.
              </p>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] p-5 lg:px-8 lg:py-6">
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <p className="text-[12px] font-medium uppercase tracking-wide text-gray-500">Platform</p>
          <h1 className="mt-1 text-[28px] font-semibold tracking-tight text-gray-950">Overview</h1>
          <p className="mt-1 text-[14px] text-gray-500">
            Cross-society totals and recent onboardings.
          </p>
        </div>
        <Link href="/societies/new">
          <Button leadingIcon={<Plus className="h-4 w-4" />}>Onboard society</Button>
        </Link>
      </header>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Societies"
          value={isLoading ? '–' : (data?.societies.total ?? 0)}
          hint={
            data
              ? `${data.societies.active} active · ${data.societies.suspended} suspended`
              : undefined
          }
        />
        <Stat
          label="Active"
          value={isLoading ? '–' : (data?.societies.active ?? 0)}
          hint="Accepting logins"
        />
        <Stat
          label="Total users"
          value={isLoading ? '–' : (data?.users.total ?? 0)}
          hint="All roles · all societies"
        />
        <Stat
          label="Total flats"
          value={isLoading ? '–' : (data?.flats.total ?? 0)}
          hint="Across all societies"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Recently onboarded"
            description="Five most recent societies (any status)."
            actions={
              <Link href="/societies">
                <Button
                  variant="secondary"
                  size="sm"
                  trailingIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
                >
                  All societies
                </Button>
              </Link>
            }
          />
          {isLoading ? (
            <p className="text-[13px] text-gray-500">Loading…</p>
          ) : !data?.recentSocieties.length ? (
            <EmptyState
              icon={<Building2 className="h-5 w-5" />}
              title="No societies yet"
              description="Onboard your first society to start managing communities."
              action={
                <Link href="/societies/new">
                  <Button size="sm" leadingIcon={<Plus className="h-3.5 w-3.5" />}>
                    Onboard society
                  </Button>
                </Link>
              }
            />
          ) : (
            <ul className="-mx-5 divide-y divide-gray-100">
              {data.recentSocieties.map((s) => (
                <li key={s.id} className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50/60">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-600">
                    <Building2 className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/societies/${s.id}`}
                      className="text-[14px] font-medium text-gray-900 hover:text-gray-950 hover:underline"
                    >
                      {s.name}
                    </Link>
                    <p className="truncate text-[12px] text-gray-500">{s.city}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="text-[12px] tabular-nums text-gray-500">
                      {plural(s.userCount, 'user')}
                    </span>
                    <SocietyStatusPill status={s.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Quick actions" />
          <div className="space-y-2">
            <Link href="/societies/new" className="block">
              <Button variant="secondary" fullWidth leadingIcon={<Plus className="h-4 w-4" />}>
                Onboard a society
              </Button>
            </Link>
            <Link href="/societies?status=SUSPENDED" className="block">
              <Button variant="ghost" fullWidth>
                Review suspended ({data?.societies.suspended ?? 0})
              </Button>
            </Link>
            <Link href="/societies?status=ARCHIVED" className="block">
              <Button variant="ghost" fullWidth>
                Archived ({data?.societies.archived ?? 0})
              </Button>
            </Link>
            <Link href="/building-admins" className="block">
              <Button variant="ghost" fullWidth>
                Admins
              </Button>
            </Link>
            <Link href="/audit" className="block">
              <Button variant="ghost" fullWidth>
                Audit log
              </Button>
            </Link>
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title="Society status guide"
          description="What each lifecycle state means and who it affects."
        />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <StatusGuide tone="success" label="Active">
            Logins open for all roles. Standard billing.
          </StatusGuide>
          <StatusGuide tone="warning" label="Suspended">
            Logins blocked with{' '}
            <code className="rounded bg-gray-100 px-1 py-0.5 text-[11px]">SOCIETY_SUSPENDED</code>.
            Data preserved. Reversible.
          </StatusGuide>
          <StatusGuide tone="neutral" label="Archived">
            Logins blocked permanently. Users soft-deactivated. Use for off-boarding.
          </StatusGuide>
        </div>
      </Card>
    </div>
  );
}

function StatusGuide({
  tone,
  label,
  children,
}: {
  tone: 'success' | 'warning' | 'neutral';
  label: string;
  children: React.ReactNode;
}) {
  const dot = {
    success: 'bg-emerald-500',
    warning: 'bg-amber-500',
    neutral: 'bg-gray-400',
  }[tone];
  return (
    <div className="flex gap-3">
      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dot}`} />
      <div>
        <p className="text-[13px] font-semibold text-gray-950">{label}</p>
        <p className="mt-0.5 text-[12px] leading-relaxed text-gray-600">{children}</p>
      </div>
    </div>
  );
}
