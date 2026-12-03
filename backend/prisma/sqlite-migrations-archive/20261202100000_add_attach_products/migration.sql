ALTER TABLE "Product"
ADD COLUMN "priceEntered" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "Product"
ADD COLUMN "productType" TEXT NOT NULL DEFAULT 'MAIN';

CREATE TABLE "ProductAttachment" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "mainProductId" INTEGER NOT NULL,
    "attachProductId" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "quantity" REAL NOT NULL DEFAULT 1,
    "includeTechnicalContent" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ProductAttachment_mainProductId_fkey" FOREIGN KEY ("mainProductId") REFERENCES "Product" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ProductAttachment_attachProductId_fkey" FOREIGN KEY ("attachProductId") REFERENCES "Product" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ProductAttachment_mainProductId_attachProductId_key"
ON "ProductAttachment"("mainProductId", "attachProductId");

CREATE INDEX "ProductAttachment_mainProductId_sortOrder_idx"
ON "ProductAttachment"("mainProductId", "sortOrder");

CREATE INDEX "ProductAttachment_attachProductId_idx"
ON "ProductAttachment"("attachProductId");

CREATE TABLE "QuotationItemAttachment" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "quotationItemId" INTEGER NOT NULL,
    "sourceProductId" INTEGER,
    "productName" TEXT NOT NULL,
    "model" TEXT,
    "categoryName" TEXT,
    "description" TEXT,
    "machineImage" TEXT,
    "specifications" TEXT,
    "includedItems" TEXT,
    "technicalContentBlocks" TEXT,
    "quantity" REAL NOT NULL DEFAULT 1,
    "unit" TEXT,
    "unitPrice" REAL,
    "amount" REAL NOT NULL DEFAULT 0,
    "includeTechnicalContent" BOOLEAN NOT NULL DEFAULT true,
    "chargeSeparately" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "QuotationItemAttachment_quotationItemId_fkey" FOREIGN KEY ("quotationItemId") REFERENCES "QuotationItem" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "QuotationItemAttachment_sourceProductId_fkey" FOREIGN KEY ("sourceProductId") REFERENCES "Product" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "QuotationItemAttachment_quotationItemId_sortOrder_idx"
ON "QuotationItemAttachment"("quotationItemId", "sortOrder");

CREATE INDEX "QuotationItemAttachment_sourceProductId_idx"
ON "QuotationItemAttachment"("sourceProductId");

ALTER TABLE "QuotationAdditionalItem"
ADD COLUMN "isAttachment" BOOLEAN NOT NULL DEFAULT false;
