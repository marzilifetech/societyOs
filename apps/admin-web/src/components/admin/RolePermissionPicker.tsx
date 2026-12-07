'use client';

import { useQuery } from '@tanstack/react-query';

import { Button, Checkbox, Skeleton, Text } from '@marzi/ui-web';

import { api } from '@/lib/api';
import type { Permission } from '@/lib/permissions';
import { useAccess } from '@/lib/useAccess';

type Catalogue = { groups: { group: string; permissions: Permission[] }[] };

/** 'residents:approve' -> 'Approve' — the group heading already says the noun. */
function actionLabel(permission: string): string {
  const action = permission.split(':').slice(1).join(' ');
  return action.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function resourceLabel(permission: string): string {
  const resource = permission.split(':')[0].replace(/_/g, ' ');
  return resource.charAt(0).toUpperCase() + resource.slice(1);
}

/**
 * Grouped permission checkboxes, driven by the SERVER's catalogue
 * (`GET /admin/permissions`) rather than a hardcoded list — so a permission
 * added in the backend appears here on the next deploy with no UI change.
 *
 * Permissions the current user does not hold render disabled, because the
 * server refuses to let anyone grant beyond their own access. Showing them
 * disabled, with the reason, rather than hiding them makes that ceiling
 * visible, instead of leaving the editor looking arbitrarily incomplete.
 */
export function RolePermissionPicker({
  selected,
  onChange,
  disabled,
}: {
  selected: Permission[];
  onChange: (next: Permission[]) => void;
  disabled?: boolean;
}) {
  const { can, access } = useAccess();
  const { data } = useQuery<Catalogue>({
    queryKey: ['admin', 'permissions'],
    queryFn: () => api.get<Catalogue>('/admin/permissions'),
    staleTime: 5 * 60_000,
  });

  const chosen = new Set<string>(selected);

  const toggle = (permission: Permission, on: boolean) => {
    const next = new Set<string>(chosen);
    if (on) next.add(permission);
    else next.delete(permission);
    onChange([...next] as Permission[]);
  };

  const toggleGroup = (permissions: Permission[], allOn: boolean) => {
    const grantable = permissions.filter((p) => can(p));
    const next = new Set<string>(chosen);
    grantable.forEach((p) => (allOn ? next.delete(p) : next.add(p)));
    onChange([...next] as Permission[]);
  };

  if (!data) return <Skeleton height={160} />;

  return (
    <div className="flex flex-col gap-4">
      {data.groups.map(({ group, permissions }) => {
        const grantable = permissions.filter((p) => can(p));
        const allOn = grantable.length > 0 && grantable.every((p) => chosen.has(p));
        return (
          <div
            key={group}
            role="group"
            aria-label={group}
            className="overflow-hidden rounded-control border border-border"
          >
            <div className="flex items-center justify-between gap-3 border-b border-border bg-band-subtle px-4 py-1">
              <Text variant="overline" tone="muted">
                {group}
              </Text>
              {!disabled && grantable.length > 0 ? (
                <Button
                  size="sm"
                  tone="ghost"
                  accessibilityLabel={`${allOn ? 'Clear' : 'Select all'}: ${group}`}
                  onPress={() => toggleGroup(permissions, allOn)}
                >
                  {allOn ? 'Clear' : 'Select all'}
                </Button>
              ) : null}
            </div>
            <div className="grid gap-x-6 gap-y-1 p-3 sm:grid-cols-2">
              {permissions.map((permission) => {
                const grantableHere = can(permission);
                return (
                  <Checkbox
                    key={permission}
                    label={actionLabel(permission)}
                    description={
                      grantableHere
                        ? resourceLabel(permission)
                        : `${resourceLabel(permission)} — you don't hold this, so you can't grant it`
                    }
                    value={chosen.has(permission)}
                    onValueChange={(on) => toggle(permission, on)}
                    disabled={disabled || !grantableHere}
                  />
                );
              })}
            </div>
          </div>
        );
      })}

      {access?.isSuperAdmin ? null : (
        <Text variant="caption" tone="muted">
          Permissions you can&apos;t tick are ones you don&apos;t hold yourself: the server refuses
          to grant them.
        </Text>
      )}
    </div>
  );
}
