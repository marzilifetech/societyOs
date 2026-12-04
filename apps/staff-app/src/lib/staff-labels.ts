/**
 * What a staff member does, in words. The headers showed the sign-in role
 * ("STAFF", the same for everyone) and the Team row a code ("SECURITY").
 */

/** A code in words: "HOUSEKEEPING_STAFF" → "Housekeeping staff". */
export function codeInWords(code: string): string {
  const words = code.toLowerCase().replace(/_/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * A designation as people say it: free text as typed ("Security Guard"), a
 * stored code in words ("DOCTOR" → "Doctor"); null when there is none.
 */
export function designationLabel(designation: string | null | undefined): string | null {
  const d = designation?.trim();
  if (!d) return null;
  return /^[A-Z][A-Z0-9_]*$/.test(d) ? codeInWords(d) : d;
}
