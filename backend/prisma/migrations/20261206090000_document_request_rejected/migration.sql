-- A document request the office rejected (2026-12-06)
--
-- Reject wrote 'REJECTED', which the enum did not have, so it always failed
-- and the resident's request stayed "Pending". Additive: existing rows and
-- values are untouched.
ALTER TYPE "DocumentRequestStatus" ADD VALUE 'REJECTED';
