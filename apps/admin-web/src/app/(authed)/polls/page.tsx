'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { BarChart3, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { toast } from 'sonner';

import { useConfirm } from '@marzi/ui-web';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';

interface PollOption {
  text: string;
  count: number;
  percentage: number;
}

interface Poll {
  id: string;
  question: string;
  deadline: string;
  /** Server-derived from the deadline. Optional so a cached older response still parses. */
  totalVotes?: number;
  voteCount?: number;
  status?: 'ACTIVE' | 'CLOSED';
  isClosed?: boolean;
}

// GET /notices/admin/polls/:id/results — the tallies only (shared with the
// resident app). The question, id and state come from the selected poll in
// the list: reading them from the results left the heading blank and sent
// "Close Poll" to /polls/undefined/close ("Poll not found").
interface PollResults {
  options: PollOption[];
}

const defaultForm = {
  question: '',
  options: ['', ''],
  deadline: '',
  isAnonymous: false,
};

/**
 * A poll is closed when its deadline has passed — `Poll` has no status column,
 * and `closePoll` works by setting the deadline to now. The server now derives
 * `status`/`isClosed`; these helpers fall back to the deadline so a cached
 * response from an older API still renders correctly.
 */
function pollIsClosed(poll: Poll): boolean {
  if (typeof poll.isClosed === 'boolean') return poll.isClosed;
  if (poll.status) return poll.status !== 'ACTIVE';
  return new Date(poll.deadline).getTime() <= Date.now();
}

function pollVoteCount(poll: Poll): number {
  return poll.totalVotes ?? poll.voteCount ?? 0;
}

