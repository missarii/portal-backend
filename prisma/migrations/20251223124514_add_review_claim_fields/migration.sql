-- AlterTable
ALTER TABLE "seller_accounts" ADD COLUMN     "claimedAt" TIMESTAMP(3),
ADD COLUMN     "claimedBy" TEXT,
ADD COLUMN     "claimedByName" TEXT;
