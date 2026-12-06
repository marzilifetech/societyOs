'use client';

import { Star, Stethoscope } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Button, ChipGroup, Dialog, Skeleton, Text, TextField, cn } from '@marzi/ui-web';

import { CANCEL_REASONS, type DateOption, type Slot } from '@/lib/care-medical';
import { plural } from '@/lib/display';

/** A doctor's photo, or a stethoscope on the band colour when there is none. */
export function DoctorAvatar({ photoUrl, size = 'md' }: { photoUrl?: string; size?: 'md' | 'lg' }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-card bg-band text-primary-ink',
        size === 'lg' ? 'size-20 [&_svg]:size-9' : 'size-14 [&_svg]:size-7',
      )}
    >
      {photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photoUrl} alt="" className="size-full object-cover" />
      ) : (
        <Stethoscope />
      )}
    </span>
  );
}

/** Read-only star row, with the number written out for a screen reader. */
export function Stars({ value }: { value: number }) {
  const filled = Math.round(value);
  return (
    <span className="flex items-center gap-0.5" role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          aria-hidden="true"
          className={cn(
            'size-4',
            s <= filled ? 'fill-warning text-warning' : 'fill-muted text-muted',
          )}
        />
      ))}
    </span>
  );
}

/** 1–5 stars, one choice: a radio group, so the current rating is announced. */
export function StarRating({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div role="radiogroup" aria-label="Your rating" className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => {
        const lit = n <= value;
        return (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={n === value}
            aria-label={plural(n, 'star')}
            onClick={() => onChange(n)}
            className={cn(
              'flex size-12 items-center justify-center rounded-full transition-colors duration-fast',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              lit ? 'text-warning' : 'text-muted-foreground hover:bg-muted',
            )}
          >
            <Star aria-hidden="true" className={cn('size-7', lit && 'fill-warning')} />
          </button>
        );
      })}
    </div>
  );
}

const choiceClasses = (selected: boolean) =>
  cn(
    'flex shrink-0 flex-col items-center justify-center rounded-control border transition-colors duration-fast',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    selected
      ? 'border-primary bg-primary text-primary-foreground'
      : 'border-card-border bg-card text-foreground hover:bg-muted',
  );

/** A week of days to choose from, scrolling sideways. */
export function DayStrip({
  options,
  value,
  onChange,
}: {
  options: DateOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Date" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {options.map((opt) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={opt.fullLabel}
            onClick={() => onChange(opt.value)}
            className={cn('min-h-[4.5rem] min-w-16 px-2', choiceClasses(selected))}
          >
            <span className="text-caption">{opt.label}</span>
            <span className="text-title-3">{opt.day}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * The open times on a day. A taken slot is shown struck through and named
 * "taken", so it is not told apart by colour alone.
 */
export function SlotGrid({
  slots,
  loading,
  value,
  onChange,
}: {
  slots: Slot[];
  loading: boolean;
  value: string | null;
  onChange: (value: string) => void;
}) {
  if (loading) {
    return (
      <div className="flex flex-wrap gap-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} width={112} height={48} />
        ))}
      </div>
    );
  }
  if (slots.length === 0) {
    return (
      <Text variant="body" tone="muted" className="rounded-card bg-muted p-4 text-center">
        No open times on this day. Try another date.
      </Text>
    );
  }
  return (
    <div role="radiogroup" aria-label="Time" className="flex flex-wrap gap-2">
      {slots.map((slot) => {
        const selected = value === slot.timeSlot;
        return (
          <button
            key={slot.timeSlot}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={slot.available ? slot.timeSlot : `${slot.timeSlot}, taken`}
            disabled={!slot.available}
            onClick={() => onChange(slot.timeSlot)}
            className={cn(
              'min-h-12 min-w-28 px-4 text-label',
              choiceClasses(selected),
              'disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:line-through',
            )}
          >
            {slot.timeSlot}
          </button>
        );
      })}
    </div>
  );
}

/** Asks why before cancelling. The reason is required; a comment is not. */
export function CancelAppointmentDialog({
  open,
  pending,
  onClose,
  onConfirm,
}: {
  open: boolean;
  pending: boolean;
  onClose: () => void;
  onConfirm: (body: { reason: string; comment?: string }) => void;
}) {
  const [reason, setReason] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  useEffect(() => {
    if (!open) {
      setReason(null);
      setComment('');
    }
  }, [open]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Cancel this appointment?"
      description="Tell us why, so the doctor’s time can go to someone else."
      footer={
        <>
          <Button
            tone="destructive"
            disabled={!reason}
            loading={pending}
            onPress={() => reason && onConfirm({ reason, comment: comment.trim() || undefined })}
          >
            Yes, cancel it
          </Button>
          <Button tone="ghost" onPress={onClose}>
            Keep it
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <ChipGroup
          accessibilityLabel="Reason for cancelling"
          options={CANCEL_REASONS.map((r) => ({ value: r, label: r }))}
          value={reason ? [reason] : []}
          onChange={(v) => setReason(v[0] ?? null)}
        />
        <TextField
          id="care-cancel-comment"
          label="Anything else? (optional)"
          value={comment}
          onChangeText={setComment}
          maxLength={500}
          rows={3}
          multiline
        />
      </div>
    </Dialog>
  );
}

/** Stars and an optional review, after a completed visit. */
export function RateAppointmentDialog({
  open,
  pending,
  onClose,
  onConfirm,
}: {
  open: boolean;
  pending: boolean;
  onClose: () => void;
  onConfirm: (body: { rating: number; comment?: string }) => void;
}) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  useEffect(() => {
    if (!open) {
      setRating(0);
      setComment('');
    }
  }, [open]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="How was your visit?"
      description="Your rating helps other residents choose a doctor."
      footer={
        <>
          <Button
            disabled={rating === 0}
            loading={pending}
            onPress={() => onConfirm({ rating, comment: comment.trim() || undefined })}
          >
            Send rating
          </Button>
          <Button tone="ghost" onPress={onClose}>
            Not now
          </Button>
        </>
      }
    >
      <div className="flex flex-col items-center gap-4">
        <StarRating value={rating} onChange={setRating} />
        <div className="w-full">
          <TextField
            id="care-rate-comment"
            label="Write a review (optional)"
            placeholder="What went well?"
            value={comment}
            onChangeText={setComment}
            maxLength={1000}
            rows={3}
            multiline
          />
        </div>
      </div>
    </Dialog>
  );
}
