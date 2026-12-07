'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import {
  Badge,
  Button,
  Card,
  Dialog,
  Heading,
  Skeleton,
  Text,
  TextField,
  useConfirm,
} from '@marzi/ui-web';

import { RolePermissionPicker } from '@/components/admin/RolePermissionPicker';
import { roleErrors, roleKeyFor } from '@/lib/admins';
import { api } from '@/lib/api';
import { plural } from '@/lib/display';
import type { Permission } from '@/lib/permissions';

type Role = {
  id: string;
  key: string;
  name: string;
  description?: string | null;
  permissions: Permission[];
  isSystem: boolean;
  societyId: string | null;
};

type Draft = { name: string; description: string; permissions: Permission[] };

/** `role` set: editing it. Unset: a new role, from `start` when duplicating. */
function RoleDialog({ role, start, onClose }: { role?: Role; start: Draft; onClose: () => void }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Draft>(start);
  const [tried, setTried] = useState(false);
  const errors = roleErrors(draft);

  const save = useMutation({
    mutationFn: () =>
      role
        ? api.patch(`/admin/roles/${role.id}`, {
            name: draft.name.trim(),
            description: draft.description.trim(),
            permissions: draft.permissions,
          })
        : api.post('/admin/roles', {
            key: roleKeyFor(draft.name),
            name: draft.name.trim(),
            description: draft.description.trim() || undefined,
            permissions: draft.permissions,
          }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin'] });
      toast.success(
        role ? 'Role saved.' : `${draft.name.trim()} added. You can give it to an admin now.`,
      );
      onClose();
    },
    // The server's reason, word for word: these are the escalation guards
    // ("you cannot grant permissions you do not have").
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={role ? `Edit ${role.name}` : 'New role'}
      description="Pick exactly what this role can do. Anyone given it gets these permissions."
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={save.isPending}
            onPress={() => {
              setTried(true);
              if (!errors.name && !errors.permissions) save.mutate();
            }}
          >
            {role ? 'Save changes' : 'Create role'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Role name"
            value={draft.name}
            onChangeText={(name) => setDraft({ ...draft, name })}
            placeholder="Facility manager"
            maxLength={60}
            error={tried ? errors.name : undefined}
          />
          <TextField
            label="What it is for (optional)"
            value={draft.description}
            onChangeText={(description) => setDraft({ ...draft, description })}
            placeholder="Looks after lifts, pumps and the generator"
            maxLength={200}
          />
        </div>
        <RolePermissionPicker
          selected={draft.permissions}
          onChange={(permissions) => setDraft({ ...draft, permissions })}
        />
        {tried && errors.permissions ? (
          <div role="alert">
            <Text variant="caption" tone="destructive">
              {errors.permissions}
            </Text>
          </div>
        ) : (
          <Text variant="caption" tone="muted">
            {`${plural(draft.permissions.length, 'permission')} chosen`}
          </Text>
        )}
      </div>
    </Dialog>
  );
}

const EMPTY: Draft = { name: '', description: '', permissions: [] };

export function RolesTab() {
  const qc = useQueryClient();
  const [confirm, confirmDialog] = useConfirm();
  const [open, setOpen] = useState<{ role?: Role; start: Draft } | null>(null);

  const { data: roles = [], isLoading } = useQuery<Role[]>({
    queryKey: ['admin', 'roles'],
    queryFn: () => api.get<Role[]>('/admin/roles'),
  });

  const deleteRole = useMutation({
    mutationFn: (roleId: string) => api.delete(`/admin/roles/${roleId}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin'] });
      toast.success('Role deleted.');
    },
    onError: (err: Error) => toast.error(err.message || 'Not deleted. Please try again.'),
  });

  const askDelete = async (role: Role) => {
    const ok = await confirm({
      title: `Delete ${role.name}?`,
      body: 'Admins who have this role lose its permissions.',
      confirmLabel: 'Delete role',
      destructive: true,
    });
    if (ok) deleteRole.mutate(role.id);
  };

  const fromRole = (role: Role, name: string): Draft => ({
    name,
    description: role.description ?? '',
    permissions: role.permissions,
  });

  return (
    <div className="flex flex-col gap-4">
      {confirmDialog}
      <div>
        <Button icon={<Plus aria-hidden="true" />} onPress={() => setOpen({ start: EMPTY })}>
          New role
        </Button>
      </div>

      {isLoading ? (
        <Skeleton height={120} />
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">
          {roles.map((role) => (
            <li key={role.id}>
              <Card padding="md" className="flex h-full flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Heading level={3} className="text-headline">
                    {role.name}
                  </Heading>
                  {role.isSystem ? (
                    <Badge tone="neutral">
                      <Lock aria-hidden="true" className="size-3" /> Built-in
                    </Badge>
                  ) : null}
                </div>
                {role.description ? <Text tone="muted">{role.description}</Text> : null}
                <Text variant="caption" tone="muted">
                  {plural(role.permissions.length, 'permission')}
                </Text>
                <div className="mt-auto flex flex-wrap gap-2 pt-1">
                  {/* Built-ins are duplicated rather than edited: they are
                      re-synced from code on every deploy, so an edit would be
                      silently reverted. */}
                  {role.isSystem ? (
                    <Button
                      size="sm"
                      tone="outline"
                      accessibilityLabel={`Duplicate ${role.name}`}
                      onPress={() => setOpen({ start: fromRole(role, `${role.name} (copy)`) })}
                    >
                      Duplicate
                    </Button>
                  ) : (
                    <>
                      <Button
                        size="sm"
                        tone="outline"
                        accessibilityLabel={`Edit ${role.name}`}
                        onPress={() => setOpen({ role, start: fromRole(role, role.name) })}
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        tone="ghost"
                        accessibilityLabel={`Delete ${role.name}`}
                        disabled={deleteRole.isPending}
                        onPress={() => void askDelete(role)}
                      >
                        Delete
                      </Button>
                    </>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {open ? (
        <RoleDialog role={open.role} start={open.start} onClose={() => setOpen(null)} />
      ) : null}
    </div>
  );
}
