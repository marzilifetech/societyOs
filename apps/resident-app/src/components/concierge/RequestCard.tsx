import { router } from 'expo-router';

import { conciergeStatus, conciergeStatusTone, conciergeTypeLabel } from '../../utils/concierge';
import { StatusCard } from '../requests/StatusCard';

export type ConciergeRequestSummary = {
  id: string;
  category?: string;
  type?: string;
  description: string;
  status: string;
  createdAt: string;
  staffName?: string;
};

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (!iso || isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * One help request in a list (the Concierge hub, Request history), announced
 * in words ("Heavy Lifting, In Progress, with Ramesh. Opens the tracker.").
 */
export function RequestCard({ request }: { request: ConciergeRequestSummary }) {
  const label = request.category ?? conciergeTypeLabel(request.type);
  const status = conciergeStatus(request.status);
  return (
    <StatusCard
      title={label}
      status={{ label: status.label, tone: conciergeStatusTone(request.status) }}
      description={request.description}
      meta={[fmtDate(request.createdAt), request.staffName].filter(Boolean).join(' · ')}
      accessibilityLabel={`${label}, ${status.label}${
        request.staffName ? `, with ${request.staffName}` : ''
      }. Opens the tracker.`}
      onPress={() => router.push(`/help-requests/${request.id}`)}
    />
  );
}
