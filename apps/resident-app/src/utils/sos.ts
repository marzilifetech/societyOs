import { plural } from '@marzi/ui-core';

/**
 * The SOS screen's words for each phase. The flow itself (countdown, send,
 * socket updates, cancel) stays in app/medical/sos.tsx.
 */

export type SosPhase = 'form' | 'sending' | 'active' | 'resolved' | 'cancelled';
export type Coords = { lat: number; lng: number };

export const SOS_CANCEL_REASONS = [
  'Feeling better now',
  'Help already here',
  'Pressed by mistake',
  'Situation resolved',
] as const;

/** Title and the line under it, by phase. `acknowledged` only matters once sent. */
export function sosHeading(
  phase: SosPhase,
  countdown: number,
  acknowledged = false,
): { title: string; subtitle: string } {
  switch (phase) {
    case 'sending':
      return {
        title: 'Sending alert',
        subtitle: `Sending in ${plural(countdown, 'second')}. Cancel if this is a mistake.`,
      };
    case 'active':
      return {
        title: 'Alert sent',
        subtitle: acknowledged
          ? 'Security has seen your alert. Help is on the way.'
          : 'Security and responders have your alert. Stay where you are if you can.',
      };
    case 'resolved':
      return {
        title: 'Emergency resolved',
        subtitle: 'Your emergency has been marked as resolved.',
      };
    case 'cancelled':
      return {
        title: 'Alert cancelled',
        subtitle: 'Responders have been told it was a false alarm.',
      };
    default:
      return {
        title: 'Emergency alert',
        subtitle: 'Send an instant alert to security and nearby responders.',
      };
  }
}

/** "42 sec", "1 min", "1 min 5 sec"; null when the interval never happened. */
export function durationLabel(ms: number | undefined): string | null {
  if (ms == null) return null;
  const total = Math.max(0, Math.round(ms / 1000));
  const min = Math.floor(total / 60);
  const sec = total % 60;
  if (min === 0) return `${sec} sec`;
  return sec === 0 ? `${min} min` : `${min} min ${sec} sec`;
}

/** The fix to four places, or what is happening while there is none. */
export function locationLabel(coords: Coords | null, phase: SosPhase): string | null {
  if (coords) return `${coords.lat.toFixed(4)}° N, ${coords.lng.toFixed(4)}° E`;
  if (phase === 'form') return null;
  return phase === 'sending' ? 'Finding your location…' : 'Not available';
}

/** The note saved on a cancelled alert: the reason, the comment, or both. */
export function cancelNote(reason: string | null, comments: string): string {
  return [reason, comments.trim()].filter(Boolean).join(' — ');
}
