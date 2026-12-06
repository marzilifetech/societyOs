'use client';

import { Pin } from 'lucide-react';

import { Badge, Button, Card, Heading, StatusChip, Text } from '@marzi/ui-web';

import { categoryLabel, pinAction, shortDate, type AdminNotice } from '@/lib/notices';

type Props = {
  notice: AdminNotice;
  busy: boolean;
  onTogglePin: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

/** One notice in the admin list: what residents see, and what the admin can do to it. */
export function AdminNoticeCard({ notice, busy, onTogglePin, onEdit, onDelete }: Props) {
  const pin = pinAction(notice);
  const author = notice.createdBy?.name?.trim() || 'Society office';
  return (
    <Card padding="lg" testID={`notice-${notice.id}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {notice.isPinned ? <StatusChip tone="warning">Pinned</StatusChip> : null}
            <Badge tone="neutral">{categoryLabel(notice.category)}</Badge>
            {notice.targetAudience && notice.targetAudience !== 'ALL' ? (
              <Badge tone="info">{categoryLabel(notice.targetAudience)}</Badge>
            ) : null}
          </div>
          <Heading level={3}>{notice.title}</Heading>
          {/* Older notices have no author recorded. */}
          <Text variant="caption" tone="muted">
            {`Posted by ${author} · ${shortDate(notice.createdAt)}`}
          </Text>
          {notice.body ? (
            <Text variant="body" tone="muted" className="line-clamp-2">
              {notice.body}
            </Text>
          ) : null}
          {notice.expiresAt ? (
            <Text variant="caption" tone="muted">
              {`Taken down after ${shortDate(notice.expiresAt, true)}`}
            </Text>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            tone="outline"
            size="sm"
            icon={<Pin className="h-4 w-4" />}
            onPress={onTogglePin}
            disabled={busy}
            aria-label={`${pin.label}: ${notice.title}`}
          >
            {pin.label}
          </Button>
          <Button tone="outline" size="sm" onPress={onEdit} aria-label={`Edit: ${notice.title}`}>
            Edit
          </Button>
          <Button
            tone="destructive"
            size="sm"
            onPress={onDelete}
            disabled={busy}
            aria-label={`Delete: ${notice.title}`}
          >
            Delete
          </Button>
        </div>
      </div>
    </Card>
  );
}
