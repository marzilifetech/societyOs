export const STATUS_STEPS = ['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED'];

export const STATUS_META: Record<string, { label: string; color: string; bg: string }> = {
  PENDING: { label: 'Pending', color: 'text-tone-info-ink', bg: 'bg-tone-info' },
  ASSIGNED: { label: 'Assigned', color: 'text-purple-700', bg: 'bg-purple-100' },
  IN_PROGRESS: { label: 'In Progress', color: 'text-tone-progress-ink', bg: 'bg-tone-progress' },
  COMPLETED: { label: 'Completed', color: 'text-tone-success-ink', bg: 'bg-tone-success' },
  REJECTED: { label: 'Rejected', color: 'text-tone-danger-ink', bg: 'bg-tone-danger' },
  CLOSED: { label: 'Closed', color: 'text-muted-foreground', bg: 'bg-muted' },
};

export function canRate(status: string, hasRating: boolean) {
  return status === 'COMPLETED' && !hasRating;
}

export function canConfirmOrDispute(status: string, hasConfirmed: boolean) {
  return status === 'COMPLETED' && !hasConfirmed;
}
