/** Creating and listing polls in the admin console. */
import { fromDateTimeLocalValue } from '@/lib/datetime';

type PollState = { deadline: string; status?: string; isClosed?: boolean };

/**
 * A poll closes when its deadline passes (`Poll` has no status column, and
 * closing sets the deadline to now). The server derives status/isClosed; the
 * deadline is the fallback for an older response.
 */
export function pollIsClosed(poll: PollState, now: Date = new Date()): boolean {
  if (typeof poll.isClosed === 'boolean') return poll.isClosed;
  if (poll.status) return poll.status !== 'ACTIVE';
  return new Date(poll.deadline).getTime() <= now.getTime();
}

/** Live polls first; within each, the latest deadline first. */
export function sortPolls<P extends PollState>(polls: P[], now: Date = new Date()): P[] {
  return [...polls].sort((a, b) => {
    const ac = pollIsClosed(a, now);
    const bc = pollIsClosed(b, now);
    if (ac !== bc) return ac ? 1 : -1;
    return new Date(b.deadline).getTime() - new Date(a.deadline).getTime();
  });
}

export interface PollForm {
  question: string;
  options: string[];
  /** A `datetime-local` value, read as society time. */
  deadline: string;
  isAnonymous: boolean;
}

export const EMPTY_POLL: PollForm = {
  question: '',
  options: ['', ''],
  deadline: '',
  isAnonymous: false,
};

const realOptions = (options: string[]) => options.map((o) => o.trim()).filter(Boolean);

/** The API takes the poll unvalidated, so these are the only checks. */
export function pollErrors(
  form: PollForm,
  now: Date = new Date(),
): Partial<Record<'question' | 'options' | 'deadline', string>> {
  const errors: Partial<Record<'question' | 'options' | 'deadline', string>> = {};
  if (!form.question.trim()) errors.question = 'Write the question residents will answer.';
  const options = realOptions(form.options);
  if (options.length < 2) errors.options = 'Give at least two choices.';
  else if (new Set(options.map((o) => o.toLowerCase())).size !== options.length)
    errors.options = 'Each choice must be different.';
  const deadline = fromDateTimeLocalValue(form.deadline);
  if (!deadline) errors.deadline = 'Choose when voting closes.';
  else if (new Date(deadline).getTime() <= now.getTime())
    errors.deadline = 'Choose a time from now on.';
  return errors;
}

export function pollPayload(form: PollForm) {
  return {
    question: form.question.trim(),
    options: realOptions(form.options),
    // Society time; `new Date(value)` read it in the browser's zone.
    deadline: fromDateTimeLocalValue(form.deadline),
    isAnonymous: form.isAnonymous,
  };
}
