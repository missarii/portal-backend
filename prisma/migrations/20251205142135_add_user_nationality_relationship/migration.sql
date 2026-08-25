/*
  Warnings:

  - You are about to drop the column `nationality` on the `users` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "users" DROP COLUMN "nationality",
ADD COLUMN     "nationalityId" TEXT;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_nationalityId_fkey" FOREIGN KEY ("nationalityId") REFERENCES "countries"("id") ON DELETE SET NULL ON UPDATE CASCADE;
