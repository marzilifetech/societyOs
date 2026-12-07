'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Building2, Plane } from 'lucide-react';
import { Fragment, useState } from 'react';
import { toast } from 'sonner';

import { useConfirm } from '@marzi/ui-web';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { flatLabel } from '@/lib/display';

type StatusFilter = 'ALL' | 'PENDING' | 'ACTIVE' | 'WITHDRAWN' | 'DRAFT';
type ActiveTab = 'listings' | 'travel';
type TravelFilter = 'ALL' | 'PENDING' | 'ACTIVE' | 'COMPLETED';

interface PropertyListing {
  id: string;
  areaSqft: number;
  price: string;
  furnished: boolean;
  description?: string;
  status: string;
  createdAt: string;
  resident: {
    user: { name: string; phone: string };
    flat: { block: string; number: string } | null;
  };
}

interface TravelPause {
  id: string;
  startDate: string;
  returnDate: string;
  status: string;
  servicesPaused: string[];
  resident: {
    user: { name: string; phone: string };
    flat: { block: string; number: string } | null;
  };
}

function toDateStr(d: string) {
  return new Date(d).toISOString().split('T')[0];
}

function today() {
  return new Date().toISOString().split('T')[0];
}

const STATUS_BADGE: Record<string, string> = {
  DRAFT: 'bg-gray-100 text-gray-600',
  PENDING: 'bg-amber-100 text-amber-700',
  ACTIVE: 'bg-green-100 text-green-700',
  WITHDRAWN: 'bg-red-100 text-red-700',
  CANCELLED: 'bg-red-100 text-red-700',
  COMPLETED: 'bg-blue-100 text-blue-700',
};

function EmptyState({
  icon: Icon,
  title,
  message,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  message: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <Icon className="mb-3 h-10 w-10 text-gray-300" />
      <p className="font-medium text-gray-700">{title}</p>
      <p className="mt-1 text-sm text-gray-400">{message}</p>
    </div>
  );
}

const LISTING_FILTERS: StatusFilter[] = ['ALL', 'PENDING', 'ACTIVE', 'WITHDRAWN', 'DRAFT'];
const TRAVEL_FILTERS: TravelFilter[] = ['ALL', 'PENDING', 'ACTIVE', 'COMPLETED'];

const TABS: { key: ActiveTab; label: string }[] = [
  { key: 'listings', label: 'Property Listings' },
  { key: 'travel', label: 'Travel Pauses' },
];

