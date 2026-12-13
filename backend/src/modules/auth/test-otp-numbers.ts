/**
 * Hardcoded QA test numbers. These bypass the SMS OTP entirely: `sendOtp` does
 * NOT dispatch a code (no SMS, no Marzi call), and `verifyOtp` accepts ONLY the
 * fixed code below — nothing else. Keyed by the 10-digit national number and
 * matched against the trailing 10 digits of the normalized phone, so it works
 * regardless of +91 prefixing. Keep this list tiny and obvious: every entry is
 * a login bypass and must never contain a real user's number.
 */
const TEST_OTP_NUMBERS: Record<string, string> = {
  // App Review resident ("App Reviewer", flat A-101), prisma/seed-app-review.ts.
  '9999999001': '0000',
  // App Review staff member: the demo society's guard, for Google Play's
  // reviewer of the staff app. Staff sign-in still needs the society to have
  // added the number, so this opens nothing outside the demo society.
  '9999999002': '0000',
};

/** Returns the fixed OTP for a hardcoded test number, or undefined. */
export function testOtpFor(phone: string): string | undefined {
  const digits = (phone ?? '').replace(/\D/g, '');
  const national = digits.length > 10 ? digits.slice(-10) : digits;
  return TEST_OTP_NUMBERS[national];
}

/**
 * A number whose sign-in never went through a real OTP. Nothing that trusts
 * "this person proved they hold the phone" may be granted to one.
 */
export function isTestOtpNumber(phone: string): boolean {
  return testOtpFor(phone) !== undefined;
}
