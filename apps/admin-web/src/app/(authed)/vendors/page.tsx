'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Store, Plus, Pencil, Inbox } from 'lucide-react';
import { useId, useState } from 'react';
import { toast } from 'sonner';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { flatLabel, orderItemCount, personName, plural } from '@/lib/display';

type Vendor = {
  id: string;
  name: string;
  category: string;
  phone: string;
  logoUrl?: string;
  isActive: boolean;
};

// As GET /vendors/orders returns it. (It was typed with resident.name,
// unit.flatNumber, itemsCount and total — none of which the API sends.)
type VendorOrder = {
  id: string;
  vendor?: { name: string } | null;
  resident?: {
    user?: { name: string | null } | null;
    flat?: { block: string; number: string } | null;
  } | null;
  items: unknown;
  totalAmount: string | number;
  status: string;
  createdAt: string;
};

/** The orders endpoint's page size. */
const ORDERS_PAGE_SIZE = 20;

/**
 * Value sent to the API, label shown to the operator.
 *
 * The dropdown used to send Title Case ("Grocery") straight into a
 * `@IsEnum(VendorCategory)` field that only accepts UPPER_SNAKE, so every
 * "Add Vendor" submit came back 400 and the button looked dead. The enum has
 * also been widened to cover the categories this list always offered.
 */
const CATEGORIES: { value: string; label: string }[] = [
  { value: 'GROCERY', label: 'Grocery' },
  { value: 'PHARMACY', label: 'Pharmacy' },
  { value: 'BAKERY', label: 'Bakery' },
  { value: 'DAIRY', label: 'Dairy' },
  { value: 'VEGETABLES', label: 'Vegetables' },
  { value: 'RESTAURANT', label: 'Restaurant' },
  { value: 'LAUNDRY', label: 'Laundry' },
  { value: 'CLEANING', label: 'Cleaning' },
  { value: 'PLUMBER', label: 'Plumber' },
  { value: 'ELECTRICIAN', label: 'Electrician' },
  { value: 'CARPENTER', label: 'Carpenter' },
  { value: 'SECURITY', label: 'Security' },
  { value: 'OTHER', label: 'Other' },
];

const CATEGORY_LABEL: Record<string, string> = Object.fromEntries(
  CATEGORIES.map((c) => [c.value, c.label]),
);

const ORDER_STATUS_META: Record<string, { label: string; color: string }> = {
  PENDING: { label: 'Pending', color: 'bg-amber-100 text-amber-700' },
  CONFIRMED: { label: 'Confirmed', color: 'bg-blue-100 text-blue-700' },
  IN_TRANSIT: { label: 'In Transit', color: 'bg-purple-100 text-purple-700' },
  DELIVERED: { label: 'Delivered', color: 'bg-green-100 text-green-700' },
  CANCELLED: { label: 'Cancelled', color: 'bg-gray-100 text-gray-600' },
};

const CATEGORY_COLORS: Record<string, string> = {
  GROCERY: 'bg-green-100 text-green-700',
  PHARMACY: 'bg-blue-100 text-blue-700',
  BAKERY: 'bg-amber-100 text-amber-700',
  DAIRY: 'bg-sky-100 text-sky-700',
  VEGETABLES: 'bg-lime-100 text-lime-700',
  RESTAURANT: 'bg-orange-100 text-orange-700',
  LAUNDRY: 'bg-teal-100 text-teal-700',
  CLEANING: 'bg-cyan-100 text-cyan-700',
  PLUMBER: 'bg-violet-100 text-violet-700',
  ELECTRICIAN: 'bg-yellow-100 text-yellow-700',
  CARPENTER: 'bg-stone-100 text-stone-700',
  SECURITY: 'bg-indigo-100 text-indigo-700',
  OTHER: 'bg-gray-100 text-gray-600',
};

type ModalMode = 'add' | 'edit';

