-- CreateTable: Countries
CREATE TABLE "countries" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "iso3" TEXT,
    "numericCode" TEXT,
    "name" TEXT NOT NULL,
    "officialName" TEXT,
    "capital" TEXT,
    "currency" TEXT,
    "currencyName" TEXT,
    "currencySymbol" TEXT,
    "phoneCode" TEXT,
    "region" TEXT,
    "subregion" TEXT,
    "flagEmoji" TEXT,
    "flagUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "countries_pkey" PRIMARY KEY ("id")
);

-- CreateTable: Provinces
CREATE TABLE "provinces" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameLocal" TEXT,
    "nameTamil" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "countryId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "provinces_pkey" PRIMARY KEY ("id")
);

-- CreateTable: Districts
CREATE TABLE "districts" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameLocal" TEXT,
    "nameTamil" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "provinceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "districts_pkey" PRIMARY KEY ("id")
);

-- CreateTable: Cities
CREATE TABLE "cities" (
    "id" TEXT NOT NULL,
    "code" TEXT,
    "name" TEXT NOT NULL,
    "nameLocal" TEXT,
    "nameTamil" TEXT,
    "postalCode" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "districtId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: Countries
CREATE UNIQUE INDEX "countries_code_key" ON "countries"("code");
CREATE UNIQUE INDEX "countries_iso3_key" ON "countries"("iso3");
CREATE INDEX "countries_code_idx" ON "countries"("code");
CREATE INDEX "countries_name_idx" ON "countries"("name");

-- CreateIndex: Provinces
CREATE INDEX "provinces_countryId_idx" ON "provinces"("countryId");
CREATE INDEX "provinces_code_idx" ON "provinces"("code");
CREATE INDEX "provinces_name_idx" ON "provinces"("name");
CREATE UNIQUE INDEX "provinces_countryId_code_key" ON "provinces"("countryId", "code");

-- CreateIndex: Districts
CREATE INDEX "districts_provinceId_idx" ON "districts"("provinceId");
CREATE INDEX "districts_code_idx" ON "districts"("code");
CREATE INDEX "districts_name_idx" ON "districts"("name");
CREATE UNIQUE INDEX "districts_provinceId_code_key" ON "districts"("provinceId", "code");

-- CreateIndex: Cities
CREATE INDEX "cities_districtId_idx" ON "cities"("districtId");
CREATE INDEX "cities_name_idx" ON "cities"("name");
CREATE INDEX "cities_postalCode_idx" ON "cities"("postalCode");

-- AddForeignKey: Provinces -> Countries
ALTER TABLE "provinces" ADD CONSTRAINT "provinces_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "countries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey: Districts -> Provinces
ALTER TABLE "districts" ADD CONSTRAINT "districts_provinceId_fkey" FOREIGN KEY ("provinceId") REFERENCES "provinces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey: Cities -> Districts
ALTER TABLE "cities" ADD CONSTRAINT "cities_districtId_fkey" FOREIGN KEY ("districtId") REFERENCES "districts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
