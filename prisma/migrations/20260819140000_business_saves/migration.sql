-- CreateTable
CREATE TABLE "business_saves" (
    "userId" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "business_saves_pkey" PRIMARY KEY ("userId","businessId")
);

-- CreateIndex
CREATE INDEX "business_saves_userId_createdAt_idx" ON "business_saves"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "business_saves_businessId_idx" ON "business_saves"("businessId");

-- AddForeignKey
ALTER TABLE "business_saves" ADD CONSTRAINT "business_saves_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_saves" ADD CONSTRAINT "business_saves_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
