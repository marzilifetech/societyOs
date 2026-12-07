'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Inbox, Plus, Store } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  ChipGroup,
  DataTable,
  Dialog,
  PageHeader,
  Select,
  Skeleton,
  StatusChip,
  Tabs,
  Text,
  TextField,
  useConfirm,
  type DataColumn,
} from '@marzi/ui-web';

import { PageStepper } from '@/components/ui/PageStepper';
import { api } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/datetime';
import { flatLabel, orderItemCount, personName, plural } from '@/lib/display';
import {
  EMPTY_VENDOR,
  ORDER_FILTERS,
  ORDERS_PAGE_SIZE,
  VENDOR_CATEGORIES,
  nextOrderStep,
  orderCanBeCancelled,
  orderStatusView,
  ordersPath,
  vendorCategoryLabel,
  vendorErrors,
  vendorFormFrom,
  vendorPayload,
  type OrderFilter,
  type VendorForm,
} from '@/lib/vendors';

/** As GET /vendors returns it; the office also gets the switched-off ones. */
type Vendor = {
  id: string;
  name: string;
  category: string;
  phone: string | null;
  logoUrl: string | null;
  isActive: boolean;
};

/** As GET /vendors/orders returns it. */
type VendorOrder = {
  id: string;
  vendor?: { name: string } | null;
  resident?: {
    user?: { name: string | null } | null;
    flat?: { block: string; number: string } | null;
  } | null;
  items: unknown;
  /** A Decimal, as a string. */
  totalAmount: string | number;
  status: string;
  createdAt: string;
};

const VENDORS = ['vendors'];
const ORDERS = ['vendor-orders'];

/** `vendor` set: editing it. Unset: adding one. */
function VendorDialog({ vendor, onClose }: { vendor?: Vendor; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<VendorForm>(vendor ? vendorFormFrom(vendor) : EMPTY_VENDOR);
  const [tried, setTried] = useState(false);
  const errors = vendorErrors(form);
  const set = (key: keyof VendorForm) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));
  const shown = (e?: string) => (tried ? e : undefined);

  const save = useMutation({
    mutationFn: () => {
      const body = vendorPayload(form, { editing: Boolean(vendor) });
      return vendor ? api.patch(`/vendors/${vendor.id}`, body) : api.post('/vendors', body);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: VENDORS });
      toast.success(vendor ? 'Vendor saved.' : 'Vendor added. Residents can order from them now.');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title={vendor ? `Edit ${vendor.name}` : 'Add a vendor'}
      description="Residents see the vendor in the app and can call or order from them."
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={save.isPending}
            onPress={() => {
              setTried(true);
              if (Object.keys(errors).length === 0) save.mutate();
            }}
          >
            {vendor ? 'Save' : 'Add vendor'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <TextField
          label="Name"
          value={form.name}
          onChangeText={set('name')}
          placeholder="Fresh Mart"
          maxLength={120}
          error={shown(errors.name)}
        />
        <Select
          label="Category"
          value={form.category}
          onChange={set('category')}
          options={VENDOR_CATEGORIES}
        />
        <TextField
          label="Phone"
          value={form.phone}
          onChangeText={set('phone')}
          placeholder="98765 43210"
          keyboardType="phone-pad"
          hint="Residents call this number from the app."
          error={shown(errors.phone)}
        />
        <TextField
          label="Logo link (optional)"
          value={form.logoUrl}
          onChangeText={set('logoUrl')}
          placeholder="https://"
          error={shown(errors.logoUrl)}
        />
      </div>
    </Dialog>
  );
}

function VendorMark({ vendor }: { vendor: Vendor }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-control bg-band text-label text-primary-ink"
    >
      {vendor.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={vendor.logoUrl} alt="" className="size-full object-cover" />
      ) : (
        vendor.name.slice(0, 2).toUpperCase()
      )}
    </span>
  );
}

