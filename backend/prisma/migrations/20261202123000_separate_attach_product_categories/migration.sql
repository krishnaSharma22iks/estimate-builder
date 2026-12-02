CREATE TABLE "AttachProductCategory" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "modelNumber" TEXT,
    "description" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX "AttachProductCategory_name_key"
ON "AttachProductCategory"("name");

ALTER TABLE "Product"
ADD COLUMN "attachProductCategoryId" INTEGER
REFERENCES "AttachProductCategory"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "Product_attachProductCategoryId_idx"
ON "Product"("attachProductCategoryId");

INSERT INTO "AttachProductCategory" (
    "name",
    "modelNumber",
    "description",
    "createdAt",
    "updatedAt"
)
SELECT DISTINCT
    category."name",
    NULL,
    category."description",
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "Product" AS product
JOIN "ProductCategory" AS category
    ON category."id" = product."categoryId"
WHERE product."productType" = 'ATTACH';

INSERT INTO "AttachProductCategory" (
    "name",
    "modelNumber",
    "description",
    "createdAt",
    "updatedAt"
)
SELECT
    'Uncategorized Attach Product',
    NULL,
    NULL,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
WHERE EXISTS (
    SELECT 1
    FROM "Product"
    WHERE "productType" = 'ATTACH'
      AND "categoryId" IS NULL
)
AND NOT EXISTS (
    SELECT 1
    FROM "AttachProductCategory"
    WHERE "name" = 'Uncategorized Attach Product'
);

UPDATE "Product"
SET "attachProductCategoryId" = (
    SELECT attachCategory."id"
    FROM "ProductCategory" AS oldCategory
    JOIN "AttachProductCategory" AS attachCategory
        ON attachCategory."name" = oldCategory."name"
    WHERE oldCategory."id" = "Product"."categoryId"
)
WHERE "productType" = 'ATTACH'
  AND "categoryId" IS NOT NULL;

UPDATE "Product"
SET "attachProductCategoryId" = (
    SELECT "id"
    FROM "AttachProductCategory"
    WHERE "name" = 'Uncategorized Attach Product'
)
WHERE "productType" = 'ATTACH'
  AND "attachProductCategoryId" IS NULL;

UPDATE "Product"
SET "categoryId" = NULL
WHERE "productType" = 'ATTACH';
