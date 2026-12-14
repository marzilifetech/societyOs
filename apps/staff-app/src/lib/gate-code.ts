/**
 * The code printed under a resident's gate pass, for when the QR will not
 * scan (a cracked screen, glare, a printout). It is the pass's own qrToken —
 * eight upper-case hex characters (backend visitor.service) — so a typed code
 * goes through exactly the same lookup and check-in as a scanned one.
 */
export const GATE_CODE_LENGTH = 8;

const GATE_CODE = /^[0-9A-F]{8}$/;
const GATE_CODE_SO_FAR = /^[0-9A-F]*$/;

/** What the guard typed, as the server stores it: no spaces or dashes, upper case. */
export function normaliseGateCode(typed: string): string {
  return typed.replace(/[\s-]/g, '').toUpperCase().slice(0, GATE_CODE_LENGTH);
}

export function isGateCode(code: string): boolean {
  return GATE_CODE.test(code);
}

/** False as soon as a character appears that no pass code has. */
export function couldBeGateCode(code: string): boolean {
  return GATE_CODE_SO_FAR.test(code);
}
