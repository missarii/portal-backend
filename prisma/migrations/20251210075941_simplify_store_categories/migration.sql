/*
  Warnings:

  - You are about to drop the `store_categories` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "store_categories" DROP CONSTRAINT "store_categories_categoryId_fkey";

-- DropForeignKey
ALTER TABLE "store_categories" DROP CONSTRAINT "store_categories_storeId_fkey";

-- AlterTable
ALTER TABLE "stores" ADD COLUMN     "categoryIds" TEXT[];

-- DropTable
DROP TABLE "store_categories";
