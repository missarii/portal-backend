-- CreateEnum
CREATE TYPE "AddressDetailsStatus" AS ENUM ('ACTIVE', 'DISABLED', 'PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "seller_address_details" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "businessContactName" TEXT,
    "businessContactNumber" TEXT,
    "businessAddressLine1" TEXT,
    "businessAddressLine2" TEXT,
    "businessCountryId" TEXT,
    "businessProvinceId" TEXT,
    "businessDistrictId" TEXT,
    "businessCityId" TEXT,
    "isWarehouseSameAsBusiness" BOOLEAN NOT NULL DEFAULT false,
    "warehouseContactName" TEXT,
    "warehouseContactNumber" TEXT,
    "warehouseAddressLine1" TEXT,
    "warehouseAddressLine2" TEXT,
    "warehouseCountryId" TEXT,
    "warehouseProvinceId" TEXT,
    "warehouseDistrictId" TEXT,
    "warehouseCityId" TEXT,
    "isReturnSameAsBusiness" BOOLEAN NOT NULL DEFAULT false,
    "returnContactName" TEXT,
    "returnContactNumber" TEXT,
    "returnAddressLine1" TEXT,
    "returnAddressLine2" TEXT,
    "returnCountryId" TEXT,
    "returnProvinceId" TEXT,
    "returnDistrictId" TEXT,
    "returnCityId" TEXT,
    "status" "AddressDetailsStatus" NOT NULL DEFAULT 'DISABLED',
    "adminCommands" JSONB,
    "sellerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),

    CONSTRAINT "seller_address_details_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "seller_address_details_partnerId_key" ON "seller_address_details"("partnerId");

-- CreateIndex
CREATE UNIQUE INDEX "seller_address_details_storeId_key" ON "seller_address_details"("storeId");

-- CreateIndex
CREATE UNIQUE INDEX "seller_address_details_sellerId_key" ON "seller_address_details"("sellerId");

-- CreateIndex
CREATE INDEX "seller_address_details_partnerId_idx" ON "seller_address_details"("partnerId");

-- CreateIndex
CREATE INDEX "seller_address_details_storeId_idx" ON "seller_address_details"("storeId");

-- CreateIndex
CREATE INDEX "seller_address_details_status_idx" ON "seller_address_details"("status");

-- CreateIndex
CREATE INDEX "seller_address_details_businessCountryId_idx" ON "seller_address_details"("businessCountryId");

-- CreateIndex
CREATE INDEX "seller_address_details_businessProvinceId_idx" ON "seller_address_details"("businessProvinceId");

-- CreateIndex
CREATE INDEX "seller_address_details_businessDistrictId_idx" ON "seller_address_details"("businessDistrictId");

-- CreateIndex
CREATE INDEX "seller_address_details_businessCityId_idx" ON "seller_address_details"("businessCityId");

-- AddForeignKey
ALTER TABLE "seller_address_details" ADD CONSTRAINT "seller_address_details_businessCountryId_fkey" FOREIGN KEY ("businessCountryId") REFERENCES "countries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_address_details" ADD CONSTRAINT "seller_address_details_businessProvinceId_fkey" FOREIGN KEY ("businessProvinceId") REFERENCES "provinces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_address_details" ADD CONSTRAINT "seller_address_details_businessDistrictId_fkey" FOREIGN KEY ("businessDistrictId") REFERENCES "districts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_address_details" ADD CONSTRAINT "seller_address_details_businessCityId_fkey" FOREIGN KEY ("businessCityId") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_address_details" ADD CONSTRAINT "seller_address_details_warehouseCountryId_fkey" FOREIGN KEY ("warehouseCountryId") REFERENCES "countries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_address_details" ADD CONSTRAINT "seller_address_details_warehouseProvinceId_fkey" FOREIGN KEY ("warehouseProvinceId") REFERENCES "provinces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_address_details" ADD CONSTRAINT "seller_address_details_warehouseDistrictId_fkey" FOREIGN KEY ("warehouseDistrictId") REFERENCES "districts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_address_details" ADD CONSTRAINT "seller_address_details_warehouseCityId_fkey" FOREIGN KEY ("warehouseCityId") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_address_details" ADD CONSTRAINT "seller_address_details_returnCountryId_fkey" FOREIGN KEY ("returnCountryId") REFERENCES "countries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_address_details" ADD CONSTRAINT "seller_address_details_returnProvinceId_fkey" FOREIGN KEY ("returnProvinceId") REFERENCES "provinces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_address_details" ADD CONSTRAINT "seller_address_details_returnDistrictId_fkey" FOREIGN KEY ("returnDistrictId") REFERENCES "districts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_address_details" ADD CONSTRAINT "seller_address_details_returnCityId_fkey" FOREIGN KEY ("returnCityId") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_address_details" ADD CONSTRAINT "seller_address_details_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "seller_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
