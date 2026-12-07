'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Vote, Plus } from 'lucide-react';
import { useState, useId } from 'react';
import { toast } from 'sonner';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { fromDateTimeLocalValue, formatDateTime } from '@/lib/datetime';
import { humanizeEnum, plural } from '@/lib/display';

type Resolution = {
  id: string;
  title: string;
  description: string;
  /**
   * `AgmResolution` has no votingDeadline column — the service stashes it in
   * the `votes` JSON under a reserved key and now surfaces it here. It used to
   * render as `undefined`.
   */
  votingDeadline: string | null;
  voteSummary?: { FOR: number; AGAINST: number; ABSTAIN: number; total: number };
};

type Meeting = {
  id: string;
  title: string;
  date: string;
  status: string;
  agenda?: string[];
  resolutions: Resolution[];
};

type VoteResult = {
  resolutionId: string;
  title: string;
  forCount: number;
  againstCount: number;
  abstainCount: number;
};

export default function AGMPage() {
  // Ties each label to its field, so a screen reader names it.
  const fieldId = useId();
  const qc = useQueryClient();
  const [showMeetingForm, setShowMeetingForm] = useState(false);
  const [meetingForm, setMeetingForm] = useState({ title: '', date: '', agenda: '' });
  const [resolutionForms, setResolutionForms] = useState<
    Record<string, { title: string; description: string; votingDeadline: string }>
  >({});
  const [showResolutionForm, setShowResolutionForm] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, VoteResult[]>>({});

  const {
    data: meetings,
    isLoading,
    isError,
    refetch,
  } = useQuery<Meeting[]>({
    queryKey: ['agm-meetings-admin'],
    queryFn: () => api.get<Meeting[]>('/agm/meetings'),
  });

  const createMeetingMutation = useMutation({
    // POST /agm/meetings did not exist at all — every "Schedule" click 404'd,
    // which is the "Cannot create a meeting" report.
    mutationFn: (body: object) => api.post('/agm/meetings', body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agm-meetings-admin'] });
      toast.success('Meeting scheduled');
      setShowMeetingForm(false);
      setMeetingForm({ title: '', date: '', agenda: '' });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const createResolutionMutation = useMutation({
    mutationFn: ({ meetingId, body }: { meetingId: string; body: object }) =>
      api.post('/agm/resolutions', { meetingId, ...body }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['agm-meetings-admin'] });
      toast.success('Resolution added');
      setShowResolutionForm(null);
      setResolutionForms((prev) => {
        const n = { ...prev };
        delete n[vars.meetingId];
        return n;
      });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const loadResults = async (resolutionId: string, meetingId: string) => {
    try {
      const data = await api.get<VoteResult[]>(`/agm/meetings/${meetingId}/results`);
      const arr = Array.isArray(data) ? data : [data];
      const filtered = arr.filter((r) => r.resolutionId === resolutionId);
      setResults((prev) => ({
        ...prev,
        [meetingId]: [
          ...(prev[meetingId] ?? []).filter((r) => r.resolutionId !== resolutionId),
          ...filtered,
        ],
      }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load results');
    }
  };

  return (
    <div className="p-5 lg:px-8 lg:py-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">AGM Management</h1>
          <p className="mt-1 text-sm text-gray-500">{plural(meetings?.length ?? 0, 'meeting')}</p>
        </div>
        <button
          onClick={() => setShowMeetingForm(!showMeetingForm)}
          className="inline-flex items-center gap-2 rounded-xl bg-primary-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-600"
        >
          {showMeetingForm ? (
            'Cancel'
          ) : (
            <>
              <Plus className="h-5 w-5" /> New Meeting
            </>
          )}
        </button>
      </div>

      {showMeetingForm && (
        <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 font-semibold text-gray-900">New Meeting</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={`${fieldId}-title`}
                className="mb-1 block text-xs font-medium text-gray-500"
              >
                Title
              </label>
              <input
                id={`${fieldId}-title`}
                value={meetingForm.title}
                onChange={(e) => setMeetingForm({ ...meetingForm, title: e.target.value })}
                placeholder="e.g. Annual General Meeting 2026"
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
              />
            </div>
            <div>
              <label
                htmlFor={`${fieldId}-date-amp-time`}
                className="mb-1 block text-xs font-medium text-gray-500"
              >
                Date &amp; time
              </label>
              {/* A meeting has a time, not just a date. A bare date sent
                  midnight, which read as the wrong day in some zones. */}
              <input
                id={`${fieldId}-date-amp-time`}
                type="datetime-local"
                value={meetingForm.date}
                onChange={(e) => setMeetingForm({ ...meetingForm, date: e.target.value })}
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
              />
            </div>
          </div>
          <div className="mt-4">
            <label className="mb-1 block text-xs font-medium text-gray-500">
              Agenda{' '}
              <span className="font-normal text-gray-400">(one item per line, optional)</span>
            </label>
            <textarea
              rows={3}
              value={meetingForm.agenda}
              onChange={(e) => setMeetingForm({ ...meetingForm, agenda: e.target.value })}
              placeholder={'Adoption of accounts\nElection of office bearers'}
              className="w-full resize-none rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
            />
          </div>
          <div className="mt-4 flex justify-end">
            <button
              onClick={() =>
                createMeetingMutation.mutate({
                  title: meetingForm.title.trim(),
                  date: fromDateTimeLocalValue(meetingForm.date) ?? meetingForm.date,
                  agenda: meetingForm.agenda
                    .split('\n')
                    .map((line) => line.trim())
                    .filter(Boolean),
                })
              }
              disabled={
                createMeetingMutation.isPending || !meetingForm.title.trim() || !meetingForm.date
              }
              className="rounded-lg bg-primary-500 px-4 py-2 text-sm font-medium text-white hover:bg-primary-600 disabled:opacity-50"
            >
              {createMeetingMutation.isPending ? 'Creating…' : 'Create Meeting'}
            </button>
          </div>
        </div>
      )}

      {isLoading && <div className="py-16 text-center text-gray-400">Loading…</div>}
      {isError && (
        <ErrorState
          onRetry={refetch}
          message="Meeting information couldn't be loaded. Your data is safe — please try again."
        />
      )}

      {!isLoading && !isError && meetings && meetings.length === 0 && (
        <div className="flex flex-col items-center rounded-2xl border border-gray-200 bg-white py-16 text-center shadow-sm">
          <Vote className="mb-3 h-10 w-10 text-gray-300" />
          <p className="text-sm font-medium text-gray-700">No AGM meetings yet</p>
          <p className="mb-4 mt-1 text-xs text-gray-400">
            Schedule a meeting and add resolutions for residents to vote on
          </p>
          <button
            onClick={() => setShowMeetingForm(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-primary-500 px-4 py-2 text-sm font-medium text-white hover:bg-primary-600"
          >
            <Plus className="h-4 w-4" />
            New Meeting
          </button>
        </div>
      )}

      <div className="space-y-4">
        {meetings?.map((meeting) => {
          const rf = resolutionForms[meeting.id] ?? {
            title: '',
            description: '',
            votingDeadline: '',
          };
          const meetingResults = results[meeting.id] ?? [];
          return (
            <div
              key={meeting.id}
              className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
            >
              <div className="mb-4 flex items-start justify-between">
                <div>
                  <h3 className="font-semibold text-gray-900">{meeting.title}</h3>
                  <p className="mt-1 text-sm text-gray-500">
                    {new Date(meeting.date).toLocaleDateString('en-IN', {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                    meeting.status === 'ONGOING'
                      ? 'bg-green-100 text-green-700'
                      : meeting.status === 'UPCOMING'
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {humanizeEnum(meeting.status)}
                </span>
              </div>

              {/* Resolutions */}
              {meeting.resolutions?.length > 0 && (
                <div className="mb-4">
                  <p className="mb-2 text-xs font-semibold text-gray-500">RESOLUTIONS</p>
                  <div className="space-y-2">
                    {meeting.resolutions.map((r) => {
                      const result = meetingResults.find((res) => res.resolutionId === r.id);
                      return (
                        <div key={r.id} className="rounded-xl bg-gray-50 p-3">
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <p className="text-sm font-medium text-gray-900">{r.title}</p>
                              <p className="mt-0.5 line-clamp-1 text-xs text-gray-500">
                                {r.description}
                              </p>
                              {r.votingDeadline && (
                                <p className="mt-0.5 text-[11px] text-gray-400">
                                  Voting closes {formatDateTime(r.votingDeadline)}
                                </p>
                              )}
                              {(result || r.voteSummary) && (
                                <div className="mt-2 flex gap-3">
                                  <span className="text-xs font-medium text-green-700">
                                    For: {result?.forCount ?? r.voteSummary?.FOR ?? 0}
                                  </span>
                                  <span className="text-xs font-medium text-red-700">
                                    Against: {result?.againstCount ?? r.voteSummary?.AGAINST ?? 0}
                                  </span>
                                  <span className="text-xs font-medium text-amber-700">
                                    Abstain: {result?.abstainCount ?? r.voteSummary?.ABSTAIN ?? 0}
                                  </span>
                                </div>
                              )}
                            </div>
                            <button
                              onClick={() => loadResults(r.id, meeting.id)}
                              className="ml-3 shrink-0 text-xs font-medium text-primary-600 hover:text-primary-800"
                            >
                              View Results
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Add Resolution */}
              {showResolutionForm === meeting.id ? (
                <div className="rounded-xl border border-gray-200 p-4">
                  <p className="mb-3 text-xs font-semibold text-gray-500">ADD RESOLUTION</p>
                  <div className="space-y-3">
                    <input
                      value={rf.title}
                      onChange={(e) =>
                        setResolutionForms({
                          ...resolutionForms,
                          [meeting.id]: { ...rf, title: e.target.value },
                        })
                      }
                      placeholder="Resolution title"
                      className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
                    />
                    <textarea
                      value={rf.description}
                      onChange={(e) =>
                        setResolutionForms({
                          ...resolutionForms,
                          [meeting.id]: { ...rf, description: e.target.value },
                        })
                      }
                      placeholder="Description"
                      rows={2}
                      className="w-full resize-none rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
                    />
                    <input
                      type="datetime-local"
                      value={rf.votingDeadline}
                      onChange={(e) =>
                        setResolutionForms({
                          ...resolutionForms,
                          [meeting.id]: { ...rf, votingDeadline: e.target.value },
                        })
                      }
                      className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={() => setShowResolutionForm(null)}
                        className="text-xs text-gray-500 hover:text-gray-700"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() =>
                          createResolutionMutation.mutate({
                            meetingId: meeting.id,
                            body: {
                              title: rf.title.trim(),
                              description: rf.description.trim(),
                              // The picker speaks local wall-clock time; the API
                              // wants an ISO instant.
                              votingDeadline:
                                fromDateTimeLocalValue(rf.votingDeadline) ?? rf.votingDeadline,
                            },
                          })
                        }
                        disabled={
                          createResolutionMutation.isPending ||
                          !rf.title.trim() ||
                          !rf.votingDeadline
                        }
                        className="rounded-lg bg-primary-500 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                      >
                        {createResolutionMutation.isPending ? 'Adding…' : 'Add Resolution'}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setShowResolutionForm(meeting.id)}
                  className="text-xs font-medium text-primary-600 hover:text-primary-800"
                >
                  + Add Resolution
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
