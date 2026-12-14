/**
 * Which pending visitors get the floating gate card. A gate approval never
 * expires on the server, so a prompt nobody answered stays PENDING forever —
 * one from 28 Sept covered the top of every tab on the App Review flat in
 * Dec. Someone who arrived hours ago is not standing at the gate any more:
 * the card is for the last GATE_CARD_WINDOW_MS; older ones stay in the
 * Visitors list, where they can still be answered.
 *
 * What would make these fail: a stale visitor floating over every screen
 * again; a fresh one (or one with no usable arrival time) hidden; a settled
 * visitor shown as waiting.
 */
import { GATE_CARD_WINDOW_MS, waitingAtGate } from '../src/utils/visitor';

const NOW = new Date('2026-12-14T10:00:00.000Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;

const pending = (id: string, createdAt: string | null) => ({
  id,
  approvalStatus: 'PENDING',
  createdAt,
});

describe('waitingAtGate', () => {
  it('the window is four hours', () => {
    expect(GATE_CARD_WINDOW_MS).toBe(4 * HOUR);
  });

  it('keeps a visitor who arrived minutes ago', () => {
    expect(waitingAtGate([pending('a', ago(3 * MIN))], NOW).map((v) => v.id)).toEqual(['a']);
  });

  it('keeps one at exactly four hours, drops one a minute older', () => {
    const list = [pending('edge', ago(4 * HOUR)), pending('old', ago(4 * HOUR + MIN))];
    expect(waitingAtGate(list, NOW).map((v) => v.id)).toEqual(['edge']);
  });

  it('drops the visitor from 28 Sept that never expired', () => {
    expect(waitingAtGate([pending('sept', '2026-09-28T10:24:00.000Z')], NOW)).toEqual([]);
  });

  it('keeps one with no usable arrival time — better a prompt than a guest left outside', () => {
    expect(
      waitingAtGate([pending('none', null), pending('bad', 'not a date')], NOW).map((v) => v.id),
    ).toEqual(['none', 'bad']);
  });

  it('only PENDING visitors are waiting', () => {
    const settled = { ...pending('s', ago(MIN)), approvalStatus: 'APPROVED' };
    expect(waitingAtGate([settled, pending('p', ago(MIN))], NOW).map((v) => v.id)).toEqual(['p']);
  });

  it('keeps the order it was given (newest first from the server)', () => {
    const list = [pending('b', ago(MIN)), pending('a', ago(2 * MIN))];
    expect(waitingAtGate(list, NOW).map((v) => v.id)).toEqual(['b', 'a']);
  });

  it('a visitor arriving "in the future" (a phone clock behind) is kept', () => {
    expect(waitingAtGate([pending('f', ago(-5 * MIN))], NOW).map((v) => v.id)).toEqual(['f']);
  });
});
