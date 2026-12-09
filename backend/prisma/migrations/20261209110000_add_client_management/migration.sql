ALTER TABLE "Customer"
  ADD COLUMN "city" TEXT,
  ADD COLUMN "state" TEXT,
  ADD COLUMN "country" TEXT,
  ADD COLUMN "industry" TEXT,
  ADD COLUMN "notes" TEXT,
  ADD COLUMN "createdByUserId" INTEGER;

ALTER TABLE "Customer"
  ADD CONSTRAINT "Customer_createdByUserId_fkey"
  FOREIGN KEY ("createdByUserId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Customer_createdByUserId_idx" ON "Customer"("createdByUserId");

ALTER TABLE "Quotation"
  ADD COLUMN "salesStatus" TEXT NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "statusUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "statusNote" TEXT,
  ADD COLUMN "statusUpdatedByUserId" INTEGER;

UPDATE "Quotation" SET "statusUpdatedAt" = "updatedAt";

ALTER TABLE "Quotation"
  ADD CONSTRAINT "Quotation_statusUpdatedByUserId_fkey"
  FOREIGN KEY ("statusUpdatedByUserId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Quotation_salesStatus_date_idx" ON "Quotation"("salesStatus", "date");
CREATE INDEX "Quotation_statusUpdatedByUserId_idx" ON "Quotation"("statusUpdatedByUserId");

CREATE TABLE "ExternalEstimate" (
  "id" SERIAL NOT NULL,
  "customerId" INTEGER NOT NULL,
  "estimateNumber" TEXT,
  "estimateDate" TIMESTAMP(3),
  "notes" TEXT,
  "originalName" TEXT NOT NULL,
  "storedName" TEXT NOT NULL,
  "filePath" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "fileSize" INTEGER NOT NULL,
  "salesStatus" TEXT NOT NULL DEFAULT 'PENDING',
  "statusUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "statusNote" TEXT,
  "uploadedById" INTEGER NOT NULL,
  "statusUpdatedById" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ExternalEstimate_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "ExternalEstimate"
  ADD CONSTRAINT "ExternalEstimate_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id")
  ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "ExternalEstimate_uploadedById_fkey"
  FOREIGN KEY ("uploadedById") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "ExternalEstimate_statusUpdatedById_fkey"
  FOREIGN KEY ("statusUpdatedById") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "ExternalEstimate_customerId_estimateDate_idx"
  ON "ExternalEstimate"("customerId", "estimateDate");
CREATE INDEX "ExternalEstimate_customerId_salesStatus_idx"
  ON "ExternalEstimate"("customerId", "salesStatus");
CREATE INDEX "ExternalEstimate_uploadedById_idx"
  ON "ExternalEstimate"("uploadedById");
