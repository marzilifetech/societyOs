import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * What a resident has typed into a request form and not yet sent, kept on
 * the phone so Back, a phone call or the app being closed does not lose it.
 * Free text only: never a photo, an amount or a choice the form can show
 * again in a tap.
 *
 * Drafts are dropped after a week (a complaint typed last month is not what
 * a new one is about) and on sign-out (the next person on the phone must not
 * see them).
 */

const PREFIX = 'draft:';
export const DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

type Stored = { text: string; savedAt: number };

function parse(raw: string): Stored | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (
      value &&
      typeof value === 'object' &&
      typeof (value as Stored).text === 'string' &&
      typeof (value as Stored).savedAt === 'number'
    ) {
      return value as Stored;
    }
    return null;
  } catch {
    // Written by an older build or cut short: not a draft to offer.
    return null;
  }
}

/** The saved text for `key`, or '' when there is none, it is stale or unreadable. */
export async function readDraft(key: string, now = Date.now()): Promise<string> {
  const raw = await AsyncStorage.getItem(PREFIX + key);
  if (raw === null) return '';
  const draft = parse(raw);
  if (draft && now - draft.savedAt <= DRAFT_MAX_AGE_MS) return draft.text;
  await AsyncStorage.removeItem(PREFIX + key);
  return '';
}

/** Keeps `text` for `key`; a blank field removes the draft instead. */
export async function writeDraft(key: string, text: string, now = Date.now()): Promise<void> {
  if (!text.trim()) {
    await AsyncStorage.removeItem(PREFIX + key);
    return;
  }
  const stored: Stored = { text, savedAt: now };
  await AsyncStorage.setItem(PREFIX + key, JSON.stringify(stored));
}

export async function clearDraft(key: string): Promise<void> {
  await AsyncStorage.removeItem(PREFIX + key);
}

/** Every form's draft, and nothing else the app keeps. For sign-out. */
export async function clearAllDrafts(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const drafts = keys.filter((key) => key.startsWith(PREFIX));
  if (drafts.length) await AsyncStorage.multiRemove(drafts);
}
