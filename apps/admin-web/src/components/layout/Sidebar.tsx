'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { Button, SidebarNav, Text, type NavSection } from '@marzi/ui-web';

import { SocietySwitcher } from '@/components/layout/SocietySwitcher';
import { api } from '@/lib/api';
import { buildNavSections } from '@/lib/nav';
import { signOut } from '@/lib/session';
import { useAccess } from '@/lib/useAccess';
import { useAuthStore } from '@/store/auth.store';

function initialsOf(name: string | undefined): string {
  return (
    name
      ?.split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'A'
  );
}

/**
 * The console's navigation: ui-web's SidebarNav, given what this admin may
 * see (lib/nav.ts decides that), with the brand and society switcher above
 * and who is signed in below.
 */
export function Sidebar() {
  const pathname = usePathname();
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const { can, isBlockScoped, blocks, access } = useAccess();

  // SUPER_ADMIN sits in the Platform society which has no residents; polling
  // every 60s would return zero and waste a request per minute per tab.
  const { data: pendingResidents } = useQuery({
    queryKey: ['residents-pending'],
    queryFn: () => api.get<unknown[]>('/admin/residents/pending'),
    refetchInterval: 60_000,
    enabled: !!user && user.role !== 'SUPER_ADMIN',
  });

  const sections: NavSection[] = buildNavSections({
    pathname,
    can,
    isSuperAdmin: user?.role === 'SUPER_ADMIN',
    pendingResidents: pendingResidents?.length ?? 0,
  }).map((section) => ({
    title: section.title,
    items: section.items.map(({ icon: Icon, ...item }) => ({ ...item, icon: <Icon /> })),
  }));

  const header = (
    <div className="border-b border-border">
      <div className="flex items-center gap-3 px-5 py-5">
        <div
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-control bg-primary text-bodyStrong text-primary-foreground"
        >
          S
        </div>
        <div>
          <Text as="p" variant="headline">
            SocietyOS
          </Text>
          <Text as="p" variant="overline" tone="muted">
            Admin
          </Text>
        </div>
      </div>

      <SocietySwitcher />

      {/* Standing reminder that this account does not see the whole society.
          Without it, a block-scoped admin reads partial lists as missing data
          and reports it as a bug. */}
      {isBlockScoped && (
        <div className="mx-3 mb-3 mt-2 rounded-control border border-tone-warning-border bg-tone-warning px-3 py-2">
          <Text as="p" variant="overline" className="text-tone-warning-ink">
            Limited to
          </Text>
          <Text as="p" variant="caption" className="text-tone-warning-ink">
            {blocks.length === 1 ? 'Block ' : 'Blocks '}
            {blocks.join(', ')}
          </Text>
        </div>
      )}
      {access?.roleName && !access.isSuperAdmin && (
        <Text as="p" variant="overline" tone="muted" className="px-5 pb-3">
          {access.roleName}
        </Text>
      )}
    </div>
  );

  const footer = (
    <div className="flex flex-col gap-1 border-t border-border px-3 py-3">
      <div className="flex items-center gap-3 rounded-control bg-band-subtle px-3 py-2">
        <div
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-pill bg-primary text-caption font-bold text-primary-foreground"
        >
          {initialsOf(user?.name)}
        </div>
        <div className="min-w-0 flex-1">
          <Text as="p" variant="label" numberOfLines={1}>
            {user?.name ?? 'Admin'}
          </Text>
          <Text as="p" variant="caption" tone="muted" numberOfLines={1}>
            {user?.role?.replace('_', ' ') ?? 'Administrator'}
          </Text>
        </div>
      </div>
      <Button
        tone="ghost"
        size="sm"
        fullWidth
        icon={<LogOut />}
        onPress={() => void signOut(queryClient)}
      >
        Sign out
      </Button>
    </div>
  );

  return <SidebarNav sections={sections} linkComponent={Link} header={header} footer={footer} />;
}