function VendorsTab({ onEdit, onAdd }: { onEdit: (v: Vendor) => void; onAdd: () => void }) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: VENDORS,
    // The list pages at 20 by default; a society has far fewer than 100.
    queryFn: () => api.get<Vendor[]>('/vendors?limit=100'),
  });
  const vendors = query.data ?? [];

  const toggle = useMutation({
    mutationFn: (v: Vendor) => api.patch(`/vendors/${v.id}`, { isActive: !v.isActive }),
    onSuccess: (_data, v) => {
      void qc.invalidateQueries({ queryKey: VENDORS });
      toast.success(
        v.isActive
          ? `${v.name} is switched off. Residents cannot order from them.`
          : `${v.name} is taking orders again.`,
      );
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  const columns: DataColumn<Vendor>[] = [
    {
      key: 'vendor',
      header: 'Vendor',
      cell: (v) => (
        <span className="flex items-center gap-3">
          <VendorMark vendor={v} />
          <Text as="span" variant="bodyStrong">
            {v.name}
          </Text>
        </span>
      ),
    },
    { key: 'category', header: 'Category', cell: (v) => vendorCategoryLabel(v.category) },
    { key: 'phone', header: 'Phone', cell: (v) => v.phone || '—' },
    {
      key: 'status',
      header: 'Status',
      cell: (v) => (
        <StatusChip tone={v.isActive ? 'success' : 'neutral'}>
          {v.isActive ? 'Taking orders' : 'Switched off'}
        </StatusChip>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (v) => (
        <span className="flex justify-end gap-2">
          <Button size="sm" tone="outline" onPress={() => onEdit(v)}>
            Edit
          </Button>
          <Button
            size="sm"
            tone="ghost"
            disabled={toggle.isPending}
            onPress={() => toggle.mutate(v)}
          >
            {v.isActive ? 'Switch off' : 'Switch on'}
          </Button>
        </span>
      ),
    },
  ];

  return (
    <AsyncState
      state={resolveAsyncState(query, { isEmpty: () => vendors.length === 0 })}
      loading={
        <div className="flex flex-col gap-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} height={64} />
          ))}
        </div>
      }
      onRetry={() => void query.refetch()}
      empty={{
        icon: <Store aria-hidden="true" />,
        title: 'No vendors yet',
        body: 'Add the shops and services residents order from.',
        action: { label: 'Add a vendor', onPress: onAdd },
      }}
    >
      <DataTable
        caption="Vendors"
        density="compact"
        columns={columns}
        rows={vendors}
        rowKey={(v) => v.id}
      />
    </AsyncState>
  );
}

