'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Megaphone, Plus, Send } from 'lucide-react';
import { useState } from 'react';

import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  showToast,
} from '@marzi/ui-web';

import { AdminNoticeCard } from '@/components/admin/notices/AdminNoticeCard';
import { NoticeFormDialog } from '@/components/admin/notices/NoticeFormDialog';
import { PushDialog } from '@/components/admin/notices/PushDialog';
import { NotificationHealthCard } from '@/components/admin/NotificationHealthCard';
import { api } from '@/lib/api';
import {
  noticePayload,
  pinAction,
  pushPayload,
  type AdminNotice,
  type NoticeForm,
  type PushForm,
} from '@/lib/notices';

const failed = (fallback: string) => (err: unknown) =>
  showToast({ tone: 'danger', message: (err as Error)?.message || fallback });

export default function NoticesPage() {
  const qc = useQueryClient();
  // null: closed; 'new': writing one; a notice: editing it.
  const [editing, setEditing] = useState<AdminNotice | 'new' | null>(null);
  const [pushing, setPushing] = useState(false);
  const [deleting, setDeleting] = useState<AdminNotice | null>(null);

  const notices = useQuery({
    queryKey: ['admin-notices'],
    queryFn: () => api.get<AdminNotice[]>('/notices'),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin-notices'] });

  const save = useMutation({
    mutationFn: (form: NoticeForm) =>
      editing && editing !== 'new'
        ? api.patch(`/notices/${editing.id}`, noticePayload(form))
        : api.post('/notices', noticePayload(form)),
    onSuccess: () => {
      void refresh();
      showToast({
        tone: 'success',
        message: editing === 'new' ? 'Notice published' : 'Notice updated',
      });
      setEditing(null);
    },
    onError: failed('The notice could not be saved'),
  });

  const togglePin = useMutation({
    mutationFn: (notice: AdminNotice) => api.patch(pinAction(notice).path, {}),
    onSuccess: (_data, notice) => {
      void refresh();
      showToast({ tone: 'success', message: pinAction(notice).done });
    },
    onError: failed('The pin could not be changed'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/notices/${id}`),
    onSuccess: () => {
      void refresh();
      showToast({ tone: 'success', message: 'Notice deleted' });
    },
    onError: failed('The notice could not be deleted'),
  });

  const push = useMutation({
    mutationFn: (form: PushForm) =>
      api.post<{ scheduled?: boolean; sent?: number | boolean }>(
        '/admin/notifications/push',
        pushPayload(form),
      ),
    // Say what actually happened: a time in the past sends at once, and a
    // block, flat or user list can match nobody in this society.
    onSuccess: (res, form) => {
      if (res?.sent === 0) {
        showToast({
          tone: 'warning',
          message:
            'Nobody matched those recipients, so nothing was sent. Check the blocks, flats or user IDs.',
        });
        return;
      }
      let message = 'Push notification sent';
      if (res?.scheduled) message = 'Push notification scheduled';
      else if (form.scheduledAt) message = 'That time has passed, so it was sent now';
      showToast({ tone: 'success', message });
      setPushing(false);
    },
    onError: failed('The push notification could not be sent'),
  });

  const list = Array.isArray(notices.data) ? notices.data : [];
  let body;
  if (notices.isPending) {
    body = (
      <div className="flex flex-col gap-3">
        <Skeleton height={120} />
        <Skeleton height={120} />
      </div>
    );
  } else if (notices.isError) {
    body = (
      <ErrorState
        body="Notices couldn't be loaded. Your data is safe — please try again."
        onRetry={() => void notices.refetch()}
      />
    );
  } else if (list.length === 0) {
    body = (
      <EmptyState
        icon={<Megaphone className="h-8 w-8" />}
        title="No notices yet"
        body="Publish your first notice to tell residents what is happening."
        action={{ label: 'New notice', onPress: () => setEditing('new') }}
      />
    );
  } else {
    body = (
      <div className="flex flex-col gap-3">
        {list.map((n) => (
          <AdminNoticeCard
            key={n.id}
            notice={n}
            busy={
              (togglePin.isPending && togglePin.variables?.id === n.id) ||
              (remove.isPending && remove.variables === n.id)
            }
            onTogglePin={() => togglePin.mutate(n)}
            onEdit={() => setEditing(n)}
            onDelete={() => setDeleting(n)}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Notices"
        description="What residents see on the notice board, and push notifications to their phones."
        actions={
          <>
            <Button
              tone="outline"
              icon={<Send className="h-4 w-4" />}
              onPress={() => setPushing(true)}
            >
              Send push
            </Button>
            <Button icon={<Plus className="h-4 w-4" />} onPress={() => setEditing('new')}>
              New notice
            </Button>
          </>
        }
      />

      <NotificationHealthCard />

      {body}

      <NoticeFormDialog
        open={editing != null}
        notice={editing === 'new' ? null : editing}
        saving={save.isPending}
        onClose={() => setEditing(null)}
        onSave={(form) => save.mutate(form)}
      />
      <PushDialog
        open={pushing}
        sending={push.isPending}
        onClose={() => setPushing(false)}
        onSend={(form) => push.mutate(form)}
      />
      <ConfirmDialog
        visible={deleting != null}
        title={`Delete “${deleting?.title ?? ''}”?`}
        body="Residents will no longer see it. This cannot be undone."
        confirmLabel="Delete notice"
        cancelLabel="Keep it"
        destructive
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id);
          setDeleting(null);
        }}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
