-- Add RejectionReasonSection enum and rejection_reasons table
CREATE TYPE "RejectionReasonSection" AS ENUM ('STORE', 'BUSINESS_DETAILS', 'BANK_DETAILS');

CREATE TABLE "rejection_reasons" (
  "id" TEXT PRIMARY KEY,
  "section" "RejectionReasonSection" NOT NULL,
  "fieldName" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "createdByAdminId" TEXT
);

CREATE UNIQUE INDEX "rejection_reasons_section_field_code_unique" ON "rejection_reasons"("section","fieldName","code");
CREATE INDEX "rejection_reasons_section_idx" ON "rejection_reasons"("section");
CREATE INDEX "rejection_reasons_fieldName_idx" ON "rejection_reasons"("fieldName");
