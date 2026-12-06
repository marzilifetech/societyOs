'use client';

import { AlertTriangle } from 'lucide-react';

import { formatWhen, timeAgo } from '@marzi/ui-core';
import { Button, Card, Heading, StatusChip, Text, TextLink } from '@marzi/ui-web';

import {
  mapsUrl,
  responseTimeLabel,
  sosLocation,
  sosRaisedBy,
  sosStatusView,
  type SosAlert,
} from '@/lib/sos';

type AlertCardProps = {
  alert: SosAlert;
  acknowledging: boolean;
  resolving: boolean;
  onAcknowledge: () => void;
  onResolve: () => void;
};

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <Text as="dt" variant="overline" tone="muted">
        {label}
      </Text>
      <dd className="m-0 min-w-0">{children}</dd>
    </div>
  );
}

/**
 * One open SOS: who, where, how to reach them, and the two things an admin
 * does about it. An unanswered alert is the danger tone; once someone has
 * acknowledged it, warning, until it is resolved and leaves the list.
 */
export function AlertCard({
  alert,
  acknowledging,
  resolving,
  onAcknowledge,
  onResolve,
}: AlertCardProps) {
  const status = sosStatusView(alert.status);
  const who = sosRaisedBy(alert);
  const location = sosLocation(alert);
  const map = mapsUrl(alert);
  const responded = responseTimeLabel(alert.responseTimeSecs);
  const raisedAt = new Date(alert.createdAt);
  const busy = acknowledging || resolving;

  return (
    <Card variant="tinted" tint={status.tone} padding="lg" testID={`sos-alert-${alert.id}`}>
      <article aria-label={`SOS from ${who.name}`} className="flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <AlertTriangle
              aria-hidden="true"
              className="mt-1 size-6 shrink-0 text-tone-danger-ink"
            />
            <div className="flex min-w-0 flex-col gap-1">
              <Heading level={3}>{who.name} needs help</Heading>
              <Text variant="caption" tone="muted">
                Pressed SOS {formatWhen(raisedAt)} · {timeAgo(raisedAt)}
                {responded ? ` · Responded in ${responded}` : ''}
              </Text>
            </div>
          </div>
          <StatusChip tone={status.tone}>{status.label}</StatusChip>
        </div>

        <dl className="m-0 grid gap-4 sm:grid-cols-3">
          <Fact label="Who">
            <Text as="span" variant="bodyStrong">
              {who.kind}
            </Text>
          </Fact>
          <Fact label="Flat">
            <Text as="span" variant="bodyStrong">
              {who.flat}
            </Text>
          </Fact>
          <Fact label="Phone">
            {who.phone === '—' ? (
              <Text as="span" variant="bodyStrong">
                —
              </Text>
            ) : (
              <TextLink href={`tel:${who.phone.replace(/\s/g, '')}`}>{who.phone}</TextLink>
            )}
          </Fact>
        </dl>

        {alert.note ? (
          <div className="flex flex-col gap-1 rounded-control border border-card-border bg-card px-4 py-3">
            <Text as="p" variant="overline" tone="muted">
              Their message
            </Text>
            <Text as="p" variant="body" className="whitespace-pre-wrap">
              {alert.note}
            </Text>
          </div>
        ) : null}

        {location && map ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Text as="span" variant="caption" tone="muted">
              Location {location}
            </Text>
            <TextLink href={map} external>
              Open in Google Maps
            </TextLink>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-3">
          {alert.status === 'ACTIVE' ? (
            <Button
              loading={acknowledging}
              disabled={busy}
              onPress={onAcknowledge}
              accessibilityLabel={`Acknowledge the SOS from ${who.name}`}
            >
              I’m responding
            </Button>
          ) : null}
          <Button
            tone="outline"
            loading={resolving}
            disabled={busy}
            onPress={onResolve}
            accessibilityLabel={`Mark the SOS from ${who.name} as resolved`}
          >
            Mark resolved
          </Button>
        </div>
      </article>
    </Card>
  );
}
