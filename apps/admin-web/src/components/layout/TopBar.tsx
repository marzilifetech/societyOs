'use client';

import { useQuery } from '@tanstack/react-query';
import { Building2, MapPin } from 'lucide-react';

import { Text, TopBar as SharedTopBar } from '@marzi/ui-web';

import { api } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

type SocietyContext = {
  id: string;
  name: string;
  city?: string | null;
};

/**
 * The strip across every console page (ui-web's TopBar) that makes the currently-active society obvious on every
 * authed screen. Super-admins switch via the sidebar SocietySwitcher; this bar
 * is the read-only confirmation of which tenant the page is showing.
 *
 * Re-keyed on `admin_selected_society_id` so a super-admin switch refetches
 * without a hard reload race (SocietySwitcher already reloads, but cached
 * queries from before the reload would otherwise flash stale data).
 */
export function TopBar() {
  const { user } = useAuthStore();

  const { data: society } = useQuery({
    queryKey: ['admin-society-context'],
    queryFn: () => api.get<SocietyContext>('/admin/society'),
    enabled: !!user,
    staleTime: 5 * 60_000,
  });

  return (
    <SharedTopBar testID="active-society">
      <div
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-control bg-band text-primary-ink [&_svg]:size-5"
      >
        <Building2 />
      </div>
      <div className="min-w-0">
        <Text as="p" variant="overline" tone="muted">
          Active society
        </Text>
        <div className="flex min-w-0 items-center gap-2">
          <Text as="span" variant="bodyStrong" numberOfLines={1}>
            {society?.name ?? 'Loading…'}
          </Text>
          {society?.city && (
            <Text
              as="span"
              variant="caption"
              tone="muted"
              className="flex shrink-0 items-center gap-1 [&_svg]:size-3.5"
            >
              <MapPin aria-hidden="true" />
              {society.city}
            </Text>
          )}
        </div>
      </div>
    </SharedTopBar>
  );
}
