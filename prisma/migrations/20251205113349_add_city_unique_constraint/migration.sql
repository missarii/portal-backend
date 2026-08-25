/*
  Warnings:

  - A unique constraint covering the columns `[districtId,name]` on the table `cities` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "cities_districtId_name_key" ON "cities"("districtId", "name");
