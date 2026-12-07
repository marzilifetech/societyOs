/**
 * src/lib/drafts.ts — what a resident typed and has not sent, kept on the
 * phone.
 *
 * What would make these fail: a blank field stored as a draft (a later visit
 * would offer to restore nothing); a draft kept forever, so a complaint typed
 * last month reappears in a new one; an unreadable entry breaking the form
 * instead of being dropped; signing out leaving drafts behind for the next
 * person on the phone, or taking other app data with them.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  DRAFT_MAX_AGE_MS,
  clearAllDrafts,
  clearDraft,
  readDraft,
  writeDraft,
} from '../src/lib/drafts';

const NOW = Date.UTC(2026, 11, 7, 10, 0, 0);

beforeEach(async () => {
  await AsyncStorage.clear();
});

it('reads back what was written', async () => {
  await writeDraft('complaint', 'Tap leaking in the kitchen', NOW);
  expect(await readDraft('complaint', NOW + 60_000)).toBe('Tap leaking in the kitchen');
});

it('keeps each form apart', async () => {
  await writeDraft('complaint', 'Noise at night', NOW);
  expect(await readDraft('service-request', NOW)).toBe('');
});

it('a blank field removes the draft instead of storing it', async () => {
  await writeDraft('complaint', 'Something', NOW);
  await writeDraft('complaint', '   ', NOW);
  expect(await readDraft('complaint', NOW)).toBe('');
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
});

it('a draft older than a week is dropped', async () => {
  await writeDraft('complaint', 'Old words', NOW);
  expect(await readDraft('complaint', NOW + DRAFT_MAX_AGE_MS)).toBe('Old words');
  expect(await readDraft('complaint', NOW + DRAFT_MAX_AGE_MS + 1)).toBe('');
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
});

it('an unreadable entry is dropped, not thrown', async () => {
  await AsyncStorage.setItem('draft:complaint', '{not json');
  expect(await readDraft('complaint', NOW)).toBe('');
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
});

it('clearDraft removes one form’s draft', async () => {
  await writeDraft('complaint', 'One', NOW);
  await writeDraft('help-request', 'Two', NOW);
  await clearDraft('complaint');
  expect(await readDraft('complaint', NOW)).toBe('');
  expect(await readDraft('help-request', NOW)).toBe('Two');
});

it('clearAllDrafts removes every draft and nothing else', async () => {
  await writeDraft('complaint', 'One', NOW);
  await writeDraft('service-request', 'Two', NOW);
  await AsyncStorage.setItem('accessibility', '{"seniorMode":true}');
  await clearAllDrafts();
  expect(await AsyncStorage.getAllKeys()).toEqual(['accessibility']);
});
