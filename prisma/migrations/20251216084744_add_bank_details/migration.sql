-- CreateEnum
CREATE TYPE "BankDetailsStatus" AS ENUM ('ACTIVE', 'DISABLED', 'PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "bank_details" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "accountHolderName" TEXT,
    "accountNumber" TEXT,
    "bankId" TEXT,
    "branchId" TEXT,
    "bankStatementUrl" TEXT,
    "status" "BankDetailsStatus" NOT NULL DEFAULT 'DISABLED',
    "adminCommands" JSONB,
    "sellerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),

    CONSTRAINT "bank_details_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bank_details_partnerId_key" ON "bank_details"("partnerId");

-- CreateIndex
CREATE UNIQUE INDEX "bank_details_storeId_key" ON "bank_details"("storeId");

-- CreateIndex
CREATE UNIQUE INDEX "bank_details_accountNumber_key" ON "bank_details"("accountNumber");

-- CreateIndex
CREATE UNIQUE INDEX "bank_details_sellerId_key" ON "bank_details"("sellerId");

-- CreateIndex
CREATE INDEX "bank_details_partnerId_idx" ON "bank_details"("partnerId");

-- CreateIndex
CREATE INDEX "bank_details_storeId_idx" ON "bank_details"("storeId");

-- CreateIndex
CREATE INDEX "bank_details_status_idx" ON "bank_details"("status");

-- CreateIndex
CREATE INDEX "bank_details_bankId_idx" ON "bank_details"("bankId");

-- CreateIndex
CREATE INDEX "bank_details_branchId_idx" ON "bank_details"("branchId");

-- CreateIndex
CREATE INDEX "bank_details_accountNumber_idx" ON "bank_details"("accountNumber");

-- AddForeignKey
ALTER TABLE "bank_details" ADD CONSTRAINT "bank_details_bankId_fkey" FOREIGN KEY ("bankId") REFERENCES "banks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_details" ADD CONSTRAINT "bank_details_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_details" ADD CONSTRAINT "bank_details_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "seller_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