export default function PropertyPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<ActiveTab>('listings');
  const [listingsFilter, setListingsFilter] = useState<StatusFilter>('ALL');
  const [travelFilter, setTravelFilter] = useState<TravelFilter>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<string | null>(null);

  const {
    data: listings,
    isLoading: listingsLoading,
    isError: listingsError,
    refetch: refetchListings,
  } = useQuery({
    queryKey: ['property-listings', listingsFilter],
    queryFn: () =>
      api.get<PropertyListing[]>(
        `/notices/admin/property/listings${listingsFilter !== 'ALL' ? `?status=${listingsFilter}` : ''}`,
      ),
    enabled: activeTab === 'listings',
    retry: false,
  });

  const {
    data: travels,
    isLoading: travelLoading,
    isError: travelError,
    refetch: refetchTravel,
  } = useQuery({
    queryKey: ['travel-pauses', travelFilter],
    queryFn: () =>
      api.get<TravelPause[]>(
        `/admin/travel-pauses${travelFilter !== 'ALL' ? `?status=${travelFilter}` : ''}`,
      ),
    enabled: activeTab === 'travel',
    retry: false,
  });

  const approveListing = useMutation({
    mutationFn: (id: string) => {
      setPendingAction(id);
      return api.post(`/notices/admin/property/listings/${id}/approve`, {});
    },
    onSettled: () => setPendingAction(null),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['property-listings'] });
      toast.success('Listing approved');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const rejectListing = useMutation({
    mutationFn: (id: string) => {
      setPendingAction(id);
      return api.patch(`/notices/admin/property/listings/${id}/reject`, {});
    },
    onSettled: () => setPendingAction(null),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['property-listings'] });
      toast.success('Listing rejected');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const approveTravel = useMutation({
    mutationFn: (id: string) => {
      setPendingAction(id);
      return api.patch(`/admin/travel-pauses/${id}/approve`, {});
    },
    onSettled: () => setPendingAction(null),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['travel-pauses'] });
      toast.success('Travel pause approved');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const rejectTravel = useMutation({
    mutationFn: (id: string) => {
      setPendingAction(id);
      return api.patch(`/admin/travel-pauses/${id}/reject`, {});
    },
    onSettled: () => setPendingAction(null),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['travel-pauses'] });
      toast.success('Travel pause rejected');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <div className="p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Property</h1>
      </div>

      {/* Main tabs */}
      <div className="mb-5 flex gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              'rounded-xl px-4 py-2 text-sm font-medium transition-colors',
              activeTab === tab.key
                ? 'bg-primary-500 text-white'
                : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Listings tab */}
      {activeTab === 'listings' && (
        <div>
          <div className="mb-4 flex gap-2">
            {LISTING_FILTERS.map((f) => (
              <button
                key={f}
                onClick={() => setListingsFilter(f)}
                className={cn(
                  'rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                  listingsFilter === f
                    ? 'border-primary-500 bg-primary-500 text-white'
                    : 'border-gray-200 text-gray-600 hover:bg-gray-50',
                )}
              >
                {f === 'ALL' ? 'All' : f.charAt(0) + f.slice(1).toLowerCase()}
              </button>
            ))}
          </div>

          <div className="overflow-hidden overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
            {listingsLoading ? (
              <div className="py-16 text-center text-sm text-gray-400">Loading…</div>
            ) : listingsError ? (
              <ErrorState
                onRetry={refetchListings}
                message="Property listings couldn't be loaded. Your data is safe — please try again."
              />
            ) : !listings?.length ? (
              <EmptyState
                icon={Building2}
                title="No property listings yet"
                message="Resident-submitted listings awaiting review will appear here."
              />
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-500">
                    <th className="px-5 py-3 text-left font-medium">Resident</th>
                    <th className="px-5 py-3 text-left font-medium">Unit</th>
                    <th className="px-5 py-3 text-left font-medium">Area</th>
                    <th className="px-5 py-3 text-left font-medium">Price</th>
                    <th className="px-5 py-3 text-left font-medium">Furnished</th>
                    <th className="px-5 py-3 text-left font-medium">Status</th>
                    <th className="px-5 py-3 text-left font-medium">Date</th>
                    <th className="px-5 py-3 text-left font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {listings.map((listing) => (
                    <Fragment key={listing.id}>
                      <tr
                        className="cursor-pointer hover:bg-gray-50"
                        onClick={() => setExpandedId(expandedId === listing.id ? null : listing.id)}
                      >
                        <td className="px-5 py-3 font-medium text-gray-900">
                          {listing.resident.user.name}
                        </td>
                        <td className="px-5 py-3 text-gray-600">
                          {flatLabel(listing.resident.flat)}
                        </td>
                        <td className="px-5 py-3 text-gray-600">
                          {listing.areaSqft.toLocaleString('en-IN')} sqft
                        </td>
                        <td className="px-5 py-3 text-gray-700">
                          ₹{Number(listing.price).toLocaleString('en-IN')}
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={cn(
                              'rounded-full px-2.5 py-1 text-xs font-medium',
                              listing.furnished
                                ? 'bg-primary-50 text-primary-700'
                                : 'bg-gray-100 text-gray-500',
                            )}
                          >
                            {listing.furnished ? 'Furnished' : 'Unfurnished'}
                          </span>
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={cn(
                              'rounded-full px-2.5 py-1 text-xs font-medium',
                              STATUS_BADGE[listing.status] ?? 'bg-gray-100 text-gray-500',
                            )}
                          >
                            {listing.status}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-gray-500">
                          {new Date(listing.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="px-5 py-3" onClick={(e) => e.stopPropagation()}>
                          {listing.status === 'PENDING' && (
                            <div className="flex gap-2">
                              <button
                                onClick={() => approveListing.mutate(listing.id)}
                                disabled={pendingAction === listing.id}
                                className="rounded-lg border border-green-200 bg-green-50 px-3 py-1 text-xs text-green-700 hover:bg-green-100 disabled:opacity-40"
                              >
                                Approve
                              </button>
                              <button
                                onClick={async () => {
                                  if (
                                    await confirm({
                                      title: 'Reject this listing?',
                                      confirmLabel: 'Reject',
                                      destructive: true,
                                    })
                                  )
                                    rejectListing.mutate(listing.id);
                                }}
                                disabled={pendingAction === listing.id}
                                className="rounded-lg border border-red-200 bg-red-50 px-3 py-1 text-xs text-red-600 hover:bg-red-100 disabled:opacity-40"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                      {expandedId === listing.id && listing.description && (
                        <tr className="bg-gray-50">
                          <td colSpan={8} className="px-5 py-3 text-sm text-gray-600">
                            {listing.description}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Travel tab */}
      {activeTab === 'travel' && (
        <div>
          <div className="mb-4 flex gap-2">
            {TRAVEL_FILTERS.map((f) => (
              <button
                key={f}
                onClick={() => setTravelFilter(f)}
                className={cn(
                  'rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                  travelFilter === f
                    ? 'border-primary-500 bg-primary-500 text-white'
                    : 'border-gray-200 text-gray-600 hover:bg-gray-50',
                )}
              >
                {f === 'ALL' ? 'All' : f.charAt(0) + f.slice(1).toLowerCase()}
              </button>
            ))}
          </div>

          <div className="overflow-hidden overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
            {travelLoading ? (
              <div className="py-16 text-center text-sm text-gray-400">Loading…</div>
            ) : travelError ? (
              <ErrorState
                onRetry={refetchTravel}
                message="Travel pause data couldn't be loaded. Your data is safe — please try again."
              />
            ) : !travels?.length ? (
              <EmptyState
                icon={Plane}
                title="No travel pauses yet"
                message="Travel pause requests from residents will appear here."
              />
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-500">
                    <th className="px-5 py-3 text-left font-medium">Resident</th>
                    <th className="px-5 py-3 text-left font-medium">Unit</th>
                    <th className="px-5 py-3 text-left font-medium">From</th>
                    <th className="px-5 py-3 text-left font-medium">To</th>
                    <th className="px-5 py-3 text-left font-medium">Status</th>
                    <th className="px-5 py-3 text-left font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {travels.map((t) => {
                    const returningToday = toDateStr(t.returnDate) === today();
                    return (
                      <tr key={t.id} className="hover:bg-gray-50">
                        <td className="px-5 py-3 font-medium text-gray-900">
                          {t.resident.user.name}
                        </td>
                        <td className="px-5 py-3 text-gray-600">{flatLabel(t.resident.flat)}</td>
                        <td className="px-5 py-3 text-gray-600">
                          {new Date(t.startDate).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })}
                        </td>
                        <td className="px-5 py-3 text-gray-600">
                          <span>
                            {new Date(t.returnDate).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                            })}
                          </span>
                          {returningToday && (
                            <span className="ml-2 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
                              Returning Today
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={cn(
                              'rounded-full px-2.5 py-1 text-xs font-medium',
                              STATUS_BADGE[t.status] ?? 'bg-gray-100 text-gray-500',
                            )}
                          >
                            {t.status}
                          </span>
                        </td>
                        <td className="px-5 py-3">
                          {t.status === 'PENDING' && (
                            <div className="flex gap-2">
                              <button
                                onClick={() => approveTravel.mutate(t.id)}
                                disabled={pendingAction === t.id}
                                className="rounded-lg border border-green-200 bg-green-50 px-3 py-1 text-xs text-green-700 hover:bg-green-100 disabled:opacity-40"
                              >
                                Approve
                              </button>
                              <button
                                onClick={async () => {
                                  if (
                                    await confirm({
                                      title: 'Reject this travel pause?',
                                      confirmLabel: 'Reject',
                                      destructive: true,
                                    })
                                  )
                                    rejectTravel.mutate(t.id);
                                }}
                                disabled={pendingAction === t.id}
                                className="rounded-lg border border-red-200 bg-red-50 px-3 py-1 text-xs text-red-600 hover:bg-red-100 disabled:opacity-40"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
