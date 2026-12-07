/**
 * src/hooks/useDraft.ts — a form field that survives Back, a phone call or
 * the app being closed.
 *
 * What would make these fail: a saved draft not offered on the next visit;
 * the saved draft overwriting what the resident has already started typing;
 * opening a form and leaving at once deleting the draft (the unmount save
 * firing with an empty field before the read came back); text typed and left
 * not being kept; a sent request's text coming back on the next visit;
 * "start again" leaving the old text in storage.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';

import { useDraft } from '../src/hooks/useDraft';
import { readDraft, writeDraft } from '../src/lib/drafts';

beforeEach(async () => {
  await AsyncStorage.clear();
});

/** Lets the hook's storage read (a resolved promise) land. */
const settle = () => act(async () => {});

it('offers the saved text on the next visit, and says so', async () => {
  await writeDraft('complaint', 'Lift stuck on 3rd floor');
  const { result } = renderHook(() => useDraft('complaint'));
  expect(result.current.text).toBe('');
  await settle();
  expect(result.current.text).toBe('Lift stuck on 3rd floor');
  expect(result.current.restored).toBe(true);
});

it('nothing saved: an empty field, not marked as restored', async () => {
  const { result } = renderHook(() => useDraft('complaint'));
  await settle();
  expect(result.current.text).toBe('');
  expect(result.current.restored).toBe(false);
});

it('what the resident has started typing wins over a late read', async () => {
  await writeDraft('complaint', 'Old text');
  const { result } = renderHook(() => useDraft('complaint'));
  act(() => result.current.setText('New text'));
  await settle();
  expect(result.current.text).toBe('New text');
  expect(result.current.restored).toBe(false);
});

it('opening the form and leaving at once keeps the saved draft', async () => {
  await writeDraft('complaint', 'Keep me');
  const { unmount } = renderHook(() => useDraft('complaint'));
  unmount();
  await settle();
  expect(await readDraft('complaint')).toBe('Keep me');
});

it('text typed and left is kept for next time', async () => {
  const { result, unmount } = renderHook(() => useDraft('complaint'));
  await settle();
  act(() => result.current.setText('Water in the basement'));
  unmount();
  await settle();
  expect(await readDraft('complaint')).toBe('Water in the basement');
});

it('after a successful send, the text does not come back', async () => {
  const { result, unmount } = renderHook(() => useDraft('complaint'));
  await settle();
  act(() => result.current.setText('Sent already'));
  await act(async () => {
    result.current.clear();
  });
  unmount();
  await settle();
  expect(await readDraft('complaint')).toBe('');
});

it('"start again" empties the field and the saved draft', async () => {
  await writeDraft('complaint', 'Start over');
  const { result } = renderHook(() => useDraft('complaint'));
  await settle();
  await act(async () => {
    result.current.discard();
  });
  expect(result.current.text).toBe('');
  expect(result.current.restored).toBe(false);
  expect(await readDraft('complaint')).toBe('');
});
