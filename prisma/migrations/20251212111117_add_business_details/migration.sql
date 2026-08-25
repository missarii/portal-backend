-- CreateEnum
CREATE TYPE "BusinessType" AS ENUM ('LOCAL_SELLER', 'COMPANY');

-- CreateEnum
CREATE TYPE "IdType" AS ENUM ('NIC', 'PASSPORT');

-- CreateEnum
CREATE TYPE "BusinessDetailsStatus" AS ENUM ('ACTIVE', 'DISABLED', 'PENDING', 'APPROVED', 'REJECTED');

-- AlterEnum
ALTER TYPE "SellerOtpPurpose" ADD VALUE 'WHATSAPP_VERIFY';

-- CreateTable
CREATE TABLE "business_details" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "businessType" "BusinessType",
    "sellerFullName" TEXT,
    "sellerIdType" "IdType",
    "sellerNicNumber" TEXT,
    "sellerPassportNumber" TEXT,
    "sellerNicFrontUrl" TEXT,
    "sellerNicBackUrl" TEXT,
    "sellerPassportUrl" TEXT,
    "sellerWhatsappNumber" TEXT,
    "sellerWhatsappVerified" BOOLEAN NOT NULL DEFAULT false,
    "legalName" TEXT,
    "legalForm" TEXT,
    "businessRegistrationNumber" TEXT,
    "businessRegistrationCertUrl" TEXT,
    "picFullName" TEXT,
    "picIdType" "IdType",
    "picNicNumber" TEXT,
    "picPassportNumber" TEXT,
    "picNicFrontUrl" TEXT,
    "picNicBackUrl" TEXT,
    "picPassportUrl" TEXT,
    "businessWhatsappNumber" TEXT,
    "businessWhatsappVerified" BOOLEAN NOT NULL DEFAULT false,
    "status" "BusinessDetailsStatus" NOT NULL DEFAULT 'DISABLED',
    "adminCommands" JSONB,
    "sellerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),

    CONSTRAINT "business_details_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "business_details_partnerId_key" ON "business_details"("partnerId");

-- CreateIndex
CREATE UNIQUE INDEX "business_details_storeId_key" ON "business_details"("storeId");

-- CreateIndex
CREATE UNIQUE INDEX "business_details_sellerId_key" ON "business_details"("sellerId");

-- CreateIndex
CREATE INDEX "business_details_partnerId_idx" ON "business_details"("partnerId");

-- CreateIndex
CREATE INDEX "business_details_storeId_idx" ON "business_details"("storeId");

-- CreateIndex
CREATE INDEX "business_details_status_idx" ON "business_details"("status");

-- CreateIndex
CREATE INDEX "business_details_sellerNicNumber_idx" ON "business_details"("sellerNicNumber");

-- CreateIndex
CREATE INDEX "business_details_sellerPassportNumber_idx" ON "business_details"("sellerPassportNumber");

-- CreateIndex
CREATE INDEX "business_details_businessRegistrationNumber_idx" ON "business_details"("businessRegistrationNumber");

-- AddForeignKey
ALTER TABLE "business_details" ADD CONSTRAINT "business_details_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "seller_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
