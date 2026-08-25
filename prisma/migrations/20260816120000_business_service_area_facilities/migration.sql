-- CreateEnum
CREATE TYPE "BusinessServiceAreaLevel" AS ENUM ('PROVINCE', 'DISTRICT', 'CITY');

-- CreateTable
CREATE TABLE "business_service_areas" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "level" "BusinessServiceAreaLevel" NOT NULL,
    "locationId" TEXT NOT NULL,

    CONSTRAINT "business_service_areas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_facilities" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "iconKey" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "business_facilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_facility_links" (
    "businessId" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,

    CONSTRAINT "business_facility_links_pkey" PRIMARY KEY ("businessId","facilityId")
);

-- CreateIndex
CREATE INDEX "business_service_areas_businessId_idx" ON "business_service_areas"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "business_service_areas_businessId_level_locationId_key" ON "business_service_areas"("businessId", "level", "locationId");

-- CreateIndex
CREATE UNIQUE INDEX "business_facilities_code_key" ON "business_facilities"("code");

-- CreateIndex
CREATE INDEX "business_facilities_isActive_sortOrder_idx" ON "business_facilities"("isActive", "sortOrder");

-- AddForeignKey
ALTER TABLE "business_service_areas" ADD CONSTRAINT "business_service_areas_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_facility_links" ADD CONSTRAINT "business_facility_links_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_facility_links" ADD CONSTRAINT "business_facility_links_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "business_facilities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
