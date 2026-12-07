/** Adding an admin from the console: the number they sign in with, and their blocks. */
import { nationalNumber } from '@/lib/phone-input';

export function adminPhoneError(input: string): string | undefined {
  const national = nationalNumber(input);
  if (national.length !== 10) return 'Enter all 10 digits of their mobile number.';
  if (!/^[6-9]/.test(national)) return 'An Indian mobile number starts with 6, 7, 8 or 9.';
  return undefined;
}

/**
 * +91 and the 10 digits: how sign-in looks a person up. Building admins were
 * saved as typed, so "98765 43210" could never log in.
 */
export function adminPhone(input: string): string {
  return `+91${nationalNumber(input)}`;
}

/** "A, b , ,A" → ["A", "b"]: each block once, in the order typed. */
export function parseBlocks(text: string): string[] {
  const seen = new Set<string>();
  const blocks: string[] = [];
  for (const raw of text.split(',')) {
    const block = raw.trim();
    const key = block.toLowerCase();
    if (block && !seen.has(key)) {
      seen.add(key);
      blocks.push(block);
    }
  }
  return blocks;
}

/**
 * The role's key, from its name. The API takes `^[a-z][a-z0-9_]{2,31}$`, so a
 * name that starts with a digit or is too short ("IT") gets a `role_` prefix,
 * and one with no Latin letters at all becomes `custom_role`.
 */
export function roleKeyFor(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!slug) return 'custom_role';
  const key = /^[a-z]/.test(slug) && slug.length >= 3 ? slug : `role_${slug}`;
  return key.slice(0, 32).replace(/_+$/, '');
}

export function roleErrors(form: { name: string; permissions: string[] }): {
  name?: string;
  permissions?: string;
} {
  return {
    ...(form.name.trim().length < 2 ? { name: 'Give the role a name of at least 2 letters.' } : {}),
    ...(form.permissions.length === 0
      ? { permissions: 'Pick at least one thing this role can do.' }
      : {}),
  };
}

export function adminErrors(form: { phone: string; name: string; roleKey: string }): {
  phone?: string;
  name?: string;
  roleKey?: string;
} {
  const phone = adminPhoneError(form.phone);
  const name = form.name.trim();
  return {
    ...(phone ? { phone } : {}),
    ...(name.length === 1 ? { name: 'Enter at least 2 letters, or leave the name blank.' } : {}),
    ...(form.roleKey ? {} : { roleKey: 'Choose a role.' }),
  };
}
