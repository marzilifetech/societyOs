'use client';

import { useQuery } from '@tanstack/react-query';
import { ScrollText } from 'lucide-react';
import { useState } from 'react';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';

/** As GET /admin/audit-logs returns it (the AuditLog row). */
interface AuditEntry {
  id: string;
  actorId: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  ipAddress?: string | null;
  createdAt: string;
}

interface AuditPage {
  items: AuditEntry[];
  nextCursor: string | null;
}

const PAGE_SIZE = 50;

/**
 * The backend pages with a cursor and filters by `adminId` / `entity` /
 * `action`. This page sent page/pageSize/actor/resource, which the API
 * ignored, and read fields the rows don't have — filters and paging did
 * nothing and the actor/resource/IP columns were blank.
 */
export default function AuditLogPage() {
  // Cursors of the pages visited so far; the last one is the current page.
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [actor, setActor] = useState('');
  const [action, setAction] = useState('');
  const [resource, setResource] = useState('');
  const cursor = cursors[cursors.length - 1];
  const page = cursors.length;
  const resetPaging = () => setCursors([null]);

  const { data, isLoading, isError, refetch } = useQuery<AuditPage>({
    queryKey: ['admin-audit-logs', cursor, actor, action, resource],
    queryFn: () => {
      const q = new URLSearchParams({ take: String(PAGE_SIZE) });
      if (cursor) q.set('cursor', cursor);
      if (actor.trim()) q.set('adminId', actor.trim());
      if (action.trim()) q.set('action', action.trim());
      if (resource.trim()) q.set('entity', resource.trim());
      return api.get<AuditPage>(`/admin/audit-logs?${q.toString()}`);
    },
  });

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Audit Log</h1>
        <p className="text-sm text-gray-500">
          Immutable record of administrative actions across the system.
        </p>
      </div>

      <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        <input
          aria-label="Filter by actor"
          placeholder="Actor (user id)"
          value={actor}
          onChange={(e) => {
            setActor(e.target.value);
            resetPaging();
          }}
          className="rounded-lg border border-gray-200 px-3 py-2 text-sm"
        />
        <input
          aria-label="Filter by action"
          placeholder="Action (e.g. login, delete_user)"
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            resetPaging();
          }}
          className="rounded-lg border border-gray-200 px-3 py-2 text-sm"
        />
        <input
          aria-label="Filter by resource"
          placeholder="Resource (e.g. resident, payment)"
          value={resource}
          onChange={(e) => {
            setResource(e.target.value);
            resetPaging();
          }}
          className="rounded-lg border border-gray-200 px-3 py-2 text-sm"
        />
      </div>

      {isLoading ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center text-gray-400 shadow-sm">
          Loading…
        </div>
      ) : isError ? (
        <ErrorState onRetry={refetch} message="Audit log couldn't be loaded. Please try again." />
      ) : !data?.items?.length ? (
        <div className="flex flex-col items-center rounded-2xl border border-gray-200 bg-white py-16 text-center shadow-sm">
          <ScrollText className="mb-3 h-10 w-10 text-gray-300" />
          <p className="text-sm font-medium text-gray-700">No audit events</p>
          <p className="mt-1 text-xs text-gray-400">
            {actor || action || resource
              ? 'Try clearing filters to see more results'
              : 'Administrative actions will be recorded here'}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-3 text-left">When</th>
                  <th className="px-4 py-3 text-left">Actor</th>
                  <th className="px-4 py-3 text-left">Action</th>
                  <th className="px-4 py-3 text-left">Resource</th>
                  <th className="px-4 py-3 text-left">IP</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((e) => (
                  <tr key={e.id} className="border-t border-gray-100 hover:bg-gray-50">
                    <td className="whitespace-nowrap px-4 py-3 text-gray-700">
                      {new Date(e.createdAt).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-900">
                      {e.actorId ?? 'system'}
                      {e.actorRole ? (
                        <span className="text-xs text-gray-400"> · {e.actorRole}</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <code className="rounded bg-gray-100 px-2 py-0.5 text-xs">{e.action}</code>
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {e.entityType}
                      {e.entityId ? <span className="text-gray-400"> / {e.entityId}</span> : null}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-500">
                      {e.ipAddress ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="mt-4 flex items-center gap-3">
        <button
          disabled={page === 1}
          onClick={() => setCursors((c) => (c.length > 1 ? c.slice(0, -1) : c))}
          className="rounded-lg border border-gray-200 px-4 py-2 text-sm disabled:opacity-40"
        >
          Previous
        </button>
        <span className="text-sm text-gray-500">Page {page}</span>
        <button
          disabled={!data?.nextCursor}
          onClick={() => data?.nextCursor && setCursors((c) => [...c, data.nextCursor])}
          className="rounded-lg border border-gray-200 px-4 py-2 text-sm disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
}
