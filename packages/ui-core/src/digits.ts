/** Unicode ranges of 0–9 in the Indian (and Arabic-script) numeral systems. */
const NUMERAL_RANGES: readonly (readonly [number, number])[] = [
  [0x0660, 0x0669], // Arabic-Indic
  [0x06f0, 0x06f9], // Extended Arabic-Indic (Persian, Urdu)
  [0x0966, 0x096f], // Devanagari (Hindi, Marathi)
  [0x09e6, 0x09ef], // Bengali
  [0x0a66, 0x0a6f], // Gurmukhi
  [0x0ae6, 0x0aef], // Gujarati
  [0x0b66, 0x0b6f], // Odia
  [0x0be6, 0x0bef], // Tamil
  [0x0c66, 0x0c6f], // Telugu
  [0x0ce6, 0x0cef], // Kannada
  [0x0d66, 0x0d6f], // Malayalam
];

/**
 * The ASCII digits in `input`, everything else dropped.
 *
 * A phone set to a regional keyboard types ९८७६ rather than 9876; the server
 * accepts only 0–9, so those used to fail validation with no visible reason.
 * Lives in ui-core (platform-free) so ui-native's OtpField and mobile-core's
 * sign-in helpers share one definition.
 */
export function toAsciiDigits(input: string): string {
  let out = '';
  for (const ch of input) {
    const code = ch.codePointAt(0) ?? 0;
    const range = NUMERAL_RANGES.find(([start, end]) => code >= start && code <= end);
    if (range) out += String.fromCharCode(0x30 + (code - range[0]));
    else if (ch >= '0' && ch <= '9') out += ch;
  }
  return out;
}
