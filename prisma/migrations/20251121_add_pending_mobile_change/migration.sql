-- Migration: add pending mobile change columns to users

ALTER TABLE "users"
ADD COLUMN IF NOT EXISTS "pending_mobile" TEXT;

ALTER TABLE "users"
ADD COLUMN IF NOT EXISTS "pending_mobile_change_expires_at" TIMESTAMP WITH TIME ZONE;
