CREATE TABLE "ClientMachine" (
  "id" SERIAL NOT NULL,
  "customerId" INTEGER NOT NULL,
  "productId" INTEGER,
  "categoryId" INTEGER,
  "categoryName" TEXT NOT NULL,
  "machineName" TEXT NOT NULL,
  "model" TEXT,
  "quantity" DOUBLE PRECISION NOT NULL DEFAULT 1,
  "quotedPrice" DOUBLE PRECISION,
  "notes" TEXT,
  "details" TEXT,
  "isManual" BOOLEAN NOT NULL DEFAULT false,
  "createdById" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ClientMachine_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "ClientMachine"
  ADD CONSTRAINT "ClientMachine_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id")
  ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "ClientMachine_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "Product"("id")
  ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "ClientMachine_categoryId_fkey"
  FOREIGN KEY ("categoryId") REFERENCES "ProductCategory"("id")
  ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "ClientMachine_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "ClientMachine_customerId_createdAt_idx"
  ON "ClientMachine"("customerId", "createdAt");
CREATE INDEX "ClientMachine_productId_idx" ON "ClientMachine"("productId");
CREATE INDEX "ClientMachine_categoryId_idx" ON "ClientMachine"("categoryId");
CREATE INDEX "ClientMachine_categoryName_idx" ON "ClientMachine"("categoryName");
CREATE INDEX "ClientMachine_machineName_idx" ON "ClientMachine"("machineName");
