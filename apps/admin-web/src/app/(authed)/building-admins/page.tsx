'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Badge,
  Button,
  DataTable,
  Dialog,
  PageHeader,
  Skeleton,
  TextField,
  useConfirm,
  type DataColumn,
} from '@marzi/ui-web';

import { adminPhone, adminPhoneError } from '@/lib/admins';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/datetime';
import { nationalNumber, spacedNumber } from '@/lib/phone-input';

/** As GET /admin/building-admins returns it. */
type Admin = {
  id: string;
  name: string;
  phone: string;
  status: string;
  role: 'ADMIN' | 'BUILDING_ADMIN';
  createdAt: string;
};

const ROLE_LABEL: Record<Admin['role'], string> = {
  ADMIN: 'Society admin',
  BUILDING_ADMIN: 'Building admin',
};

/** "+91 98765 43210" when the stored number is a mobile; as stored otherwise. */
const phoneLabel = (phone: string) => {
  const national = nationalNumber(phone);
  return national.length === 10 ? spacedNumber(national) : phone;
};

function AddAdminDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [tried, setTried] = useState(false);
  const errors = {
    name: name.trim() ? undefined : 'Enter their name.',
    phone: adminPhoneError(phone),
  };

  const create = useMutation({
    // +91 and ten digits, as sign-in looks them up: a number saved as typed
    // ("98765 43210") could never sign in.
    mutationFn: () =>
      api.post('/admin/building-admins', { name: name.trim(), phone: adminPhone(phone) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['building-admins'] });
      toast.success(`${name.trim()} can now sign in to this console with their mobile number.`);
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not added. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title="Add a society admin"
      description="They sign in with this mobile number and get full access to this society."
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={create.isPending}
            onPress={() => {
              setTried(true);
              if (!errors.name && !errors.phone) create.mutate();
            }}
          >
            Add admin
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <TextField
          label="Full name"
          value={name}
          onChangeText={setName}
          placeholder="Anita Rao"
          error={tried ? errors.name : undefined}
        />
        <TextField
          label="Mobile number"
          prefix="+91"
          keyboardType="phone-pad"
          value={phone}
          onChangeText={(t) => {
            const national = nationalNumber(t);
            setPhone(national.length === 10 ? spacedNumber(national).slice(4) : t);
          }}
          placeholder="98765 43210"
          error={tried ? errors.phone : undefined}
        />
      </div>
    </Dialog>
  );
}

export default function BuildingAdminsPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);

  const query = useQuery({
    queryKey: ['building-admins'],
    queryFn: () => api.get<Admin[]>('/admin/building-admins'),
  });
  const admins = query.data ?? [];

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/building-admins/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['building-admins'] });
      toast.success('Removed. They can no longer sign in to this console.');
    },
    onError: (err: Error) => toast.error(err.message || 'Not removed. Please try again.'),
  });

  const askRemove = async (admin: Admin) => {
    const ok = await confirm({
      title: `Remove ${admin.name}?`,
      body: 'Their account is deleted and they can no longer sign in to this console.',
      confirmLabel: 'Remove admin',
      destructive: true,
    });
    if (ok) remove.mutate(admin.id);
  };

  const columns: DataColumn<Admin>[] = [
    { key: 'name', header: 'Name', cell: (a) => a.name },
    {
      key: 'role',
      header: 'Role',
      cell: (a) => <Badge tone="neutral">{ROLE_LABEL[a.role]}</Badge>,
    },
    { key: 'phone', header: 'Mobile number', cell: (a) => phoneLabel(a.phone) },
    { key: 'added', header: 'Added', cell: (a) => formatDate(a.createdAt) },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (a) => (
        <Button
          size="sm"
          tone="outline"
          disabled={remove.isPending}
          accessibilityLabel={`Remove ${a.name}`}
          onPress={() => void askRemove(a)}
        >
          Remove
        </Button>
      ),
    },
  ];

  return (
    <div className="flex max-w-4xl flex-col gap-5 p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      <PageHeader
        title="Admins"
        description="People with full access to this society's console. They sign in with their mobile number."
        actions={
          <Button icon={<Plus aria-hidden="true" />} onPress={() => setAdding(true)}>
            Add admin
          </Button>
        }
      />

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => admins.length === 0 })}
        loading={<Skeleton height={160} />}
        onRetry={() => void query.refetch()}
        empty={{
          icon: <ShieldCheck aria-hidden="true" />,
          title: 'No admins yet',
          body: 'Add someone from the office to share the work of running this society.',
          action: { label: 'Add admin', onPress: () => setAdding(true) },
        }}
      >
        <DataTable
          caption="Admins of this society"
          columns={columns}
          rows={admins}
          rowKey={(a) => a.id}
          density="compact"
        />
      </AsyncState>

      {adding ? <AddAdminDialog onClose={() => setAdding(false)} /> : null}
    </div>
  );
}