function OrdersTab() {
  const qc = useQueryClient();
  const [confirm, confirmDialog] = useConfirm();
  const [filter, setFilter] = useState<OrderFilter>('ALL');
  const [page, setPage] = useState(1);

  const query = useQuery({
    queryKey: [...ORDERS, filter, page],
    // A paginated list: the API client unwraps the envelope to the array.
    queryFn: () => api.get<VendorOrder[]>(ordersPath(page, filter)),
  });
  const orders = query.data ?? [];

  const move = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/vendors/orders/${id}/status`, { status }),
    onSuccess: (_data, { status }) => {
      void qc.invalidateQueries({ queryKey: ORDERS });
      toast.success(`Marked ${orderStatusView(status).label.toLowerCase()}.`);
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  const askCancel = async (o: VendorOrder) => {
    const ok = await confirm({
      title: `Cancel the order from ${personName(o.resident, 'this resident')}?`,
      body: 'The resident sees it as cancelled in the app.',
      confirmLabel: 'Cancel order',
      cancelLabel: 'Keep it',
      destructive: true,
    });
    if (ok) move.mutate({ id: o.id, status: 'CANCELLED' });
  };

  const columns: DataColumn<VendorOrder>[] = [
    {
      key: 'resident',
      header: 'Resident',
      cell: (o) => (
        <span className="flex flex-col">
          <Text as="span" variant="bodyStrong">
            {personName(o.resident)}
          </Text>
          <Text as="span" variant="caption" tone="muted">
            {flatLabel(o.resident?.flat)}
          </Text>
        </span>
      ),
    },
    { key: 'vendor', header: 'Vendor', cell: (o) => o.vendor?.name ?? '—' },
    {
      key: 'items',
      header: 'Items',
      numeric: true,
      cell: (o) => orderItemCount(o.items) ?? '—',
    },
    {
      key: 'total',
      header: 'Total',
      numeric: true,
      cell: (o) => formatCurrency(Number(o.totalAmount)),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (o) => {
        const s = orderStatusView(o.status);
        return <StatusChip tone={s.tone}>{s.label}</StatusChip>;
      },
    },
    {
      key: 'ordered',
      header: 'Ordered',
      cell: (o) => <span className="whitespace-nowrap">{formatDate(o.createdAt) || '—'}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (o) => {
        const next = nextOrderStep(o.status);
        return (
          <span className="flex justify-end gap-2">
            {next ? (
              <Button
                size="sm"
                disabled={move.isPending}
                onPress={() => move.mutate({ id: o.id, status: next.status })}
              >
                {next.label}
              </Button>
            ) : null}
            {orderCanBeCancelled(o.status) ? (
              <Button
                size="sm"
                tone="ghost"
                disabled={move.isPending}
                onPress={() => void askCancel(o)}
              >
                Cancel
              </Button>
            ) : null}
          </span>
        );
      },
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {confirmDialog}
      <div className="flex flex-col gap-2">
        <Text variant="label">Show</Text>
        <ChipGroup<OrderFilter>
          accessibilityLabel="Show"
          value={[filter]}
          onChange={(v) => {
            setFilter(v[0] ?? 'ALL');
            setPage(1);
          }}
          options={ORDER_FILTERS.map((f) => ({
            value: f,
            label: f === 'ALL' ? 'All' : orderStatusView(f).label,
          }))}
        />
      </div>
      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => orders.length === 0 && page === 1 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={64} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <Inbox aria-hidden="true" />,
          title: filter === 'ALL' ? 'No orders yet' : 'None here',
          body:
            filter === 'ALL'
              ? 'Orders residents place in the app appear here.'
              : 'Choose another status to see the rest.',
        }}
      >
        <div className="flex flex-col gap-4">
          <DataTable
            caption="Orders"
            density="compact"
            columns={columns}
            rows={orders}
            rowKey={(o) => o.id}
            empty={<Text tone="muted">No more orders.</Text>}
          />
          <PageStepper
            page={page}
            rowsOnPage={orders.length}
            pageSize={ORDERS_PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      </AsyncState>
    </div>
  );
}

export default function VendorsPage() {
  const [dialog, setDialog] = useState<{ vendor?: Vendor } | null>(null);
  const vendors = useQuery({
    queryKey: VENDORS,
    queryFn: () => api.get<Vendor[]>('/vendors?limit=100'),
  });
  const taking = (vendors.data ?? []).filter((v) => v.isActive).length;

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      {dialog ? <VendorDialog vendor={dialog.vendor} onClose={() => setDialog(null)} /> : null}
      <PageHeader
        title="Vendors"
        description={
          vendors.data
            ? `${plural(taking, 'vendor')} taking orders from residents.`
            : 'Shops and services residents order from.'
        }
        actions={
          <Button icon={<Plus aria-hidden="true" />} onPress={() => setDialog({})}>
            Add vendor
          </Button>
        }
      />
      <Tabs
        accessibilityLabel="Vendors and orders"
        items={[
          {
            value: 'vendors',
            label: 'Vendors',
            content: (
              <VendorsTab onEdit={(vendor) => setDialog({ vendor })} onAdd={() => setDialog({})} />
            ),
          },
          { value: 'orders', label: 'Orders', content: <OrdersTab /> },
        ]}
      />
    </div>
  );
}
