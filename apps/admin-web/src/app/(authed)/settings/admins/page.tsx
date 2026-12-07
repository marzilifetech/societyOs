'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Banner,
  Button,
  Card,
  DataTable,
  Dialog,
  EmptyState,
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

import { adminErrors, adminPhone, parseBlocks } from '@/lib/admins';
import { api } from '@/lib/api';
import { plural } from '@/lib/display';
import { PERMISSIONS } from '@/lib/permissions';
import { nationalNumber, spacedNumber } from '@/lib/phone-input';
import { useAccess } from '@/lib/useAccess';

import { RolesTab } from './RolesTab';

/** As GET /admin/admins returns it: one grant of a role to a person. */
type AdminRow = {
  id: string;
  user: { id: string; name: string | null; phone: string; status: string };
  roleKey: string;
  roleName: string;
  permissions: string[];
  blocks: string[];
  isActive: boolean;
};

type Role = {
  id: string;
  key: string;
  name: string;
  description?: string;
  permissions: string[];
  isSystem: boolean;
};

const phoneLabel = (phone: string) => {
  const national = nationalNumber(phone);
  return national.length === 10 ? spacedNumber(national) : phone;
};

const roleOptions = (roles: Role[]) =>
  roles.map((r) => ({ value: r.key, label: r.isSystem ? r.name : `${r.name} (custom)` }));

const roleHint = (roles: Role[], key: string) => {
  const role = roles.find((r) => r.key === key);
  if (!role) return undefined;
  const count = plural(role.permissions.length, 'permission');
  return role.description ? `${role.description} — ${count}` : count;
};

/** The block-scope field, shared by add and change. */
function BlocksField({
  value,
  onChangeText,
  myBlocks,
}: {
  value: string;
  onChangeText: (v: string) => void;
  myBlocks: string[] | null;
}) {
  return (
    <TextField
      label={myBlocks ? 'Blocks they look after' : 'Blocks they look after (optional)'}
      value={value}
      onChangeText={onChangeText}
      placeholder={myBlocks ? `${myBlocks[0] ?? 'A'}` : 'A, B, Tower 2'}
      hint={
        myBlocks
          ? `Separate blocks with commas. You can only give access within ${myBlocks.join(', ')}.`
          : 'Separate blocks with commas. Leave it blank for the whole society.'
      }
    />
  );
}

