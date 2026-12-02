CREATE TABLE "Salesperson" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE UNIQUE INDEX "Salesperson_mobile_key" ON "Salesperson"("mobile");

ALTER TABLE "Quotation" ADD COLUMN "salespersonId" INTEGER REFERENCES "Salesperson"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Quotation_salespersonId_idx" ON "Quotation"("salespersonId");