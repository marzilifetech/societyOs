'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';

import { Button, Dialog, TextField, useConfirm } from '@marzi/ui-web';

import { api } from '@/lib/api';
import { societyActions, type SocietyAction } from '@/lib/societies';

type Society = { id: string; name: string; status: string };

const DONE: Record<SocietyAction, (name: string) => string> = {
  archive: (n) => `${n} is archived.`,
  restore: (n) => `${n} is restored.`,
  resume: (n) => `${n} is resumed. Sign-in is open again.`,
  suspend: (n) => `${n} is suspended. Nobody there can sign in until it is resumed.`,
};

/**
 * What the society's state allows — suspend or archive an active one, resume
 * a suspended one, restore an archived one — each with its own progress, so
 * acting on one society never spins the buttons of another.
 */
export function SocietyStatusActions({ society }: { society: Society }) {
  const qc = useQueryClient();
  const [confirm, confirmDialog] = useConfirm();
  const [suspending, setSuspending] = useState(false);
  const [reason, setReason] = useState('');

  const act = useMutation({
    mutationFn: (action: SocietyAction) => {
      const path = `/admin/societies/${society.id}`;
      if (action === 'archive') return api.delete(path);
      if (action === 'suspend')
        return api.patch(`${path}/suspend`, { reason: reason.trim() || undefined });
      return api.patch(`${path}/${action}`, {});
    },
    onSuccess: (_data, action) => {
      void qc.invalidateQueries({ queryKey: ['admin-societies'] });
      void qc.invalidateQueries({ queryKey: ['society-detail', society.id] });
      void qc.invalidateQueries({ queryKey: ['platform-stats'] });
      setSuspending(false);
      setReason('');
      toast.success(DONE[action](society.name));
    },
    onError: (err: Error) => toast.error(err.message || 'Not done. Please try again.'),
  });
  const busy = (a: SocietyAction) => act.isPending && act.variables === a;

  const archive = async () => {
    const ok = await confirm({
      title: `Archive ${society.name}?`,
      body: 'Nobody there can sign in, and it leaves the society list, until it is restored.',
      confirmLabel: 'Archive',
      destructive: true,
    });
    if (ok) act.mutate('archive');
  };

  return (
    <span className="flex justify-end gap-2">
      {confirmDialog}
      {societyActions(society.status).map((action) => {
        if (action === 'suspend') {
          return (
            <Button key={action} size="sm" tone="outline" onPress={() => setSuspending(true)}>
              Suspend
            </Button>
          );
        }
        if (action === 'archive') {
          return (
            <Button
              key={action}
              size="sm"
              tone="ghost"
              disabled={act.isPending}
              onPress={() => void archive()}
            >
              Archive
            </Button>
          );
        }
        return (
          <Button
            key={action}
            size="sm"
            tone="outline"
            loading={busy(action)}
            onPress={() => act.mutate(action)}
          >
            {action === 'resume' ? 'Resume' : 'Restore'}
          </Button>
        );
      })}
      <Dialog
        open={suspending}
        onClose={() => setSuspending(false)}
        size="md"
        title={`Suspend ${society.name}?`}
        description="Residents, staff and admins there cannot sign in until you resume it. Nothing is deleted."
        footer={
          <>
            <Button tone="ghost" onPress={() => setSuspending(false)}>
              Cancel
            </Button>
            <Button tone="platform" loading={busy('suspend')} onPress={() => act.mutate('suspend')}>
              Suspend society
            </Button>
          </>
        }
      >
        <TextField
          label="Reason (optional)"
          hint="Shown to the platform team on the society’s page."
          value={reason}
          onChangeText={setReason}
          multiline
          rows={3}
          maxLength={300}
        />
      </Dialog>
    </span>
  );
}