function VendorModal({
  mode,
  vendor,
  onClose,
}: {
  mode: ModalMode;
  vendor?: Vendor;
  onClose: () => void;
}) {
  // Ties each label to its field, so a screen reader names it.
  const fieldId = useId();
  const qc = useQueryClient();
  const [name, setName] = useState(vendor?.name ?? '');
  const [category, setCategory] = useState(vendor?.category ?? CATEGORIES[0].value);
  const [phone, setPhone] = useState(vendor?.phone ?? '');
  const [logoUrl, setLogoUrl] = useState(vendor?.logoUrl ?? '');

  const mutation = useMutation({
    mutationFn: (body: Partial<Vendor>) =>
      mode === 'add' ? api.post('/vendors', body) : api.patch(`/vendors/${vendor!.id}`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vendors'] });
      toast.success(mode === 'add' ? 'Vendor added' : 'Vendor updated');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    mutation.mutate({
      name: name.trim(),
      category,
      // Send the field only when it has a value; '' is not a phone number.
      ...(phone.trim() ? { phone: phone.trim() } : {}),
      ...(logoUrl.trim() ? { logoUrl: logoUrl.trim() } : {}),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-4 text-lg font-semibold text-gray-900">
          {mode === 'add' ? 'Add Vendor' : 'Edit Vendor'}
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor={`${fieldId}-name`}
              className="mb-1 block text-xs font-medium text-gray-700"
            >
              Name
            </label>
            <input
              id={`${fieldId}-name`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
              required
            />
          </div>
          <div>
            <label
              htmlFor={`${fieldId}-category`}
              className="mb-1 block text-xs font-medium text-gray-700"
            >
              Category
            </label>
            <select
              id={`${fieldId}-category`}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor={`${fieldId}-phone`}
              className="mb-1 block text-xs font-medium text-gray-700"
            >
              Phone
            </label>
            <input
              id={`${fieldId}-phone`}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
              required
            />
          </div>
          <div>
            <label
              htmlFor={`${fieldId}-logo-url`}
              className="mb-1 block text-xs font-medium text-gray-700"
            >
              Logo URL (optional)
            </label>
            <input
              id={`${fieldId}-logo-url`}
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
            />
          </div>
          <div className="flex gap-2 pt-2">
            <button
              type="submit"
              disabled={mutation.isPending}
              className="flex-1 rounded-xl bg-primary-500 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-600 disabled:opacity-60"
            >
              {mutation.isPending ? 'Saving…' : mode === 'add' ? 'Add Vendor' : 'Save Changes'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-gray-200 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function VendorsPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'vendors' | 'orders'>('vendors');
  const [modal, setModal] = useState<{ mode: ModalMode; vendor?: Vendor } | null>(null);
  const [ordersPage, setOrdersPage] = useState(1);

  const {
    data: vendors,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['vendors'],
    queryFn: () => api.get<Vendor[]>('/vendors'),
  });

  const {
    data: ordersData,
    isLoading: ordersLoading,
    isError: ordersError,
    refetch: ordersRefetch,
  } = useQuery({
    queryKey: ['vendor-orders', ordersPage],
    queryFn: () =>
      // A paginated list: the API client unwraps the envelope to the array.
      api.get<VendorOrder[]>(`/vendors/orders?page=${ordersPage}`),
    enabled: tab === 'orders',
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.patch(`/vendors/${id}`, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vendors'] }),
    onError: (err: Error) => toast.error(err.message),
  });

  const updateOrderStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/vendors/orders/${id}/status`, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['vendor-orders'] }),
    onError: (err: Error) => toast.error(err.message),
  });

  const fmt = (n: number) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(n);

  const orders: VendorOrder[] = ordersData ?? [];

  return (
    <div className="p-6 lg:p-8">
      {modal && (
        <VendorModal mode={modal.mode} vendor={modal.vendor} onClose={() => setModal(null)} />
      )}

      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Vendors</h1>
          <p className="mt-1 text-sm text-gray-500">
            {plural(vendors?.length ?? 0, 'vendor')} registered
          </p>
        </div>
        {tab === 'vendors' && (
          <button
            onClick={() => setModal({ mode: 'add' })}
            className="inline-flex items-center gap-2 rounded-xl bg-primary-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-600"
          >
            <Plus className="h-5 w-5" />
            Add Vendor
          </button>
        )}
      </div>

      <div className="mb-6 flex gap-2">
        {(['vendors', 'orders'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              'rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
              tab === t
                ? 'border-primary-500 bg-primary-500 text-white'
                : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
            )}
          >
            {t === 'vendors' ? 'Vendors' : 'Orders'}
          </button>
        ))}
      </div>

      {tab === 'vendors' && (
        <>
          {isLoading ? (
            <div className="space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-2xl bg-gray-100" />
              ))}
            </div>
          ) : isError ? (
            <ErrorState onRetry={refetch} message="Vendors couldn't be loaded. Please try again." />
          ) : !vendors?.length ? (
            <div className="flex flex-col items-center rounded-2xl border border-gray-200 bg-white py-16 text-center shadow-sm">
              <Store className="mb-3 h-10 w-10 text-gray-300" />
              <p className="text-sm font-medium text-gray-700">No vendors yet</p>
              <p className="mb-4 mt-1 text-xs text-gray-400">
                Add registered vendors to start accepting orders
              </p>
              <button
                onClick={() => setModal({ mode: 'add' })}
                className="inline-flex items-center gap-2 rounded-xl bg-primary-500 px-4 py-2 text-sm font-medium text-white hover:bg-primary-600"
              >
                <Plus className="h-4 w-4" />
                Add Vendor
              </button>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-50">
                      <th className="px-5 py-3 text-left text-xs font-medium text-gray-500">
                        Vendor
                      </th>
                      <th className="px-5 py-3 text-left text-xs font-medium text-gray-500">
                        Category
                      </th>
                      <th className="px-5 py-3 text-left text-xs font-medium text-gray-500">
                        Phone
                      </th>
                      <th className="px-5 py-3 text-center text-xs font-medium text-gray-500">
                        Status
                      </th>
                      <th className="px-5 py-3 text-right text-xs font-medium text-gray-500">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {vendors.map((v) => (
                      <tr
                        key={v.id}
                        className="border-b border-gray-50 last:border-0 hover:bg-gray-50/50"
                      >
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            {v.logoUrl ? (
                              <img
                                src={v.logoUrl}
                                alt={v.name}
                                className="h-8 w-8 rounded-lg object-cover"
                              />
                            ) : (
                              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gray-100 text-xs font-bold text-gray-400">
                                {v.name.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <span className="font-medium text-gray-900">{v.name}</span>
                          </div>
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={cn(
                              'rounded-full px-2.5 py-1 text-xs font-medium',
                              CATEGORY_COLORS[v.category] ?? 'bg-gray-100 text-gray-600',
                            )}
                          >
                            {CATEGORY_LABEL[v.category] ?? v.category}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-gray-600">{v.phone}</td>
                        <td className="px-5 py-3 text-center">
                          <button
                            onClick={() =>
                              toggleActiveMutation.mutate({ id: v.id, isActive: !v.isActive })
                            }
                            className={cn(
                              'relative inline-flex h-5 w-9 items-center rounded-full transition-colors',
                              v.isActive ? 'bg-green-500' : 'bg-gray-300',
                            )}
                          >
                            <span
                              className={cn(
                                'inline-block h-3 w-3 rounded-full bg-white transition-transform',
                                v.isActive ? 'translate-x-5' : 'translate-x-1',
                              )}
                            />
                          </button>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            onClick={() => setModal({ mode: 'edit', vendor: v })}
                            className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
                            title="Edit"
                            aria-label="Edit vendor"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {tab === 'orders' && (
        <>
          {ordersLoading ? (
            <div className="space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-2xl bg-gray-100" />
              ))}
            </div>
          ) : ordersError ? (
            <ErrorState
              onRetry={ordersRefetch}
              message="Orders couldn't be loaded. Please try again."
            />
          ) : !orders.length ? (
            <div className="flex flex-col items-center rounded-2xl border border-gray-200 bg-white py-16 text-center shadow-sm">
              <Inbox className="mb-3 h-10 w-10 text-gray-300" />
              <p className="text-sm font-medium text-gray-700">No orders yet</p>
              <p className="mt-1 text-xs text-gray-400">
                Orders placed by residents will show up here
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-50">
                      <th className="px-5 py-3 text-left text-xs font-medium text-gray-500">
                        Resident
                      </th>
                      <th className="px-5 py-3 text-left text-xs font-medium text-gray-500">
                        Vendor
                      </th>
                      <th className="px-5 py-3 text-center text-xs font-medium text-gray-500">
                        Items
                      </th>
                      <th className="px-5 py-3 text-right text-xs font-medium text-gray-500">
                        Total
                      </th>
                      <th className="px-5 py-3 text-center text-xs font-medium text-gray-500">
                        Status
                      </th>
                      <th className="px-5 py-3 text-right text-xs font-medium text-gray-500">
                        Date
                      </th>
                      <th className="px-5 py-3 text-right text-xs font-medium text-gray-500">
                        Update
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((o: VendorOrder) => {
                      const meta = ORDER_STATUS_META[o.status] ?? {
                        label: o.status,
                        color: 'bg-gray-100 text-gray-600',
                      };
                      return (
                        <tr
                          key={o.id}
                          className="border-b border-gray-50 last:border-0 hover:bg-gray-50/50"
                        >
                          <td className="px-5 py-3">
                            <p className="font-medium text-gray-900">{personName(o.resident)}</p>
                            <p className="text-xs text-gray-400">{flatLabel(o.resident?.flat)}</p>
                          </td>
                          <td className="px-5 py-3 text-gray-600">{o.vendor?.name ?? '—'}</td>
                          <td className="px-5 py-3 text-center text-gray-600">
                            {orderItemCount(o.items) ?? '—'}
                          </td>
                          <td className="px-5 py-3 text-right font-medium text-gray-900">
                            {fmt(Number(o.totalAmount))}
                          </td>
                          <td className="px-5 py-3 text-center">
                            <span
                              className={cn(
                                'rounded-full px-2.5 py-1 text-xs font-medium',
                                meta.color,
                              )}
                            >
                              {meta.label}
                            </span>
                          </td>
                          <td className="px-5 py-3 text-right text-xs text-gray-500">
                            {new Date(o.createdAt).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                            })}
                          </td>
                          <td className="px-5 py-3 text-right">
                            <select
                              value={o.status}
                              onChange={(e) =>
                                updateOrderStatusMutation.mutate({
                                  id: o.id,
                                  status: e.target.value,
                                })
                              }
                              className="rounded-lg border border-gray-200 px-2 py-1 text-xs outline-none focus:border-primary-400"
                            >
                              {Object.entries(ORDER_STATUS_META).map(([k, v]) => (
                                <option key={k} value={k}>
                                  {v.label}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between border-t border-gray-100 px-5 py-3">
                <button
                  disabled={ordersPage <= 1}
                  onClick={() => setOrdersPage((p) => p - 1)}
                  className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-600 hover:text-gray-900 disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="text-xs text-gray-500">Page {ordersPage}</span>
                <button
                  disabled={orders.length < ORDERS_PAGE_SIZE}
                  onClick={() => setOrdersPage((p) => p + 1)}
                  className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-600 hover:text-gray-900 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
