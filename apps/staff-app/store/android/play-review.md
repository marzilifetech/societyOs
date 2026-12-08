# Marzi Staff — Google Play review access

Staff sign in with a one-time code sent by SMS, and only to a society that has
added their number. A reviewer can do neither, so Play rejects the app under
**App access** unless it is given the review account below.

## Before each submission

1. The review account lives in the demo society on **production**. Seed or
   refresh it (it also moves the demo data's dates forward):

   ```sh
   cd backend
   DATABASE_URL='<production url>' npx ts-node prisma/seed-app-review.ts                       # prints the target, writes nothing
   DATABASE_URL='<production url>' APP_REVIEW_CONFIRM=yes npx ts-node prisma/seed-app-review.ts
   ```

2. The demo society must be listed in the society directory (super-admin
   **Show in directory**), because the reviewer picks it on the first screen.

## Play Console → App content → App access

Choose **All or some functionality is restricted**, add one set of
instructions, and paste:

- **Name:** Staff review account
- **Username / phone:** 9999999002
- **Password / code:** 0000
- **Any other information:**

  > 1. On "Find your society", tap **Marzi Demo Residency (App Review)**.
  > 2. Enter the mobile number **9999999002** and tap **Get OTP**. No SMS is
  >    sent; enter the code **0000**.
  > 3. Choose any 4-digit PIN and enter it again to confirm. It only unlocks
  >    the app on this device.
  >
  > You are signed in as the demo society's security guard. Check in works
  > from anywhere (the demo society has no location fence). Location is used
  > only at check-in, to confirm the guard is at the society. Nothing here
  > reaches a real society.

Account details are created by the society's office, so the app has no
sign-up; staff can delete their account from **Profile → Delete Account**.

The number is a fixed test number in `backend/src/modules/auth/auth.service.ts`
(`TEST_OTP_NUMBERS`). It signs in as staff only where a society has added it,
which only the demo society has.
