-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Product" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "unit" TEXT,
    "price" REAL NOT NULL DEFAULT 0,
    "categoryId" INTEGER,
    "model" TEXT,
    "effectiveWidth" TEXT,
    "effectiveLength" TEXT,
    "plateThickness" TEXT,
    "sourcePower" TEXT,
    "meltingPoint" TEXT,
    "machineImage" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ProductCategory" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Product" ("categoryId", "createdAt", "description", "effectiveLength", "effectiveWidth", "id", "machineImage", "meltingPoint", "model", "name", "plateThickness", "price", "sourcePower", "unit", "updatedAt") SELECT "categoryId", "createdAt", "description", "effectiveLength", "effectiveWidth", "id", "machineImage", "meltingPoint", "model", "name", "plateThickness", "price", "sourcePower", "unit", "updatedAt" FROM "Product";
DROP TABLE "Product";
ALTER TABLE "new_Product" RENAME TO "Product";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
