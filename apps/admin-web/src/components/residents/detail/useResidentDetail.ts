'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';

import { showToast } from '@marzi/ui-web';

import { api } from '@/lib/api';
import { residentEditPayload, type AdminResident, type ResidentEditForm } from '@/lib/residents';

/** What GET /admin/residents/:id returns, beyond the list row. */
export type ResidentDetail = AdminResident & {
  flat?: { block?: string | null; number?: string | null; floor?: number | null } | null;
  moveInDate?: string | null;
  moveOutDate?: string | null;
  dateOfBirth?: string | null;
  roleNote?: string | null;
  emergencyContact?: { name?: string; phone?: string } | null;
  /** Why the request was turned away, on a REJECTED resident. */
  adminNote?: string | null;
};

/** GET /admin/residents/:id/documents: signed URLs and the masked numbers. */
export type ResidentDocuments = {
  aadhaarUrl?: string | null;
  aadhaarLast4?: string | null;
  panUrl?: string | null;
  panNumber?: string | null;
  addressProof?: string | null;
  idProof?: string | null;
};

const failed = (fallback: string) => (err: unknown) =>
  showToast({ tone: 'danger', message: (err as Error)?.message || fallback });

/** One resident, their documents, and every action the detail page takes. */
export function useResidentDetail(id: string) {
  const qc = useQueryClient();
  const router = useRouter();

  const detail = useQuery({
    queryKey: ['resident-detail', id],
    queryFn: () => api.get<ResidentDetail>(`/admin/residents/${id}`),
    enabled: !!id,
    // Opened from the list: show that row at once while the full record loads.
    placeholderData: () =>
      qc.getQueryData<AdminResident[]>(['residents', 'default'])?.find((r) => r.id === id),
  });
  // Not uploaded yet is a 404 here, which is an empty card, not an error.
  const documents = useQuery({
    queryKey: ['resident-documents', id],
    queryFn: () => api.get<ResidentDocuments>(`/admin/residents/${id}/documents`).catch(() => null),
    enabled: !!id,
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['residents'] });
    void qc.invalidateQueries({ queryKey: ['residents-pending'] });
    void qc.invalidateQueries({ queryKey: ['resident-detail', id] });
    void qc.invalidateQueries({ queryKey: ['resident-documents', id] });
  };
  const done = (message: string) => () => {
    showToast({ tone: 'success', message });
    refresh();
  };

  const approve = useMutation({
    mutationFn: () => api.patch(`/admin/residents/${id}/approve`, {}),
    onSuccess: done('Approved. They can now use the app.'),
    onError: failed('Could not approve the resident. Please try again.'),
  });
  const reject = useMutation({
    mutationFn: (reason: string) => api.patch(`/admin/residents/${id}/reject`, { reason }),
    onSuccess: done('Turned away. They are told why.'),
    onError: failed('Could not reject the request. Please try again.'),
  });
  const update = useMutation({
    mutationFn: (form: ResidentEditForm) =>
      api.patch(`/admin/residents/${id}`, residentEditPayload(form)),
    onSuccess: done('Changes saved.'),
    onError: failed('Could not save the changes. Please try again.'),
  });
  // The backend takes a note here but does not store or send it, so none is asked for.
  const reviewDocuments = useMutation({
    mutationFn: (status: 'VERIFIED' | 'REJECTED') =>
      api.patch(`/admin/residents/${id}/documents/review`, { status }),
    onSuccess: (_d, status) =>
      done(status === 'VERIFIED' ? 'Documents verified.' : 'Documents marked as rejected.')(),
    onError: failed('Could not update the documents. Please try again.'),
  });
  const markLeft = useMutation({
    mutationFn: () => api.patch(`/admin/residents/${id}/dismiss`, {}),
    onSuccess: done('Marked as moved out.'),
    onError: failed('Could not mark them as moved out. Please try again.'),
  });
  const remove = useMutation({
    mutationFn: () => api.delete(`/admin/residents/${id}`),
    onSuccess: () => {
      showToast({ tone: 'success', message: 'Resident removed.' });
      void qc.invalidateQueries({ queryKey: ['residents'] });
      router.push('/residents');
    },
    onError: failed('Could not remove the resident. Please try again.'),
  });
  const exportData = useMutation({
    mutationFn: () =>
      api.post<{ url?: string; jobId?: string }>(`/admin/residents/${id}/data-export`, {}),
    onSuccess: (res) => {
      if (res?.url) {
        window.open(res.url, '_blank', 'noopener');
        showToast({ tone: 'success', message: 'Their data export is opening in a new tab.' });
      } else {
        showToast({
          tone: 'success',
          message: 'Their data export has started. You will get an email when it is ready.',
        });
      }
    },
    onError: failed('Could not export their data. Please try again.'),
  });

  return {
    detail,
    documents,
    approve,
    reject,
    update,
    reviewDocuments,
    markLeft,
    remove,
    exportData,
  };
}
