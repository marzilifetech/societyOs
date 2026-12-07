'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { humanizeEnum } from '@/lib/display';

type ComplaintDetail = {
  id: string;
  title: string;
  description: string;
  category: string;
  status: string;
  isAnonymous?: boolean;
  photos?: string[];
  rating?: number | null;
  ratingComment?: string | null;
  adminNote?: string | null;
  assignedTo?: string | null;
  createdAt: string;
  resident?: { name: string; phone?: string; unit?: { flatNumber?: string } };
};

type StaffOption = { id: string; name: string };

const STATUS_META: Record<string, { label: string; color: string }> = {
  OPEN: { label: 'Open', color: 'bg-blue-100 text-blue-700' },
  UNDER_REVIEW: { label: 'Under Review', color: 'bg-amber-100 text-amber-700' },
  RESOLVED: { label: 'Resolved', color: 'bg-green-100 text-green-700' },
  CLOSED: { label: 'Closed', color: 'bg-gray-100 text-gray-600' },
  REJECTED: { label: 'Rejected', color: 'bg-red-100 text-red-700' },
};

const ALL_STATUSES = ['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED', 'CLOSED'];

export default function ComplaintDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [selectedStatus, setSelectedStatus] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');
  const [assignee, setAssignee] = useState('');

  const {
    data: complaint,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<ComplaintDetail>({
    queryKey: ['complaint', id],
    queryFn: () => api.get<ComplaintDetail>(`/complaints/${id}`),
  });

  useEffect(() => {
    if (complaint) {
      setSelectedStatus(complaint.status);
      setAssignee(complaint.assignedTo ?? '');
    }
  }, [complaint]);

  const { data: staff } = useQuery<StaffOption[]>({
    queryKey: ['staff-list'],
    queryFn: () => api.get<StaffOption[]>('/admin/staff'),
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      api.patch(`/admin/complaints/${id}/status`, {
        status: selectedStatus,
        adminNote: resolutionNote,
        assignedTo: assignee || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['complaint', id] });
      qc.invalidateQueries({ queryKey: ['admin-complaints'] });
      toast.success('Complaint updated');
    },
    onError: (err: Error & { code?: string }) => {
      toast.error(err.code ? `${err.message} (${err.code})` : err.message);
    },
  });

  if (isLoading) return <div className="p-6 text-gray-400 lg:p-8">Loading…</div>;
  const notFound = (error as Error | undefined)?.message?.toLowerCase().includes('not found');
  if (notFound) {
    return (
      <div className="p-5 lg:px-8 lg:py-6">
        <Link
          href="/complaints"
          className="mb-4 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Complaints
        </Link>
        <div className="rounded-2xl border border-gray-200 bg-white p-12 text-center">
          <p className="font-medium text-gray-700">Complaint not found</p>
          <p className="mt-1 text-sm text-gray-400">
            It may have been deleted or you don&apos;t have access.
          </p>
        </div>
      </div>
    );
  }
  if (isError)
    return (
      <div className="p-5 lg:px-8 lg:py-6">
        <ErrorState
          onRetry={refetch}
          message="Complaint details couldn't be loaded. Your data is safe — please try again."
        />
      </div>
    );
  if (!complaint) return <div className="p-6 text-gray-400 lg:p-8">Complaint not found</div>;

  const meta = STATUS_META[complaint.status] ?? STATUS_META.OPEN;

  return (
    <div className="p-5 lg:px-8 lg:py-6">
      <div className="mb-6">
        <Link
          href="/complaints"
          className="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Complaints
        </Link>
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{complaint.title}</h1>
            <div className="mt-2 flex items-center gap-2">
              <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-600">
                {humanizeEnum(complaint.category)}
              </span>
              <span className={cn('rounded-full px-2.5 py-1 text-xs font-medium', meta.color)}>
                {meta.label}
              </span>
              {complaint.isAnonymous && (
                <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-500">
                  Anonymous
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="col-span-2 space-y-4">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <h2 className="mb-3 font-semibold text-gray-900">Description</h2>
            <p className="text-sm leading-relaxed text-gray-600">{complaint.description}</p>
            {complaint.photos && complaint.photos.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-xs text-gray-500">Attached Photos</p>
                <div className="flex flex-wrap gap-2">
                  {complaint.photos.map((url: string, i: number) => (
                    <a
                      key={i}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="relative block h-20 w-20 overflow-hidden rounded-xl bg-gray-100"
                    >
                      <Image
                        src={url}
                        alt="Complaint photo"
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          {complaint.rating != null && (
            <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
              <h2 className="mb-2 font-semibold text-gray-900">Resident Rating</h2>
              <div className="flex items-center gap-2">
                <span className="text-2xl font-bold text-gray-900">{complaint.rating}/5</span>
                <span className="text-sm text-gray-500">{complaint.ratingComment}</span>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <h2 className="mb-3 font-semibold text-gray-900">Resident Info</h2>
            {!complaint.isAnonymous && complaint.resident ? (
              <div className="space-y-2 text-sm">
                <div>
                  <span className="text-gray-500">Name</span>{' '}
                  <span className="ml-2 font-medium text-gray-900">{complaint.resident.name}</span>
                </div>
                <div>
                  <span className="text-gray-500">Flat</span>{' '}
                  <span className="ml-2 font-medium text-gray-900">
                    {complaint.resident.unit?.flatNumber ?? '—'}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500">Phone</span>{' '}
                  <span className="ml-2 font-medium text-gray-900">
                    {complaint.resident.phone ?? '—'}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-sm text-gray-400">Anonymous complaint</p>
            )}
            <div className="mt-3 border-t border-gray-100 pt-3 text-xs text-gray-400">
              Submitted{' '}
              {new Date(complaint.createdAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <h2 className="mb-3 font-semibold text-gray-900">Update Status</h2>
            <div className="space-y-3">
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
              >
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_META[s]?.label ?? s}
                  </option>
                ))}
              </select>
              <select
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
              >
                <option value="">Assign to staff…</option>
                {staff?.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              {(selectedStatus === 'RESOLVED' || selectedStatus === 'CLOSED') && (
                <textarea
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  placeholder="Resolution notes…"
                  className="min-h-[80px] w-full resize-none rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
                />
              )}
              <button
                onClick={() => updateMutation.mutate()}
                disabled={updateMutation.isPending}
                className="w-full rounded-xl bg-primary-500 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
              >
                {updateMutation.isPending ? 'Updating…' : 'Update'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
