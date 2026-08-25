-- AlterEnum
ALTER TYPE "BusinessContactChannelKind" ADD VALUE 'EMAIL';

-- AlterTable
ALTER TABLE "businesses" DROP COLUMN "email";
