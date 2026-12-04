-- One-off, run ONCE at the release that makes FAILED notifications visible in
-- the inbox (notif/n2-inbox). Needs explicit approval: it writes production
-- data. It is not run by any deploy step.
--
-- Why: until that release the inbox listed only SENT and DEFERRED rows, so
-- every push that failed — every iOS push before direct APNs, any FCM outage —
-- was invisible. Showing them is right going forward, but the backlog would
-- land on residents as a wall of old unread messages and jump the app badge.
-- Marking the backlog read keeps it browsable without announcing it.
--
-- Usage (psql, inside a transaction so the count can be checked first):
--   BEGIN;
--   \set cutover '''2026-12-31T00:00:00+05:30'''   -- the release deploy time
--   \i backend/scripts/ops/mark-historical-failed-read.sql
--   -- check the reported row count, then COMMIT; (or ROLLBACK;)

-- Columns are Prisma's camelCase names (only the table is @@map-ped).
UPDATE notification_logs
SET "readAt" = now()
WHERE status = 'FAILED'
  AND "readAt" IS NULL
  AND "userId" IS NOT NULL
  AND "createdAt" < :cutover::timestamptz;
