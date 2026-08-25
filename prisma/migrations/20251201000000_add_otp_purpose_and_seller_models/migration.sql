-- CreateEnum
CREATE TYPE "OtpPurpose" AS ENUM ('SIGNUP', 'LOGIN', 'PASSWORD_RESET', 'EMAIL_VERIFY', 'EMAIL_CHANGE', 'MOBILE_CHANGE', 'WHATSAPP_CHANGE', 'PASSWORD_CHANGE');

-- CreateEnum
CREATE TYPE "SellerStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'DELETED', 'PENDING_VERIFICATION');

-- CreateEnum
CREATE TYPE "SellerAuthMethod" AS ENUM ('PASSWORD', 'GOOGLE', 'FACEBOOK');

-- CreateEnum
CREATE TYPE "SellerOtpPurpose" AS ENUM ('SIGNUP', 'LOGIN', 'PASSWORD_RESET', 'EMAIL_CHANGE', 'MOBILE_CHANGE', 'TWO_FACTOR');

-- CreateEnum
CREATE TYPE "VerificationType" AS ENUM ('EMAIL_OTP', 'SMS_OTP', 'PASSWORD', 'BIOMETRIC', 'TWO_FACTOR', 'GOOGLE_AUTH', 'FACEBOOK_AUTH');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('SUCCESS', 'FAILED', 'PENDING', 'EXPIRED');

-- AlterTable: Add purpose column to otps table
ALTER TABLE "otps" ADD COLUMN IF NOT EXISTS "purpose" "OtpPurpose" NOT NULL DEFAULT 'SIGNUP';

-- CreateIndex: Add index on otps for purpose-based lookups
CREATE INDEX IF NOT EXISTS "otps_mobile_purpose_verified_idx" ON "otps"("mobile", "purpose", "verified");

-- AlterTable: Rename pending change columns on users (if using snake_case)
-- Note: These may already exist with camelCase from db push
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "pendingEmail" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "pendingEmailChangeExpiresAt" TIMESTAMP(3);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "pendingMobile" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "pendingMobileChangeExpiresAt" TIMESTAMP(3);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "pendingWhatsapp" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "pendingWhatsappChangeExpiresAt" TIMESTAMP(3);

-- Drop old snake_case columns if they exist (from previous migrations)
ALTER TABLE "users" DROP COLUMN IF EXISTS "pending_email";
ALTER TABLE "users" DROP COLUMN IF EXISTS "pending_email_change_expires_at";
ALTER TABLE "users" DROP COLUMN IF EXISTS "pending_mobile";
ALTER TABLE "users" DROP COLUMN IF EXISTS "pending_mobile_change_expires_at";
ALTER TABLE "users" DROP COLUMN IF EXISTS "pending_whatsapp";
ALTER TABLE "users" DROP COLUMN IF EXISTS "pending_whatsapp_change_expires_at";

-- CreateTable: seller_accounts
CREATE TABLE IF NOT EXISTS "seller_accounts" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "mobileVerified" BOOLEAN NOT NULL DEFAULT false,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "passwordHash" TEXT NOT NULL,
    "salt" TEXT NOT NULL,
    "isRegistrationComplete" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLoginAt" TIMESTAMP(3),
    "status" "SellerStatus" NOT NULL DEFAULT 'ACTIVE',
    "authMethod" "SellerAuthMethod" NOT NULL DEFAULT 'PASSWORD',
    "socialLoginId" TEXT,
    "termsAccepted" BOOLEAN NOT NULL DEFAULT false,
    "termsAcceptedAt" TIMESTAMP(3),
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Colombo',
    "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "lastPasswordChangeAt" TIMESTAMP(3),
    "passwordResetRequired" BOOLEAN NOT NULL DEFAULT false,
    "pendingEmail" TEXT,
    "pendingEmailChangeExpiresAt" TIMESTAMP(3),
    "pendingMobile" TEXT,
    "pendingMobileChangeExpiresAt" TIMESTAMP(3),

    CONSTRAINT "seller_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable: seller_otps
CREATE TABLE IF NOT EXISTS "seller_otps" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "purpose" "SellerOtpPurpose" NOT NULL DEFAULT 'SIGNUP',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sellerId" TEXT,

    CONSTRAINT "seller_otps_pkey" PRIMARY KEY ("id")
);

-- CreateTable: seller_verifications
CREATE TABLE IF NOT EXISTS "seller_verifications" (
    "id" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "verificationType" "VerificationType" NOT NULL,
    "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'PENDING',
    "ipAddress" TEXT,
    "deviceInfo" JSONB,
    "attemptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "failureReason" TEXT,
    "isSuspiciousIp" BOOLEAN NOT NULL DEFAULT false,
    "geoLocation" JSONB,

    CONSTRAINT "seller_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: seller_accounts unique indexes
CREATE UNIQUE INDEX IF NOT EXISTS "seller_accounts_partnerId_key" ON "seller_accounts"("partnerId");
CREATE UNIQUE INDEX IF NOT EXISTS "seller_accounts_email_key" ON "seller_accounts"("email");
CREATE UNIQUE INDEX IF NOT EXISTS "seller_accounts_mobile_key" ON "seller_accounts"("mobile");

-- CreateIndex: seller_otps index
CREATE INDEX IF NOT EXISTS "seller_otps_identifier_verified_idx" ON "seller_otps"("identifier", "verified");

-- CreateIndex: seller_verifications index
CREATE INDEX IF NOT EXISTS "seller_verifications_sellerId_verificationType_idx" ON "seller_verifications"("sellerId", "verificationType");

-- AddForeignKey: seller_otps to seller_accounts
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'seller_otps_sellerId_fkey'
    ) THEN
        ALTER TABLE "seller_otps" ADD CONSTRAINT "seller_otps_sellerId_fkey" 
        FOREIGN KEY ("sellerId") REFERENCES "seller_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

-- AddForeignKey: seller_verifications to seller_accounts
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'seller_verifications_sellerId_fkey'
    ) THEN
        ALTER TABLE "seller_verifications" ADD CONSTRAINT "seller_verifications_sellerId_fkey" 
        FOREIGN KEY ("sellerId") REFERENCES "seller_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
