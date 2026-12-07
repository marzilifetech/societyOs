'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Wallet } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';

import { formatINR, resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  DataTable,
  Dialog,
  PageHeader,
  Skeleton,
  StatusChip,
  Text,
  TextField,
  type DataColumn,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { flatLabel, walletTxnStatus, walletTxnType } from '@/lib/display';

type WalletTxn = {
  id: string;
  type: string;
  // A Decimal: it arrives as a string ("1500.00").
  amount: number | string;
  description?: string;
  reference?: string;
  status: string;
  createdAt: string;
  resident?: { user?: { name?: string }; flat?: { block?: string | null; number?: string | null } };
};

type ResidentOption = {
  id: string;
  name: string;
  phone: string | null;
  flat: string | null;
  walletBalance: number;
};

const REFUND_FORM = 'refund-form';

function RefundDialog({
  onClose,
  onSuccess,
}: {
  onClose: () => void;
  onSuccess: (amount: number) => void;
}) {
  const [residentId, setResidentId] = useState('');
  const [residentQuery, setResidentQuery] = useState('');
  const [amount, setAmount] = useState('');
  const [amountError, setAmountError] = useState<string | undefined>();
  const [reason, setReason] = useState('');
  const [reference, setReference] = useState('');

  /**
   * The form used to ask the operator to type a raw resident id ("res_abc123"),
   * which nobody has to hand. Search by name, phone or flat instead.
   */
  const { data: residents = [], isFetching: searching } = useQuery({
    queryKey: ['refund-resident-search', residentQuery],
    queryFn: () =>
      api.get<ResidentOption[]>(
        `/admin/wallet/residents${residentQuery.trim() ? `?q=${encodeURIComponent(residentQuery.trim())}` : ''}`,
      ),
    staleTime: 30_000,
  });

  const selected = residents.find((r) => r.id === residentId) ?? null;

  const refundMutation = useMutation({
    mutationFn: () =>
      api.post('/admin/wallet/refund', {
        residentId: residentId.trim(),
        amount: parseFloat(amount),
        // The API accepts `reason` (this form's label) or `description`.
        // It used to require `description` while forbidding unknown fields, so
        // every submit failed with "property reason should not exist".
        reason: reason.trim(),
        ...(reference.trim() ? { reference: reference.trim() } : {}),
      }),
    onSuccess: () => {
      onSuccess(parseFloat(amount));
    },
    onError: (err: Error & { code?: string }) => {
      toast.error(err.code ? `${err.message} (${err.code})` : err.message);
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    // The browser checked this when the field was a number input (min 1).
    if (amount && !(parseFloat(amount) >= 1)) {
      setAmountError('Enter an amount of at least ₹1.');
      return;
    }
    if (!residentId.trim() || !amount || !reason.trim()) return;
    refundMutation.mutate();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Issue a refund"
      description="The amount goes back to the resident's wallet."
      footer={
        <div className="flex justify-end gap-3">
          <Button tone="outline" onPress={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={REFUND_FORM} loading={refundMutation.isPending}>
            Submit refund
          </Button>
        </div>
      }
    >
      <form id={REFUND_FORM} onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <TextField
            label="Resident"
            value={residentQuery}
            onChangeText={(text) => {
              setResidentQuery(text);
              setResidentId('');
            }}
            placeholder="Search by name, phone or flat…"
            hint={
              selected
                ? `${selected.flat ? `${selected.flat} · ` : ''}Wallet balance ${formatINR(selected.walletBalance)}`
                : undefined
            }
          />
          {!selected ? (
            <div
              aria-label="Matching residents"
              role="group"
              className="flex max-h-48 flex-col divide-y divide-border overflow-y-auto rounded-control border border-border"
            >
              {searching ? (
                <Text variant="caption" tone="muted" className="px-3 py-2">
                  Searching…
                </Text>
              ) : null}
              {!searching && residents.length === 0 ? (
                <Text variant="caption" tone="muted" className="px-3 py-2">
                  No matching resident.
                </Text>
              ) : null}
              {residents.map((r) => (
                <button
                  type="button"
                  key={r.id}
                  onClick={() => {
                    setResidentId(r.id);
                    setResidentQuery(r.name);
                  }}
                  className="flex min-h-12 items-baseline gap-2 px-3 py-2 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                >
                  <Text as="span" variant="body">
                    {r.name}
                  </Text>
                  <Text as="span" variant="caption" tone="muted">
                    {[r.flat, r.phone].filter(Boolean).join(' · ')}
                  </Text>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <TextField
          label="Amount (₹)"
          keyboardType="number-pad"
          value={amount}
          onChangeText={(text) => {
            setAmount(text);
            setAmountError(undefined);
          }}
          required
          placeholder="0.00"
          error={amountError}
        />
        <TextField
          label="Reason"
          multiline
          rows={3}
          value={reason}
          onChangeText={setReason}
          required
          placeholder="Reason for refund…"
        />
        <TextField
          label="Reference (optional)"
          value={reference}
          onChangeText={setReference}
          placeholder="e.g. txn_xyz"
        />
      </form>
    </Dialog>
  );
}

export default function WalletPage() {
  const qc = useQueryClient();
  const [showRefund, setShowRefund] = useState(false);

  const query = useQuery({
    queryKey: ['admin-wallet-activity'],
    queryFn: () => api.get<WalletTxn[]>('/admin/wallet/activity'),
  });
  const transactions = query.data ?? [];

  const handleRefundSuccess = (amount: number) => {
    toast.success(`Refund of ₹${amount.toLocaleString('en-IN')} has been processed.`);
    qc.invalidateQueries({ queryKey: ['admin-wallet-activity'] });
    setShowRefund(false);
  };

  const columns: DataColumn<WalletTxn>[] = [
    {
      key: 'resident',
      header: 'Resident',
      cell: (t) => (
        <div className="flex flex-col">
          <Text variant="bodyStrong">{t.resident?.user?.name ?? '—'}</Text>
          <Text variant="caption" tone="muted">
            {flatLabel(t.resident?.flat)}
          </Text>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      cell: (t) => {
        const view = walletTxnType(t.type);
        return <StatusChip tone={view.tone}>{view.label}</StatusChip>;
      },
    },
    {
      key: 'amount',
      header: 'Amount',
      numeric: true,
      cell: (t) => <Text variant="bodyStrong">{formatINR(Number(t.amount))}</Text>,
    },
    {
      key: 'description',
      header: 'Description',
      cell: (t) => <span className="block max-w-xs truncate">{t.description ?? '—'}</span>,
    },
    { key: 'reference', header: 'Reference', cell: (t) => t.reference ?? '—' },
    {
      key: 'status',
      header: 'Status',
      cell: (t) => {
        const view = walletTxnStatus(t.status);
        return <StatusChip tone={view.tone}>{view.label}</StatusChip>;
      },
    },
    {
      key: 'date',
      header: 'Date',
      cell: (t) =>
        new Date(t.createdAt).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
    },
  ];

  const issueRefund = (
    <Button
      icon={<Plus aria-hidden="true" className="h-4 w-4" />}
      onPress={() => setShowRefund(true)}
    >
      Issue refund
    </Button>
  );

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Wallet activity"
        description="Society wallet transactions and refunds."
        actions={issueRefund}
      />

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => transactions.length === 0 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} height={56} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <Wallet aria-hidden="true" />,
          title: 'No wallet activity yet',
          body: 'Refunds and credits will appear here.',
          action: { label: 'Issue refund', onPress: () => setShowRefund(true) },
        }}
      >
        <DataTable
          caption="Wallet transactions"
          density="compact"
          columns={columns}
          rows={transactions}
          rowKey={(t) => t.id}
        />
      </AsyncState>

      {showRefund ? (
        <RefundDialog onClose={() => setShowRefund(false)} onSuccess={handleRefundSuccess} />
      ) : null}
    </div>
  );
}
