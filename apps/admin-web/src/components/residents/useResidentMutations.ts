'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { showToast } from '@marzi/ui-web';

import { api } from '@/lib/api';
import {
  bulkMessageSummary,
  type AdminResident,
  type BulkMessageResult,
  type ImportPreview,
  type ImportResult,
} from '@/lib/residents';

import type { AddResidentForm } from './ResidentDialogs';

const failed = (fallback: string) => (err: unknown) =>
  showToast({ tone: 'danger', message: (err as Error)?.message || fallback });

/** Every write the residents list makes, each with its own toast. */
export function useResidentMutations() {
  const qc = useQueryClient();
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['residents'] });
    void qc.invalidateQueries({ queryKey: ['residents-pending'] });
  };

  const add = useMutation({
    mutationFn: (form: AddResidentForm) => api.post('/admin/residents', form),
    onSuccess: (_d, form) => {
      showToast({
        tone: 'success',
        message: `${form.name.trim()} is added. Approve them under To approve.`,
      });
      refresh();
    },
    onError: failed('Could not add the resident. Please try again.'),
  });

  // 'ALL_ACTIVE' is resolved on the server: an id list built here would only
  // cover the residents this page has loaded.
  const message = useMutation({
    mutationFn: (v: { residentIds: string[] | null; message: string }) =>
      api.post<BulkMessageResult>('/admin/residents/bulk-message', {
        target: v.residentIds ? 'SELECTED' : 'ALL_ACTIVE',
        ...(v.residentIds ? { residentIds: v.residentIds } : {}),
        message: v.message,
        channel: 'PUSH',
      }),
    onSuccess: (data) => showToast({ tone: 'success', message: bulkMessageSummary(data) }),
    onError: failed('Could not send the message. Please try again.'),
  });

  const preview = (csv: string) =>
    api.post<ImportPreview>('/admin/residents/import/preview', { csv });
  const importCsv = async (csv: string) => {
    const result = await api.post<ImportResult>('/admin/residents/import', { csv });
    refresh();
    return result;
  };

  const approve = useMutation({
    mutationFn: (r: AdminResident) => api.patch(`/admin/residents/${r.id}/approve`, {}),
    onSuccess: (_d, r) => {
      showToast({ tone: 'success', message: `${r.name ?? 'The resident'} can now use the app.` });
      refresh();
    },
    onError: failed('Could not approve the resident. Please try again.'),
  });

  const reject = useMutation({
    mutationFn: (v: { resident: AdminResident; reason: string }) =>
      api.patch(`/admin/residents/${v.resident.id}/reject`, { reason: v.reason }),
    onSuccess: (_d, v) => {
      showToast({
        tone: 'success',
        message: `${v.resident.name ?? 'The request'} is turned away and told why.`,
      });
      refresh();
    },
    onError: failed('Could not reject the request. Please try again.'),
  });

  /** Upserts by phone, exactly as Settings › Admins does. */
  const grantAdmin = useMutation({
    mutationFn: (v: { resident: AdminResident; roleKey: string }) =>
      api.post('/admin/admins', {
        phone: v.resident.phone,
        name: v.resident.name,
        roleKey: v.roleKey,
        blocks: [],
      }),
    onSuccess: (_d, v) => {
      showToast({
        tone: 'success',
        message: `${v.resident.name ?? 'The resident'} is now a society admin, and keeps the resident app.`,
      });
      refresh();
      void qc.invalidateQueries({ queryKey: ['admins'] });
    },
    onError: failed('Could not give admin access. Please try again.'),
  });

  const removeAdmin = useMutation({
    mutationFn: async (r: AdminResident) => {
      const admins = await api.get<Array<{ id: string; user?: { id: string } }>>('/admin/admins');
      const grant = admins.find((a) => a.user?.id === r.userId);
      if (!grant) throw new Error('They no longer have admin access.');
      return api.delete(`/admin/admins/${grant.id}`);
    },
    onSuccess: (_d, r) => {
      showToast({
        tone: 'success',
        message: `Admin access removed from ${r.name ?? 'the resident'}. Their resident account is unchanged.`,
      });
      refresh();
      void qc.invalidateQueries({ queryKey: ['admins'] });
    },
    onError: failed('Could not remove admin access. Please try again.'),
  });

  return { add, message, preview, importCsv, approve, reject, grantAdmin, removeAdmin };
}