export default function PollsPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [selectedPollId, setSelectedPollId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [form, setForm] = useState(defaultForm);

  const {
    data: polls,
    isLoading: pollsLoading,
    isError: pollsError,
    refetch: refetchPolls,
  } = useQuery({
    queryKey: ['admin-polls'],
    queryFn: () => api.get<Poll[]>('/notices/admin/polls'),
  });

  const { data: results, isLoading: resultsLoading } = useQuery({
    queryKey: ['poll-results', selectedPollId],
    queryFn: () => api.get<PollResults>(`/notices/admin/polls/${selectedPollId}/results`),
    enabled: !!selectedPollId,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/notices/admin/polls', {
        ...form,
        question: form.question.trim(),
        options: form.options.map((o) => o.trim()).filter(Boolean),
        deadline: form.deadline ? new Date(form.deadline).toISOString() : undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-polls'] });
      setShowCreateForm(false);
      setForm(defaultForm);
      toast.success('Poll created');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Failed to create poll'),
  });

  const closeMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/notices/admin/polls/${id}/close`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-polls'] });
      qc.invalidateQueries({ queryKey: ['poll-results', selectedPollId] });
      toast.success('Poll closed');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Failed to close poll'),
  });

  async function confirmClose(id: string) {
    if (
      await confirm({
        title: 'Close this poll?',
        body: 'Residents will no longer be able to vote.',
        confirmLabel: 'Close poll',
        destructive: true,
      })
    ) {
      closeMutation.mutate(id);
    }
  }

  function addOption() {
    setForm((f) => ({ ...f, options: [...f.options, ''] }));
  }

  function removeOption(idx: number) {
    setForm((f) => ({ ...f, options: f.options.filter((_, i) => i !== idx) }));
  }

  function updateOption(idx: number, val: string) {
    setForm((f) => {
      const opts = [...f.options];
      opts[idx] = val;
      return { ...f, options: opts };
    });
  }

  const selectedPoll = polls?.find((p) => p.id === selectedPollId);
  // `status` is derived server-side from the deadline. It used to be absent
  // entirely, so this was always false and the "Close Poll" button never
  // rendered — an expired poll sat in the list looking live with no way to
  // close it. The date check is kept as a fallback for a cached response.
  const isPollActive = selectedPoll
    ? (selectedPoll.status ?? 'ACTIVE') === 'ACTIVE' && new Date(selectedPoll.deadline) > new Date()
    : false;

  // Sort so live polls lead and closed ones fall to the bottom.
  const sortedPolls = [...(polls ?? [])].sort((a, b) => {
    const aClosed = pollIsClosed(a);
    const bClosed = pollIsClosed(b);
    if (aClosed !== bClosed) return aClosed ? 1 : -1;
    return new Date(b.deadline).getTime() - new Date(a.deadline).getTime();
  });

  const chartData = results?.options.map((o) => ({ name: o.text, votes: o.count })) ?? [];

  return (
    <div className="p-6 lg:p-8">
      {confirmDialog}
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Polls</h1>
        <button
          onClick={() => setShowCreateForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-600"
        >
          {showCreateForm ? (
            <>
              <X className="h-4 w-4" /> Cancel
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" /> Create Poll
            </>
          )}
        </button>
      </div>

      {/* Create form */}
      {showCreateForm && (
        <div className="mb-6 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <h2 className="mb-4 font-semibold text-gray-900">New Poll</h2>
          <div className="space-y-4">
            <textarea
              className="min-h-[80px] w-full resize-none rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-primary-400"
              placeholder="Poll question *"
              value={form.question}
              onChange={(e) => setForm((f) => ({ ...f, question: e.target.value }))}
            />
            <div className="space-y-2">
              <p className="text-sm font-medium text-gray-700">Options (min 2)</p>
              {form.options.map((opt, idx) => (
                <div key={idx} className="flex gap-2">
                  <input
                    className="flex-1 rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary-400"
                    placeholder={`Option ${idx + 1}`}
                    value={opt}
                    onChange={(e) => updateOption(idx, e.target.value)}
                  />
                  {form.options.length > 2 && (
                    <button
                      onClick={() => removeOption(idx)}
                      className="px-2 text-gray-400 hover:text-red-500"
                      aria-label="Remove option"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
              <button
                onClick={addOption}
                className="inline-flex items-center gap-1 text-sm text-primary-600 hover:underline"
              >
                <Plus className="h-4 w-4" /> Add Option
              </button>
            </div>
            <div className="flex gap-3">
              <input
                type="datetime-local"
                className="flex-1 rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary-400"
                value={form.deadline}
                onChange={(e) => setForm((f) => ({ ...f, deadline: e.target.value }))}
              />
              <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={form.isAnonymous}
                  onChange={(e) => setForm((f) => ({ ...f, isAnonymous: e.target.checked }))}
                  className="rounded"
                />
                Anonymous
              </label>
            </div>
            <button
              onClick={() => createMutation.mutate()}
              disabled={
                !form.question ||
                form.options.filter((o) => o.trim()).length < 2 ||
                !form.deadline ||
                createMutation.isPending
              }
              className="rounded-xl bg-primary-500 px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
            >
              {createMutation.isPending ? 'Creating…' : 'Create Poll'}
            </button>
          </div>
        </div>
      )}

      <div className="flex gap-6">
        {/* Polls list */}
        <div className="w-1/3">
          {pollsLoading ? (
            <div className="py-16 text-center text-gray-400">Loading…</div>
          ) : pollsError ? (
            <ErrorState
              onRetry={refetchPolls}
              message="Polls couldn't be loaded. Your data is safe — please try again."
            />
          ) : !polls?.length ? (
            <div className="flex flex-col items-center rounded-2xl border border-gray-200 bg-white py-16 text-center">
              <BarChart3 className="mb-3 h-10 w-10 text-gray-300" />
              <p className="font-medium text-gray-500">No polls yet</p>
              <p className="mt-1 text-sm text-gray-400">
                Create your first poll to gather resident input.
              </p>
              <button
                onClick={() => setShowCreateForm(true)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-600"
              >
                <Plus className="h-4 w-4" /> Create Poll
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {sortedPolls.map((poll) => (
                <button
                  key={poll.id}
                  onClick={() => setSelectedPollId(poll.id)}
                  className={cn(
                    'w-full rounded-2xl border bg-white p-4 text-left shadow-sm transition-colors',
                    selectedPollId === poll.id
                      ? 'border-primary-300 bg-primary-50'
                      : 'border-gray-100 hover:border-gray-200',
                  )}
                >
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <p className="line-clamp-2 text-sm font-medium text-gray-900">
                      {poll.question}
                    </p>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2 py-0.5 text-xs font-medium',
                        pollIsClosed(poll)
                          ? 'bg-gray-100 text-gray-500'
                          : 'bg-green-100 text-green-700',
                      )}
                    >
                      {pollIsClosed(poll) ? 'CLOSED' : 'ACTIVE'}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400">
                    {pollVoteCount(poll)} vote{pollVoteCount(poll) !== 1 ? 's' : ''} ·{' '}
                    {pollIsClosed(poll) ? 'Closed' : 'Closes'}{' '}
                    {new Date(poll.deadline).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Results panel */}
        <div className="w-2/3">
          {!selectedPollId ? (
            <div className="flex items-center justify-center rounded-2xl border border-gray-100 bg-white py-20 text-sm text-gray-400 shadow-sm">
              Select a poll to view results
            </div>
          ) : resultsLoading ? (
            <div className="flex items-center justify-center rounded-2xl border border-gray-100 bg-white py-20 text-gray-400 shadow-sm">
              Loading…
            </div>
          ) : results ? (
            <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="mb-5 flex items-start justify-between">
                <h2 className="flex-1 pr-4 font-semibold text-gray-900">
                  {selectedPoll?.question}
                </h2>
                {isPollActive && selectedPoll && (
                  <button
                    onClick={() => confirmClose(selectedPoll.id)}
                    disabled={closeMutation.isPending}
                    className="shrink-0 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-600 hover:bg-red-100 disabled:opacity-40"
                  >
                    Close Poll
                  </button>
                )}
              </div>

              {/* Bar chart */}
              {chartData.length > 0 && (
                <div className="mb-5 h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="votes" radius={[4, 4, 0, 0]}>
                        {chartData.map((_, idx) => (
                          <Cell key={idx} fill="hsl(var(--primary))" />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              {/* Results table */}
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-500">
                    <th className="py-2 text-left font-medium">Option</th>
                    <th className="py-2 text-right font-medium">Votes</th>
                    <th className="py-2 text-right font-medium">%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {results.options.map((opt) => (
                    <tr key={opt.text}>
                      <td className="py-2.5 text-gray-800">{opt.text}</td>
                      <td className="py-2.5 text-right font-medium text-gray-900">{opt.count}</td>
                      <td className="py-2.5 text-right text-gray-500">{opt.percentage}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
