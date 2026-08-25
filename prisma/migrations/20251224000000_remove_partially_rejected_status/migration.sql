-- First, update any existing PARTIALLY_REJECTED values to REJECTED
UPDATE "seller_accounts" SET "registrationStatus" = 'REJECTED' WHERE "registrationStatus" = 'PARTIALLY_REJECTED';
UPDATE "seller_reviews" SET "overallStatus" = 'REJECTED' WHERE "overallStatus" = 'PARTIALLY_REJECTED';

-- Remove PARTIALLY_REJECTED from RegistrationStatus enum
-- Step 1: Drop the default constraint
ALTER TABLE "seller_accounts" ALTER COLUMN "registrationStatus" DROP DEFAULT;

-- Step 2: Rename old enum and create new one
ALTER TYPE "RegistrationStatus" RENAME TO "RegistrationStatus_old";
CREATE TYPE "RegistrationStatus" AS ENUM ('INCOMPLETE', 'PENDING', 'UNDER_REVIEW', 'REJECTED', 'RESUBMITTED', 'APPROVED');

-- Step 3: Update the column to use new enum
ALTER TABLE "seller_accounts" ALTER COLUMN "registrationStatus" TYPE "RegistrationStatus" USING "registrationStatus"::text::"RegistrationStatus";

-- Step 4: Restore the default
ALTER TABLE "seller_accounts" ALTER COLUMN "registrationStatus" SET DEFAULT 'INCOMPLETE'::"RegistrationStatus";

-- Step 5: Drop the old enum
DROP TYPE "RegistrationStatus_old";

-- Remove PARTIALLY_REJECTED from ReviewStatus enum
ALTER TYPE "ReviewStatus" RENAME TO "ReviewStatus_old";
CREATE TYPE "ReviewStatus" AS ENUM ('APPROVED', 'REJECTED');
ALTER TABLE "seller_reviews" ALTER COLUMN "overallStatus" TYPE "ReviewStatus" USING "overallStatus"::text::"ReviewStatus";
DROP TYPE "ReviewStatus_old";