function AddAdminDialog({
  roles,
  myBlocks,
  onClose,
}: {
  roles: Role[];
  myBlocks: string[] | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ phone: '', name: '', roleKey: '', blocks: '' });
  const [tried, setTried] = useState(false);
  const errors = adminErrors(form);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const add = useMutation({
    mutationFn: () =>
      api.post('/admin/admins', {
        phone: adminPhone(form.phone),
        name: form.name.trim() || undefined,
        roleKey: form.roleKey,
        blocks: parseBlocks(form.blocks),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin'] });
      toast.success('Added. Their access starts when they first sign in.');
      onClose();
    },
    // The server's reason, word for word: these are the escalation guards
    // ("you cannot grant permissions you do not have"), and paraphrasing them
    // would hide exactly why the action was refused.
    onError: (err: Error) => toast.error(err.message || 'Not added. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title="Add an admin"
      description="They don't need an account yet: one is made for them, and it starts when they first sign in."
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={add.isPending}
            onPress={() => {
              setTried(true);
              if (Object.keys(errors).length === 0) add.mutate();
            }}
          >
            Add admin
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <TextField
          label="Mobile number"
          prefix="+91"
          keyboardType="phone-pad"
          value={form.phone}
          onChangeText={(t) => {
            const national = nationalNumber(t);
            set({ phone: national.length === 10 ? spacedNumber(national).slice(4) : t });
          }}
          placeholder="98765 43210"
          error={tried ? errors.phone : undefined}
        />
        <TextField
          label="Name (optional)"
          value={form.name}
          onChangeText={(name) => set({ name })}
          placeholder="Anita Rao"
          error={tried ? errors.name : undefined}
        />
        <Select
          label="Role"
          value={form.roleKey || null}
          onChange={(roleKey) => set({ roleKey })}
          options={roleOptions(roles)}
          placeholder="Choose a role"
          hint={roleHint(roles, form.roleKey)}
          error={tried ? errors.roleKey : undefined}
        />
        <BlocksField
          value={form.blocks}
          onChangeText={(blocks) => set({ blocks })}
          myBlocks={myBlocks}
        />
      </div>
    </Dialog>
  );
}

/**
 * Change a person's role or blocks in place: by grant id, not by re-adding
 * their number, where a typo would invite a second person instead.
 */
function ChangeAdminDialog({
  admin,
  roles,
  myBlocks,
  onClose,
}: {
  admin: AdminRow;
  roles: Role[];
  myBlocks: string[] | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [roleKey, setRoleKey] = useState(admin.roleKey);
  const [blocks, setBlocks] = useState(admin.blocks.join(', '));

  const save = useMutation({
    mutationFn: () =>
      api.patch(`/admin/admins/${admin.id}`, { roleKey, blocks: parseBlocks(blocks) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin'] });
      toast.success('Saved.');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title={`Change ${admin.user.name ?? phoneLabel(admin.user.phone)}`}
      description="What they can do, and which blocks they see."
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button loading={save.isPending} onPress={() => save.mutate()}>
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Select
          label="Role"
          value={roleKey}
          onChange={setRoleKey}
          options={roleOptions(roles)}
          hint={roleHint(roles, roleKey)}
        />
        <BlocksField value={blocks} onChangeText={setBlocks} myBlocks={myBlocks} />
      </div>
    </Dialog>
  );
}

function statusChip(a: AdminRow) {
  if (!a.isActive) return <StatusChip tone="neutral">Turned off</StatusChip>;
  if (a.user.status === 'PENDING') {
    return <StatusChip tone="warning">Invited — not signed in yet</StatusChip>;
  }
  return <StatusChip tone="success">Active</StatusChip>;
}

function AdminsTab() {
  const qc = useQueryClient();
  const { isBlockScoped, blocks } = useAccess();
  const myBlocks = isBlockScoped ? blocks : null;
  const [confirm, confirmDialog] = useConfirm();
  const [adding, setAdding] = useState(false);
  const [changing, setChanging] = useState<AdminRow | null>(null);

  const query = useQuery<AdminRow[]>({
    queryKey: ['admin', 'admins'],
    queryFn: () => api.get<AdminRow[]>('/admin/admins'),
  });
  const admins = query.data ?? [];
  const { data: roles = [] } = useQuery<Role[]>({
    queryKey: ['admin', 'roles'],
    queryFn: () => api.get<Role[]>('/admin/roles'),
  });

  const remove = useMutation({
    mutationFn: (grantId: string) => api.delete(`/admin/admins/${grantId}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin'] });
      toast.success('Removed. They no longer have access to this console.');
    },
    onError: (err: Error) => toast.error(err.message || 'Not removed. Please try again.'),
  });

  const askRemove = async (a: AdminRow) => {
    const ok = await confirm({
      title: `Remove ${a.user.name ?? phoneLabel(a.user.phone)}?`,
      body: `They lose the ${a.roleName} role and their access to this console.`,
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (ok) remove.mutate(a.id);
  };

  const columns: DataColumn<AdminRow>[] = [
    {
      key: 'person',
      header: 'Person',
      cell: (a) => (
        <div className="flex flex-col">
          <Text variant="bodyStrong">{a.user.name ?? 'No name yet'}</Text>
          <Text variant="caption" tone="muted">
            {phoneLabel(a.user.phone)}
          </Text>
        </div>
      ),
    },
    { key: 'role', header: 'Role', cell: (a) => a.roleName },
    {
      key: 'blocks',
      header: 'Blocks',
      cell: (a) => (a.blocks.length ? a.blocks.join(', ') : 'Whole society'),
    },
    { key: 'status', header: 'Status', cell: statusChip },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (a) => (
        <div className="flex justify-end gap-2">
          <Button
            size="sm"
            tone="outline"
            accessibilityLabel={`Change ${a.user.name ?? phoneLabel(a.user.phone)}`}
            onPress={() => setChanging(a)}
          >
            Change
          </Button>
          <Button
            size="sm"
            tone="ghost"
            disabled={remove.isPending}
            accessibilityLabel={`Remove ${a.user.name ?? phoneLabel(a.user.phone)}`}
            onPress={() => void askRemove(a)}
          >
            Remove
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {confirmDialog}
      {myBlocks ? (
        <Banner
          tone="info"
          title={`You look after ${myBlocks.join(', ')}, so you can only give access within those blocks.`}
          announce={false}
        />
      ) : null}
      <div>
        <Button icon={<Plus aria-hidden="true" />} onPress={() => setAdding(true)}>
          Add an admin
        </Button>
      </div>
      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => admins.length === 0 })}
        loading={<Skeleton height={160} />}
        onRetry={() => void query.refetch()}
        empty={{
          icon: <ShieldCheck aria-hidden="true" />,
          title: 'No admins yet',
          body: 'Add someone from the office and give them a role.',
        }}
      >
        <DataTable
          caption="Admins and their roles"
          columns={columns}
          rows={admins}
          rowKey={(a) => a.id}
          density="compact"
        />
      </AsyncState>

      {adding ? (
        <AddAdminDialog roles={roles} myBlocks={myBlocks} onClose={() => setAdding(false)} />
      ) : null}
      {changing ? (
        <ChangeAdminDialog
          admin={changing}
          roles={roles}
          myBlocks={myBlocks}
          onClose={() => setChanging(null)}
        />
      ) : null}
    </div>
  );
}

export default function ManageAdminsPage() {
  const { can } = useAccess();

  if (!can(PERMISSIONS.ADMINS_MANAGE)) {
    return (
      <div className="flex max-w-xl flex-col gap-5 p-5 lg:px-8 lg:py-6">
        <Card padding="md">
          <EmptyState
            icon={<ShieldCheck aria-hidden="true" />}
            title="Not available to you"
            body="Managing admins needs the “Manage admins” permission. Ask the society’s owner to give it to you."
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Admins"
        description="A society can have as many admins as it needs. Each one has a role, and can be limited to some blocks."
      />
      <Tabs
        accessibilityLabel="Admins and roles"
        items={[
          { value: 'admins', label: 'Admins', content: <AdminsTab /> },
          { value: 'roles', label: 'Roles and permissions', content: <RolesTab /> },
        ]}
      />
    </div>
  );
}
