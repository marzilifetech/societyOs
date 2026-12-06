/**
 * The 10-digit Indian mobile number in whatever an admin typed or pasted.
 *
 * Stripping non-digits and keeping the first ten turned a pasted
 * "+91 98765 43210" into "9198765432". A country code (91) or trunk prefix
 * (0) is dropped only when it makes the input longer than ten digits, so a
 * number being typed that happens to start with 91 is left alone.
 */
export function nationalNumber(input: string): string {
  let digits = input.replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length > 10 && digits.startsWith('0')) digits = digits.slice(1);
  return digits.slice(0, 10);
}

/** "+91 98765 43210" — the number grouped as it is read aloud. */
export function spacedNumber(national: string): string {
  return `+91 ${national.slice(0, 5)} ${national.slice(5)}`.trimEnd();
}
