-- Who posted a notice (2026-12-04)
--
-- Residents saw no name on any notice: the table had no author, so no screen
-- could show one. Additive and nullable — existing notices keep working and
-- are shown as "Society office"; deleting a user keeps their notices.
ALTER TABLE "notices" ADD COLUMN "createdById" TEXT;

ALTER TABLE "notices" ADD CONSTRAINT "notices_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
