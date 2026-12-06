import { router } from 'expo-router';

import { complaintCategoryLabel, complaintStatus } from '../../utils/complaint';
import { StatusCard } from '../requests/StatusCard';

export type ComplaintSummary = {
  id: string;
  category?: string | null;
  title?: string | null;
  description?: string | null;
  status: string;
  createdAt: string;
};

export function complaintTitle(c: Pick<ComplaintSummary, 'category' | 'title'>): string {
  return complaintCategoryLabel(c.category) ?? c.title ?? 'Complaint';
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (!iso || isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * One complaint in a list (the Complaints hub, Complaint history), announced
 * in words ("Noise, Being reviewed. Opens the tracker.").
 */
export function ComplaintCard({ complaint }: { complaint: ComplaintSummary }) {
  const title = complaintTitle(complaint);
  const status = complaintStatus(complaint.status);
  return (
    <StatusCard
      title={title}
      status={status}
      description={complaint.description}
      meta={fmtDate(complaint.createdAt)}
      accessibilityLabel={`${title}, ${status.label}. Opens the tracker.`}
      onPress={() => router.push(`/complaints/${complaint.id}`)}
    />
  );
}
