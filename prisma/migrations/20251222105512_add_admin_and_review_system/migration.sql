-- CreateEnum
CREATE TYPE "AdminRole" AS ENUM ('SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'VIEWER');

-- CreateEnum
CREATE TYPE "ReviewType" AS ENUM ('STORE', 'BUSINESS_DETAILS', 'BANK_DETAILS', 'ADDRESS_DETAILS');

-- CreateEnum
CREATE TYPE "ReviewAction" AS ENUM ('APPROVED', 'REJECTED', 'EDITED_AND_APPROVED');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('APPROVED', 'REJECTED', 'PARTIALLY_REJECTED');

-- CreateEnum
CREATE TYPE "FieldReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "RegistrationStatus" AS ENUM ('INCOMPLETE', 'PENDING', 'UNDER_REVIEW', 'PARTIALLY_REJECTED', 'REJECTED', 'RESUBMITTED', 'APPROVED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "BankDetailsStatus" ADD VALUE 'UNDER_REVIEW';
ALTER TYPE "BankDetailsStatus" ADD VALUE 'RESUBMITTED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "BusinessDetailsStatus" ADD VALUE 'UNDER_REVIEW';
ALTER TYPE "BusinessDetailsStatus" ADD VALUE 'RESUBMITTED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "StoreStatus" ADD VALUE 'UNDER_REVIEW';
ALTER TYPE "StoreStatus" ADD VALUE 'RESUBMITTED';

-- AlterTable
ALTER TABLE "bank_details" ADD COLUMN     "accountHolderNameCustomReason" TEXT,
ADD COLUMN     "accountHolderNameReviewReasons" TEXT[],
ADD COLUMN     "accountHolderNameReviewStatus" "FieldReviewStatus",
ADD COLUMN     "accountNumberCustomReason" TEXT,
ADD COLUMN     "accountNumberReviewReasons" TEXT[],
ADD COLUMN     "accountNumberReviewStatus" "FieldReviewStatus",
ADD COLUMN     "bankNameCustomReason" TEXT,
ADD COLUMN     "bankNameReviewReasons" TEXT[],
ADD COLUMN     "bankNameReviewStatus" "FieldReviewStatus",
ADD COLUMN     "bankStatementCustomReason" TEXT,
ADD COLUMN     "bankStatementReviewReasons" TEXT[],
ADD COLUMN     "bankStatementReviewStatus" "FieldReviewStatus",
ADD COLUMN     "branchNameCustomReason" TEXT,
ADD COLUMN     "branchNameReviewReasons" TEXT[],
ADD COLUMN     "branchNameReviewStatus" "FieldReviewStatus",
ADD COLUMN     "resubmittedAt" TIMESTAMP(3),
ADD COLUMN     "reviewNotes" TEXT,
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewedBy" TEXT;

-- AlterTable
ALTER TABLE "business_details" ADD COLUMN     "businessRegCertCustomReason" TEXT,
ADD COLUMN     "businessRegCertReviewReasons" TEXT[],
ADD COLUMN     "businessRegCertReviewStatus" "FieldReviewStatus",
ADD COLUMN     "businessRegNumberCustomReason" TEXT,
ADD COLUMN     "businessRegNumberReviewReasons" TEXT[],
ADD COLUMN     "businessRegNumberReviewStatus" "FieldReviewStatus",
ADD COLUMN     "legalFormCustomReason" TEXT,
ADD COLUMN     "legalFormReviewReasons" TEXT[],
ADD COLUMN     "legalFormReviewStatus" "FieldReviewStatus",
ADD COLUMN     "legalNameCustomReason" TEXT,
ADD COLUMN     "legalNameReviewReasons" TEXT[],
ADD COLUMN     "legalNameReviewStatus" "FieldReviewStatus",
ADD COLUMN     "picFullNameCustomReason" TEXT,
ADD COLUMN     "picFullNameReviewReasons" TEXT[],
ADD COLUMN     "picFullNameReviewStatus" "FieldReviewStatus",
ADD COLUMN     "picNicBackCustomReason" TEXT,
ADD COLUMN     "picNicBackReviewReasons" TEXT[],
ADD COLUMN     "picNicBackReviewStatus" "FieldReviewStatus",
ADD COLUMN     "picNicFrontCustomReason" TEXT,
ADD COLUMN     "picNicFrontReviewReasons" TEXT[],
ADD COLUMN     "picNicFrontReviewStatus" "FieldReviewStatus",
ADD COLUMN     "picNicNumberCustomReason" TEXT,
ADD COLUMN     "picNicNumberReviewReasons" TEXT[],
ADD COLUMN     "picNicNumberReviewStatus" "FieldReviewStatus",
ADD COLUMN     "picPassportCustomReason" TEXT,
ADD COLUMN     "picPassportNumberCustomReason" TEXT,
ADD COLUMN     "picPassportNumberReviewReasons" TEXT[],
ADD COLUMN     "picPassportNumberReviewStatus" "FieldReviewStatus",
ADD COLUMN     "picPassportReviewReasons" TEXT[],
ADD COLUMN     "picPassportReviewStatus" "FieldReviewStatus",
ADD COLUMN     "resubmittedAt" TIMESTAMP(3),
ADD COLUMN     "reviewNotes" TEXT,
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewedBy" TEXT,
ADD COLUMN     "sellerFullNameCustomReason" TEXT,
ADD COLUMN     "sellerFullNameReviewReasons" TEXT[],
ADD COLUMN     "sellerFullNameReviewStatus" "FieldReviewStatus",
ADD COLUMN     "sellerNicBackCustomReason" TEXT,
ADD COLUMN     "sellerNicBackReviewReasons" TEXT[],
ADD COLUMN     "sellerNicBackReviewStatus" "FieldReviewStatus",
ADD COLUMN     "sellerNicFrontCustomReason" TEXT,
ADD COLUMN     "sellerNicFrontReviewReasons" TEXT[],
ADD COLUMN     "sellerNicFrontReviewStatus" "FieldReviewStatus",
ADD COLUMN     "sellerNicNumberCustomReason" TEXT,
ADD COLUMN     "sellerNicNumberReviewReasons" TEXT[],
ADD COLUMN     "sellerNicNumberReviewStatus" "FieldReviewStatus",
ADD COLUMN     "sellerPassportCustomReason" TEXT,
ADD COLUMN     "sellerPassportNumberCustomReason" TEXT,
ADD COLUMN     "sellerPassportNumberReviewReasons" TEXT[],
ADD COLUMN     "sellerPassportNumberReviewStatus" "FieldReviewStatus",
ADD COLUMN     "sellerPassportReviewReasons" TEXT[],
ADD COLUMN     "sellerPassportReviewStatus" "FieldReviewStatus";

-- AlterTable
ALTER TABLE "seller_accounts" ADD COLUMN     "registrationStatus" "RegistrationStatus" NOT NULL DEFAULT 'INCOMPLETE';

-- AlterTable
ALTER TABLE "stores" ADD COLUMN     "resubmittedAt" TIMESTAMP(3),
ADD COLUMN     "reviewNotes" TEXT,
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewedBy" TEXT,
ADD COLUMN     "storeNameCustomReason" TEXT,
ADD COLUMN     "storeNameEditedValue" TEXT,
ADD COLUMN     "storeNameReviewReasons" TEXT[],
ADD COLUMN     "storeNameReviewStatus" "FieldReviewStatus";

-- CreateTable
CREATE TABLE "admin_users" (
    "id" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "mobile" TEXT,
    "fullName" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "salt" TEXT NOT NULL,
    "role" "AdminRole" NOT NULL DEFAULT 'MODERATOR',
    "permissions" TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3),
    "lastPasswordChangeAt" TIMESTAMP(3),
    "passwordResetRequired" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,

    CONSTRAINT "admin_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seller_reviews" (
    "id" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "reviewType" "ReviewType" NOT NULL,
    "reviewAction" "ReviewAction" NOT NULL,
    "fieldDecisions" JSONB,
    "overallStatus" "ReviewStatus" NOT NULL,
    "adminNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seller_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "admin_users_adminId_key" ON "admin_users"("adminId");

-- CreateIndex
CREATE UNIQUE INDEX "admin_users_email_key" ON "admin_users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "admin_users_mobile_key" ON "admin_users"("mobile");

-- CreateIndex
CREATE INDEX "admin_users_email_idx" ON "admin_users"("email");

-- CreateIndex
CREATE INDEX "admin_users_role_idx" ON "admin_users"("role");

-- CreateIndex
CREATE INDEX "seller_reviews_sellerId_idx" ON "seller_reviews"("sellerId");

-- CreateIndex
CREATE INDEX "seller_reviews_adminId_idx" ON "seller_reviews"("adminId");

-- CreateIndex
CREATE INDEX "seller_reviews_reviewType_idx" ON "seller_reviews"("reviewType");

-- CreateIndex
CREATE INDEX "seller_reviews_createdAt_idx" ON "seller_reviews"("createdAt");

-- CreateIndex
CREATE INDEX "seller_accounts_registrationStatus_idx" ON "seller_accounts"("registrationStatus");

-- AddForeignKey
ALTER TABLE "seller_reviews" ADD CONSTRAINT "seller_reviews_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "seller_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_reviews" ADD CONSTRAINT "seller_reviews_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "admin_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
