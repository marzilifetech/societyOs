import { useCallback, useEffect, useRef, useState } from 'react';

import { clearDraft, readDraft, writeDraft } from '../lib/drafts';

/** How long typing pauses before what was typed is saved. */
const SAVE_DELAY_MS = 600;

/** The field's hint while it shows text kept from an earlier visit. */
export const DRAFT_RESTORED_HINT = 'Saved from last time, so you do not have to type it again.';

/**
 * A form's free-text field that survives Back, a phone call or the app being
 * closed (see lib/drafts.ts).
 *
 * - The saved text is offered on the next visit, unless the resident has
 *   already started typing; `restored` says it came from last time.
 * - Typing is saved after a short pause, and on leaving the screen.
 * - A visit that changes nothing writes nothing, so opening a form and
 *   leaving before the saved text has been read cannot erase it.
 * - `clear()` after a successful send; `discard()` to start again.
 *
 * Storage is a convenience: a failed read or write leaves the form working.
 */
export function useDraft(key: string) {
  const [text, setTextState] = useState('');
  const [restored, setRestored] = useState(false);
  const latest = useRef('');
  /** Changed on this visit, so leaving must save it. */
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelSave = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const persist = useCallback(() => {
    // Best effort: a phone that cannot store the draft still sends the form.
    void writeDraft(key, latest.current).catch(() => undefined);
  }, [key]);

  useEffect(() => {
    let live = true;
    readDraft(key)
      .then((saved) => {
        if (!live || dirty.current || !saved) return;
        latest.current = saved;
        setTextState(saved);
        setRestored(true);
      })
      // Unreadable storage: the field simply starts empty.
      .catch(() => undefined);
    return () => {
      live = false;
      cancelSave();
      if (dirty.current) persist();
    };
  }, [key, persist, cancelSave]);

  const setText = useCallback(
    (next: string) => {
      dirty.current = true;
      latest.current = next;
      setTextState(next);
      cancelSave();
      timer.current = setTimeout(() => {
        timer.current = null;
        persist();
      }, SAVE_DELAY_MS);
    },
    [persist, cancelSave],
  );

  /** The form was sent: its text is not offered again. */
  const clear = useCallback(() => {
    cancelSave();
    dirty.current = false;
    latest.current = '';
    setRestored(false);
    void clearDraft(key).catch(() => undefined);
  }, [key, cancelSave]);

  /** "Clear and start again": empties the field and the saved draft. */
  const discard = useCallback(() => {
    clear();
    setTextState('');
  }, [clear]);

  return { text, setText, restored, clear, discard };
}
