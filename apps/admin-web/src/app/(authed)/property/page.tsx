'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Home } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  Card,
  ChipGroup,
  PageHeader,
  Skeleton,
  StatusChip,
  Text,
  TextLink,
  useConfirm,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { formatDate } from '@/lib/datetime';
import { flatLabel, personName } from '@/lib/display';
import {
  LISTING_FILTERS,
  listingAwaitsDecision,
  listingStatusView,
  listingSummary,
  type ListingFilter,
} from '@/lib/property';

/** As GET /notices/admin/property/listings returns it. */
type Listing = {
  id: string;
  areaSqft: number;
  /** A Decimal, as a string. */
  price: string;
  furnished: boolean;
  description: string | null;
  status: string;
  createdAt: string;
  resident: {
    user: { name: string | null } | null;
    flat: { block: string; number: string } | null;
  } | null;
};

const LISTINGS = ['property-listings'];

const ownerLabel = (l: Listing) => {
  const flat = flatLabel(l.resident?.flat);
  const name = personName(l.resident, 'A resident');
  return flat === '—' ? name : `${name} · ${flat}`;
};

function ListingCard({
  listing,
  busy,
  onApprove,
  onTurnDown,
}: {
  listing: Listing;
  busy: boolean;
  onApprove: () => void;
  onTurnDown: () => void;
}) {
  const status = listingStatusView(listing.status);
  return (
    <Card padding="md" className="flex flex-col gap-2">
      <div>
        <StatusChip tone={status.tone}>{status.label}</StatusChip>
      </div>
      <div className="flex flex-col">
        <Text variant="bodyStrong">{ownerLabel(listing)}</Text>
        <Text tone="muted">{listingSummary(listing)}</Text>
      </div>
      {listing.description ? (
        <Text className="whitespace-pre-line">{listing.description}</Text>
      ) : null}
      <Text variant="caption" tone="muted">
        Submitted {formatDate(listing.createdAt)}
      </Text>
      {listingAwaitsDecision(listing.status) ? (
        <div className="flex flex-wrap gap-2 pt-1">
          <Button size="sm" disabled={busy} onPress={onApprove}>
            Approve
          </Button>
          <Button size="sm" tone="outline" disabled={busy} onPress={onTurnDown}>
            Turn down
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

export default function PropertyPage() {
  const qc = useQueryClient();
  const [confirm, confirmDialog] = useConfirm();
  const [filter, setFilter] = useState<ListingFilter>('DRAFT');

  // One request, filtered here, so every chip can show its count. The page
  // asked for `?status=PENDING`, which is not a listing status.
  const query = useQuery({
    queryKey: LISTINGS,
    queryFn: () => api.get<Listing[]>('/notices/admin/property/listings'),
  });
  const all = query.data ?? [];
  const matches = (f: ListingFilter) => (l: Listing) => f === 'ALL' || l.status === f;
  const rows = all.filter(matches(filter));

  const decide = useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) =>
      approve
        ? api.post(`/notices/admin/property/listings/${id}/approve`, {})
        : api.patch(`/notices/admin/property/listings/${id}/reject`, {}),
    onSuccess: (_data, { approve }) => {
      void qc.invalidateQueries({ queryKey: LISTINGS });
      toast.success(approve ? 'Approved. Residents can see it now.' : 'Turned down.');
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  const askTurnDown = async (l: Listing) => {
    const ok = await confirm({
      title: `Turn down the listing from ${ownerLabel(l)}?`,
      body: 'It is withdrawn and residents will not see it.',
      confirmLabel: 'Turn down',
      destructive: true,
    });
    if (ok) decide.mutate({ id: l.id, approve: false });
  };

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      <PageHeader
        title="Property listings"
        description="Flats residents want to sell or rent out. Approve one to show it to other residents."
      />

      <div className="flex flex-col gap-2">
        <Text variant="label">Show</Text>
        <ChipGroup<ListingFilter>
          accessibilityLabel="Show"
          value={[filter]}
          onChange={(v) => setFilter(v[0] ?? 'DRAFT')}
          options={LISTING_FILTERS.map((f) => ({
            value: f,
            label: `${f === 'ALL' ? 'All' : listingStatusView(f).label} (${all.filter(matches(f)).length})`,
          }))}
        />
      </div>

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => rows.length === 0 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2].map((i) => (
              <Skeleton key={i} height={140} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <Home aria-hidden="true" />,
          title: filter === 'DRAFT' ? 'Nothing waiting for approval' : 'None here',
          body:
            filter === 'DRAFT'
              ? 'Listings residents submit in the app appear here.'
              : 'Choose another filter to see the rest.',
        }}
      >
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {rows.map((l) => (
            <li key={l.id}>
              <ListingCard
                listing={l}
                busy={decide.isPending}
                onApprove={() => decide.mutate({ id: l.id, approve: true })}
                onTurnDown={() => void askTurnDown(l)}
              />
            </li>
          ))}
        </ul>
      </AsyncState>

      <Text variant="caption" tone="muted">
        Residents’ travel pauses are on{' '}
        <TextLink asChild>
          <Link href="/travel">the travel pauses page</Link>
        </TextLink>
        .
      </Text>
    </div>
  );
}
