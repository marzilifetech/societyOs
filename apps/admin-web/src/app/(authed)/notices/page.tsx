'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Megaphone, Pin, X, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { NotificationHealthCard } from '@/components/admin/NotificationHealthCard';
import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';

const CATEGORIES = ['GENERAL', 'MAINTENANCE', 'EVENT', 'EMERGENCY', 'FINANCE'];

interface EditNoticeForm {
  title: string;
  body: string;
  category: string;
  isPinned: boolean;
  expiresAt: string;
}

function EditNoticeModal({
  notice,
  onClose,
  onSave,
  isPending,
}: {
  notice: any;
  onClose: () => void;
  onSave: (id: string, dto: EditNoticeForm) => void;
  isPending: boolean;
}) {
  const [form, setForm] = useState<EditNoticeForm>({
    title: notice.title ?? '',
    body: notice.body ?? '',
    category: notice.category ?? 'GENERAL',
    isPinned: notice.isPinned ?? false,
    expiresAt: notice.expiresAt ? notice.expiresAt.slice(0, 10) : '',
  });

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="mx-4 w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold text-gray-900">Edit Notice</h3>
          <button
            className="text-gray-400 hover:text-gray-600"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-3">
          <input
            className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary-400"
            placeholder="Title *"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          />
          <textarea
            className="min-h-[100px] w-full resize-none rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-primary-400"
            placeholder="Content *"
            value={form.body}
            onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
          />
          <div className="flex gap-3">
            <select
              className="flex-1 rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
            >
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <input
              type="date"
              className="flex-1 rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
              value={form.expiresAt}
              onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))}
            />
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={form.isPinned}
              onChange={(e) => setForm((f) => ({ ...f, isPinned: e.target.checked }))}
              className="rounded"
            />
            Pin this notice (shows at top)
          </label>
          <div className="flex gap-2 pt-1">
            <button
              className="flex-1 rounded-xl bg-primary-500 px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
              onClick={() => onSave(notice.id, form)}
              disabled={!form.title || !form.body || isPending}
            >
              {isPending ? 'Saving…' : 'Save Changes'}
            </button>
            <button
              className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm text-gray-600 transition-colors hover:border-gray-300"
              onClick={onClose}
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface PushForm {
  title: string;
  body: string;
  targetType: 'ALL' | 'FLAT' | 'BLOCK' | 'INDIVIDUAL';
  targetIds: string;
  scheduledAt: string;
}

