import { router } from 'expo-router';

import { serviceProviderName, serviceStatus } from '../../utils/service-request';
import { StatusCard } from '../requests/StatusCard';

export type ServiceRequestSummary = {
  id: string;
  category: string;
  description?: string | null;
  status: string;
  createdAt: string;
  preferredTime?: string | null;
  scheduledTime?: string | null;
  assignedTo?: { user?: { name?: string | null }; name?: string | null } | null;
};

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * One service request in a list (the Services tab, Service history),
 * announced in words ("Plumber, Assigned, with Ravi. Opens the tracker.").
 */
export function ServiceCard({ request }: { request: ServiceRequestSummary }) {
  const status = serviceStatus(request.status);
  const provider = serviceProviderName(request);
  const when = request.scheduledTime
    ? fmtDate(request.scheduledTime)
    : (request.preferredTime ?? fmtDate(request.createdAt));
  return (
    <StatusCard
      title={request.category}
      status={status}
      description={request.description}
      meta={[when, provider].filter(Boolean).join(' · ')}
      accessibilityLabel={`${request.category}, ${status.label}${
        provider ? `, with ${provider}` : ''
      }. Opens the tracker.`}
      onPress={() => router.push(`/services/${request.id}`)}
    />
  );
}
