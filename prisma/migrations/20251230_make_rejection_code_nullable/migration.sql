-- Migration: Make `code` column nullable in rejection_reasons

BEGIN;

ALTER TABLE rejection_reasons ALTER COLUMN code DROP NOT NULL;

COMMIT;