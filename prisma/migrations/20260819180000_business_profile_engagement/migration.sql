-- CreateEnum
CREATE TYPE "BusinessGalleryMediaKind" AS ENUM ('IMAGE', 'VIDEO');

-- CreateEnum
CREATE TYPE "BusinessOfferingKind" AS ENUM ('SERVICE', 'FOOD');

-- CreateEnum
CREATE TYPE "BusinessReviewStatus" AS ENUM ('PUBLISHED', 'HIDDEN');

-- CreateEnum
CREATE TYPE "BusinessAnswerResponderKind" AS ENUM ('OWNER', 'PORTAL');

-- CreateEnum
CREATE TYPE "BusinessReportReason" AS ENUM ('INCORRECT_INFO', 'SPAM', 'FRAUD', 'INAPPROPRIATE', 'OTHER');

-- AlterTable
ALTER TABLE "business_gallery_images" ADD COLUMN "kind" "BusinessGalleryMediaKind" NOT NULL DEFAULT 'IMAGE';
ALTER TABLE "business_gallery_images" ADD COLUMN "thumbnailUrl" TEXT;

-- CreateTable
CREATE TABLE "business_offerings" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "iconKey" TEXT NOT NULL,
    "kind" "BusinessOfferingKind" NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "business_offerings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_offering_links" (
    "businessId" TEXT NOT NULL,
    "offeringId" TEXT NOT NULL,

    CONSTRAINT "business_offering_links_pkey" PRIMARY KEY ("businessId","offeringId")
);

-- CreateTable
CREATE TABLE "business_menu_images" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "business_menu_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_reviews" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "status" "BusinessReviewStatus" NOT NULL DEFAULT 'PUBLISHED',
    "helpfulCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "business_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_review_media" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "business_review_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_review_helpful" (
    "reviewId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "business_review_helpful_pkey" PRIMARY KEY ("reviewId","userId")
);

-- CreateTable
CREATE TABLE "business_questions" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "business_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_answers" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "responderKind" "BusinessAnswerResponderKind" NOT NULL,
    "responderUserId" TEXT,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "business_answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_reports" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "reporterUserId" TEXT NOT NULL,
    "reason" "BusinessReportReason" NOT NULL,
    "details" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "business_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "business_offerings_code_key" ON "business_offerings"("code");

-- CreateIndex
CREATE INDEX "business_offerings_kind_isActive_sortOrder_idx" ON "business_offerings"("kind", "isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "business_menu_images_businessId_sortOrder_idx" ON "business_menu_images"("businessId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "business_reviews_businessId_userId_key" ON "business_reviews"("businessId", "userId");

-- CreateIndex
CREATE INDEX "business_reviews_businessId_status_createdAt_idx" ON "business_reviews"("businessId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "business_review_media_reviewId_idx" ON "business_review_media"("reviewId");

-- CreateIndex
CREATE INDEX "business_review_helpful_userId_idx" ON "business_review_helpful"("userId");

-- CreateIndex
CREATE INDEX "business_questions_businessId_createdAt_idx" ON "business_questions"("businessId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "business_answers_questionId_key" ON "business_answers"("questionId");

-- CreateIndex
CREATE UNIQUE INDEX "business_reports_businessId_reporterUserId_key" ON "business_reports"("businessId", "reporterUserId");

-- CreateIndex
CREATE INDEX "business_reports_businessId_createdAt_idx" ON "business_reports"("businessId", "createdAt");

-- AddForeignKey
ALTER TABLE "business_offering_links" ADD CONSTRAINT "business_offering_links_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_offering_links" ADD CONSTRAINT "business_offering_links_offeringId_fkey" FOREIGN KEY ("offeringId") REFERENCES "business_offerings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_menu_images" ADD CONSTRAINT "business_menu_images_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_reviews" ADD CONSTRAINT "business_reviews_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_reviews" ADD CONSTRAINT "business_reviews_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_review_media" ADD CONSTRAINT "business_review_media_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "business_reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_review_helpful" ADD CONSTRAINT "business_review_helpful_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "business_reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_review_helpful" ADD CONSTRAINT "business_review_helpful_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_questions" ADD CONSTRAINT "business_questions_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_questions" ADD CONSTRAINT "business_questions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_answers" ADD CONSTRAINT "business_answers_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "business_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_answers" ADD CONSTRAINT "business_answers_responderUserId_fkey" FOREIGN KEY ("responderUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_reports" ADD CONSTRAINT "business_reports_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_reports" ADD CONSTRAINT "business_reports_reporterUserId_fkey" FOREIGN KEY ("reporterUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
