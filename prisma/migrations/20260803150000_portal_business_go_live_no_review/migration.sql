-- Portal Business: go live on address submit (no admin review)
-- Remap legacy statuses, drop rejectionReason, slim BusinessListingStatus enum

-- 1) Remap rows that used removed statuses
UPDATE "businesses"
SET "status" = 'APPROVED'
WHERE "status" = 'PENDING_REVIEW';

UPDATE "businesses"
SET "status" = 'DRAFT'
WHERE "status" = 'REJECTED';

-- 2) Drop rejection reason column
ALTER TABLE "businesses" DROP COLUMN IF EXISTS "rejectionReason";

-- 3) Recreate enum without PENDING_REVIEW / REJECTED
CREATE TYPE "BusinessListingStatus_new" AS ENUM ('DRAFT', 'APPROVED', 'SUSPENDED');

ALTER TABLE "businesses"
  ALTER COLUMN "status" DROP DEFAULT,
  ALTER COLUMN "status" TYPE "BusinessListingStatus_new"
    USING ("status"::text::"BusinessListingStatus_new");

ALTER TABLE "businesses"
  ALTER COLUMN "status" SET DEFAULT 'DRAFT'::"BusinessListingStatus_new";

DROP TYPE "BusinessListingStatus";

ALTER TYPE "BusinessListingStatus_new" RENAME TO "BusinessListingStatus";