export default function NoticesPage() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingNotice, setEditingNotice] = useState<any | null>(null);
  const [showPushForm, setShowPushForm] = useState(false);
  const [pushForm, setPushForm] = useState<PushForm>({
    title: '',
    body: '',
    targetType: 'ALL',
    targetIds: '',
    scheduledAt: '',
  });

  const pushMutation = useMutation({
    mutationFn: () => {
      const payload: any = {
        title: pushForm.title.trim(),
        body: pushForm.body.trim(),
        targetType: pushForm.targetType,
      };
      if (pushForm.targetType !== 'ALL' && pushForm.targetIds.trim()) {
        payload.targetIds = pushForm.targetIds
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }
      if (pushForm.scheduledAt) {
        payload.scheduledAt = new Date(pushForm.scheduledAt).toISOString();
      }
      return api.post<{ scheduled?: boolean; sent?: number | boolean }>(
        '/admin/notifications/push',
        payload,
      );
    },
    onSuccess: (res) => {
      // Say what actually happened: a time in the past sends immediately, and
      // a block, flat or user list can match nobody in this society.
      if (res?.scheduled) {
        toast.success('Push notification scheduled');
      } else if (res?.sent === 0) {
        toast.warning(
          'Nobody matched those recipients, so nothing was sent. Check the block, flat or user IDs.',
        );
        return;
      } else {
        toast.success(
          pushForm.scheduledAt
            ? 'That time has passed, so the notification was sent now'
            : 'Push notification sent',
        );
      }
      setShowPushForm(false);
      setPushForm({ title: '', body: '', targetType: 'ALL', targetIds: '', scheduledAt: '' });
    },
    onError: (err: any) => toast.error(err?.message ?? 'Failed to send push notification'),
  });

  function confirmPush() {
    const target =
      pushForm.targetType === 'ALL'
        ? 'all residents'
        : pushForm.targetType === 'BLOCK'
          ? `block(s): ${pushForm.targetIds}`
          : pushForm.targetType === 'FLAT'
            ? `flat(s): ${pushForm.targetIds}`
            : `users: ${pushForm.targetIds}`;
    const when = pushForm.scheduledAt
      ? `at ${new Date(pushForm.scheduledAt).toLocaleString('en-IN')}`
      : 'now';
    if (!window.confirm(`Send push notification to ${target} ${when}?`)) return;
    pushMutation.mutate();
  }
  const [form, setForm] = useState({
    title: '',
    body: '',
    category: 'GENERAL',
    isPinned: false,
    expiresAt: '',
  });

  const {
    data: notices,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['admin-notices'],
    queryFn: () => api.get<any[]>('/notices'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/notices', {
        title: form.title.trim(),
        body: form.body.trim(),
        category: form.category,
        isPinned: form.isPinned,
        expiresAt: form.expiresAt || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-notices'] });
      setShowForm(false);
      setForm({ title: '', body: '', category: 'GENERAL', isPinned: false, expiresAt: '' });
      toast.success('Notice published');
    },
    onError: (err: any) => toast.error(err?.message ?? 'Failed to create notice'),
  });

  const editMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: EditNoticeForm }) =>
      api.patch(`/notices/${id}`, {
        ...dto,
        title: dto.title.trim(),
        body: dto.body.trim(),
        expiresAt: dto.expiresAt || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-notices'] });
      setEditingNotice(null);
      toast.success('Notice updated');
    },
    onError: (err: any) => toast.error(err?.message ?? 'Failed to update notice'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/notices/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-notices'] });
      toast.success('Notice deleted');
    },
    onError: (err: any) => toast.error(err?.message ?? 'Failed to delete notice'),
  });

  const unpinMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/notices/${id}/unpin`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-notices'] }),
    onError: (err: any) => toast.error(err?.message ?? 'Failed to unpin notice'),
  });

  const pinMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/notices/${id}/pin`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-notices'] }),
    onError: (err: any) => toast.error(err?.message ?? 'Failed to toggle pin'),
  });

  const handleDelete = (id: string) => {
    if (window.confirm('Delete this notice? This cannot be undone.')) {
      deleteMutation.mutate(id);
    }
  };

  return (
    <div className="p-6 lg:p-8">
      {editingNotice && (
        <EditNoticeModal
          notice={editingNotice}
          onClose={() => setEditingNotice(null)}
          onSave={(id, dto) => editMutation.mutate({ id, dto })}
          isPending={editMutation.isPending}
        />
      )}

      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Notices</h1>
        <div className="flex gap-2">
          <button
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
            onClick={() => {
              setShowPushForm(!showPushForm);
              setShowForm(false);
            }}
          >
            {showPushForm ? (
              <>
                <X className="h-4 w-4" /> Cancel
              </>
            ) : (
              'Send Push'
            )}
          </button>
          <button
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-600"
            onClick={() => {
              setShowForm(!showForm);
              setShowPushForm(false);
            }}
          >
            {showForm ? (
              <>
                <X className="h-4 w-4" /> Cancel
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" /> New Notice
              </>
            )}
          </button>
        </div>
      </div>

      <NotificationHealthCard />

      {/* Push Notification Form */}
      {showPushForm && (
        <div className="mb-6 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <h2 className="mb-4 font-semibold text-gray-900">Send Push Notification</h2>
          <div className="space-y-3">
            <input
              className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary-400"
              placeholder="Title *"
              value={pushForm.title}
              onChange={(e) => setPushForm((f) => ({ ...f, title: e.target.value }))}
            />
            <textarea
              className="min-h-[80px] w-full resize-none rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-primary-400"
              placeholder="Message body *"
              value={pushForm.body}
              onChange={(e) => setPushForm((f) => ({ ...f, body: e.target.value }))}
            />
            <div className="flex gap-3">
              <select
                className="flex-1 rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
                value={pushForm.targetType}
                onChange={(e) =>
                  setPushForm((f) => ({
                    ...f,
                    targetType: e.target.value as PushForm['targetType'],
                  }))
                }
              >
                <option value="ALL">All Residents</option>
                <option value="BLOCK">Specific Block</option>
                <option value="FLAT">Specific Flat(s)</option>
                <option value="INDIVIDUAL">Individual User IDs</option>
              </select>
              {pushForm.targetType !== 'ALL' && (
                <input
                  className="flex-1 rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary-400"
                  placeholder={
                    pushForm.targetType === 'BLOCK'
                      ? 'Block names, comma-separated'
                      : pushForm.targetType === 'FLAT'
                        ? 'Flat numbers, comma-separated'
                        : 'User IDs, comma-separated'
                  }
                  value={pushForm.targetIds}
                  onChange={(e) => setPushForm((f) => ({ ...f, targetIds: e.target.value }))}
                />
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs text-gray-500">
                Schedule (leave blank to send now)
              </label>
              <input
                type="datetime-local"
                className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary-400"
                value={pushForm.scheduledAt}
                onChange={(e) => setPushForm((f) => ({ ...f, scheduledAt: e.target.value }))}
              />
            </div>
            <button
              className="rounded-xl bg-primary-500 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-600 disabled:opacity-40"
              onClick={confirmPush}
              disabled={!pushForm.title.trim() || !pushForm.body.trim() || pushMutation.isPending}
            >
              {pushMutation.isPending
                ? 'Sending…'
                : pushForm.scheduledAt
                  ? 'Schedule Push'
                  : 'Send Now'}
            </button>
          </div>
        </div>
      )}

      {/* Create form */}
      {showForm && (
        <div className="mb-6 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <h2 className="mb-4 font-semibold text-gray-900">Create Notice</h2>
          <div className="space-y-4">
            <input
              className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary-400"
              placeholder="Title *"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            />
            <textarea
              className="min-h-[100px] w-full resize-none rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-primary-400"
              placeholder="Content *"
              value={form.body}
              onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
            />
            <div className="flex gap-3">
              <select
                className="flex-1 rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              >
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <input
                type="date"
                className="flex-1 rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
                placeholder="Expires at (optional)"
                value={form.expiresAt}
                onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))}
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={form.isPinned}
                onChange={(e) => setForm((f) => ({ ...f, isPinned: e.target.checked }))}
                className="rounded"
              />
              Pin this notice (shows at top)
            </label>
            <button
              className="rounded-xl bg-primary-500 px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
              onClick={() => createMutation.mutate()}
              disabled={!form.title || !form.body || createMutation.isPending}
            >
              {createMutation.isPending ? 'Publishing…' : 'Publish Notice'}
            </button>
          </div>
        </div>
      )}

      {/* List */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="py-16 text-center text-gray-400">Loading…</div>
        ) : isError ? (
          <ErrorState
            onRetry={refetch}
            message="Notices couldn't be loaded. Your data is safe — please try again."
          />
        ) : !notices?.length ? (
          <div className="flex flex-col items-center rounded-2xl border border-gray-200 bg-white py-16 text-center">
            <Megaphone className="mb-3 h-10 w-10 text-gray-300" />
            <p className="font-medium text-gray-500">No notices yet</p>
            <p className="mt-1 text-sm text-gray-400">
              Publish your first notice to broadcast updates to residents.
            </p>
            <button
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-600"
              onClick={() => setShowForm(true)}
            >
              <Plus className="h-4 w-4" /> New Notice
            </button>
          </div>
        ) : (
          notices.map((notice) => (
            <div
              key={notice.id}
              className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm"
            >
              <div className="mb-2 flex items-start justify-between">
                <div className="flex items-center gap-2">
                  {notice.isPinned && <Pin className="h-4 w-4 text-amber-500" />}
                  <h3 className="font-semibold text-gray-900">{notice.title}</h3>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-600">
                    {notice.category}
                  </span>
                  {notice.targetAudience && notice.targetAudience !== 'ALL' && (
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs text-blue-600">
                      {notice.targetAudience}
                    </span>
                  )}
                  <span className="text-xs text-gray-400">
                    {new Date(notice.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </span>
                  <button
                    className={cn(
                      'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition-colors',
                      notice.isPinned
                        ? 'border-amber-200 bg-amber-50 text-amber-600 hover:border-amber-300 hover:text-amber-700'
                        : 'border-gray-200 text-gray-500 hover:border-gray-300 hover:text-gray-700',
                    )}
                    onClick={() => pinMutation.mutate(notice.id)}
                    disabled={pinMutation.isPending}
                    title={notice.isPinned ? 'Unpin' : 'Pin to top'}
                    aria-label={notice.isPinned ? 'Unpin notice' : 'Pin notice'}
                  >
                    <Pin className="h-3.5 w-3.5" />
                    {notice.isPinned ? 'Unpin' : 'Pin'}
                  </button>
                  <button
                    className="rounded-lg border border-gray-200 px-2.5 py-1 text-xs text-gray-600 transition-colors hover:border-gray-300 hover:text-gray-700"
                    onClick={() => setEditingNotice(notice)}
                  >
                    Edit
                  </button>
                  <button
                    className="rounded-lg border border-red-200 px-2.5 py-1 text-xs text-red-500 transition-colors hover:border-red-300 hover:text-red-600"
                    onClick={() => handleDelete(notice.id)}
                    disabled={deleteMutation.isPending}
                  >
                    Delete
                  </button>
                </div>
              </div>
              {/* Who posted it — older notices have no author recorded. */}
              <p className="mb-1 text-xs text-muted-foreground">
                Posted by {notice.createdBy?.name?.trim() || 'Society office'}
              </p>
              <p className="line-clamp-2 text-sm leading-5 text-gray-600">{notice.body}</p>
              {notice.expiresAt && (
                <p className="mt-2 text-xs text-amber-500">
                  Expires{' '}
                  {new Date(notice.expiresAt).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
