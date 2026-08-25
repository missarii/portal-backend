-- CreateEnum
CREATE TYPE "BusinessLanguage" AS ENUM ('SINHALA', 'TAMIL', 'ENGLISH');

-- AlterTable
ALTER TABLE "businesses" ADD COLUMN "languages" "BusinessLanguage"[] NOT NULL DEFAULT ARRAY[]::"BusinessLanguage"[];

-- Recreate employee-range enum to match the Business Information form
CREATE TYPE "BusinessEmployeeRange_new" AS ENUM ('R_1_5', 'R_6_10', 'R_11_25', 'R_26_50', 'R_51_100', 'R_100_PLUS');

ALTER TABLE "businesses"
  ALTER COLUMN "employeeRange" TYPE "BusinessEmployeeRange_new"
  USING (
    CASE "employeeRange"::text
      WHEN 'R_11_20' THEN 'R_11_25'
      WHEN 'R_21_50' THEN 'R_26_50'
      WHEN 'R_50_100' THEN 'R_51_100'
      ELSE "employeeRange"::text
    END
  )::"BusinessEmployeeRange_new";

DROP TYPE "BusinessEmployeeRange";
ALTER TYPE "BusinessEmployeeRange_new" RENAME TO "BusinessEmployeeRange";
