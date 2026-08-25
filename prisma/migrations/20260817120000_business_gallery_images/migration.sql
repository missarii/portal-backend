-- CreateTable
CREATE TABLE "business_gallery_images" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "uploadedByUserId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "business_gallery_images_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "business_gallery_images_businessId_createdAt_idx" ON "business_gallery_images"("businessId", "createdAt");

-- CreateIndex
CREATE INDEX "business_gallery_images_businessId_uploadedByUserId_idx" ON "business_gallery_images"("businessId", "uploadedByUserId");

-- AddForeignKey
ALTER TABLE "business_gallery_images" ADD CONSTRAINT "business_gallery_images_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_gallery_images" ADD CONSTRAINT "business_gallery_images_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
