'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  ChevronDown,
  Moon,
  Pill,
  Plus,
  Sun,
  Sunrise,
  Sunset,
  type LucideIcon,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';

import { Button, Card, EmptyState, ErrorState, Heading, Text, cn, showToast } from '@marzi/ui-web';

import { CareBody, CareHeader } from '@/components/care/chrome';
import { careApi } from '@/lib/care-api';
import { clock12, frequencyLabel } from '@/lib/care-health';

import { IconTile, LoadingRows } from '../_components';

interface DoseEntry {
  id: string;
  medicationId: string;
  name: string;
  dosage: string;
  time: string;
  taken: boolean;
}

interface Medication {
  id: string;
  name: string;
  dosage: string;
  frequency: string;
  times: string[];
}

type DaySlot = 'morning' | 'afternoon' | 'evening' | 'night';

interface MedData {
  todayDoses: Record<DaySlot, DoseEntry[]>;
  allMedications: Medication[];
}

const SLOTS: { key: DaySlot; label: string; Icon: LucideIcon }[] = [
  { key: 'morning', label: 'Morning', Icon: Sunrise },
  { key: 'afternoon', label: 'Afternoon', Icon: Sun },
  { key: 'evening', label: 'Evening', Icon: Sunset },
  { key: 'night', label: 'Night', Icon: Moon },
];

/** A dose to tick off: a checkbox, so "taken" is announced, not just drawn. */
function DoseRow({
  dose,
  disabled,
  onToggle,
}: {
  dose: DoseEntry;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={dose.taken}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        'flex min-h-16 w-full items-center gap-3 rounded-card border border-card-border bg-card px-4 py-3 text-left shadow-card transition duration-fast',
        'hover:shadow-card-raised disabled:opacity-60',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-full border-2 [&_svg]:size-5',
          dose.taken
            ? 'border-success bg-tone-success text-tone-success-ink'
            : 'border-border-strong',
        )}
      >
        {dose.taken && <Check />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <Text as="span" variant="bodyStrong" className={cn(dose.taken && 'line-through')}>
          {dose.name}
        </Text>
        <Text as="span" variant="caption" tone="muted">
          {dose.dosage} · {dose.time}
        </Text>
      </span>
      <Text
        as="span"
        variant="label"
        className={dose.taken ? 'text-tone-success-ink' : 'text-muted-foreground'}
      >
        {dose.taken ? 'Taken' : 'Tap when taken'}
      </Text>
    </button>
  );
}

function Schedule({ data }: { data: MedData }) {
  const qc = useQueryClient();
  const [showAll, setShowAll] = useState(false);
  const listId = useId();

  const { mutate: toggleDose, isPending: toggling } = useMutation({
    mutationFn: ({ id, taken }: { id: string; taken: boolean }) =>
      careApi.patch(`/health/medications/doses/${id}`, { taken }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['medications'] });
      qc.invalidateQueries({ queryKey: ['health-today'] });
    },
    onError: (err: Error) =>
      showToast({
        message: err.message || 'We couldn’t update that dose. Try again.',
        tone: 'danger',
      }),
  });

  const noDoses = SLOTS.every((s) => (data.todayDoses[s.key] ?? []).length === 0);

  return (
    <div className="flex flex-col gap-6">
      {noDoses ? (
        <EmptyState
          icon={<Pill />}
          title="Nothing to take today"
          body="Add a medicine and its doses will show up here."
        />
      ) : (
        <section className="flex flex-col gap-4" aria-labelledby="care-today-doses">
          <Heading level={2} id="care-today-doses" className="text-headline">
            Today
          </Heading>
          {SLOTS.map((slot) => {
            const doses = data.todayDoses[slot.key] ?? [];
            if (doses.length === 0) return null;
            return (
              <div key={slot.key} className="flex flex-col gap-2">
                <Text
                  as="span"
                  variant="label"
                  tone="muted"
                  className="inline-flex items-center gap-2"
                >
                  <slot.Icon aria-hidden="true" className="size-5" />
                  {slot.label}
                </Text>
                <ul className="flex flex-col gap-2">
                  {doses.map((dose) => (
                    <li key={dose.id}>
                      <DoseRow
                        dose={dose}
                        disabled={toggling}
                        onToggle={() => toggleDose({ id: dose.id, taken: !dose.taken })}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </section>
      )}

      <section className="flex flex-col gap-3">
        <button
          type="button"
          aria-expanded={showAll}
          aria-controls={listId}
          onClick={() => setShowAll((s) => !s)}
          className={cn(
            'flex min-h-14 w-full items-center justify-between rounded-card border border-card-border bg-card px-4 text-left shadow-card',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          )}
        >
          <Text as="span" variant="bodyStrong">
            All my medicines ({data.allMedications.length})
          </Text>
          <ChevronDown
            aria-hidden="true"
            className={cn(
              'size-5 text-primary-ink transition-transform duration-fast',
              showAll && 'rotate-180',
            )}
          />
        </button>
        {showAll && (
          <ul id={listId} className="flex flex-col gap-2">
            {data.allMedications.length === 0 ? (
              <li>
                <Text variant="body" tone="muted" className="rounded-card bg-muted px-4 py-3">
                  No medicines added yet.
                </Text>
              </li>
            ) : (
              data.allMedications.map((med) => (
                <li key={med.id}>
                  <Card className="flex items-center gap-3">
                    <IconTile icon={Pill} tint="bg-tone-warning text-tone-warning-ink" />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <Text as="span" variant="bodyStrong">
                        {med.name}
                      </Text>
                      <Text as="span" variant="caption" tone="muted">
                        {med.dosage} · {frequencyLabel(med.frequency)}
                      </Text>
                      {med.times.length > 0 && (
                        <Text as="span" variant="caption" tone="muted">
                          At {med.times.map(clock12).join(', ')}
                        </Text>
                      )}
                    </div>
                  </Card>
                </li>
              ))
            )}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function MedicationsPage() {
  const router = useRouter();
  const { data, isLoading, isError, refetch } = useQuery<MedData>({
    queryKey: ['medications'],
    queryFn: () => careApi.get<MedData>('/health/medications/today'),
  });

  let body: React.ReactNode = null;
  if (isLoading) body = <LoadingRows />;
  else if (isError)
    body = (
      <ErrorState
        title="We couldn’t load your medicines"
        body="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    );
  else if (data) body = <Schedule data={data} />;

  return (
    <>
      <CareHeader
        title="Medicines"
        back
        right={
          <Button
            size="sm"
            icon={<Plus />}
            onPress={() => router.push('/care/health/medications/add')}
          >
            Add
          </Button>
        }
      />
      <CareBody>{body}</CareBody>
    </>
  );
}
