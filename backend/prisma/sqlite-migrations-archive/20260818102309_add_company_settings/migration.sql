-- CreateTable
CREATE TABLE "CompanySettings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "dashboardLogo" TEXT,
    "dashboardCompanyName" TEXT,
    "dashboardAddress" TEXT,
    "dashboardPhone" TEXT,
    "dashboardEmail" TEXT,
    "dashboardWebsite" TEXT,
    "estimateLogo" TEXT,
    "estimateCompanyName" TEXT,
    "estimateAddress" TEXT,
    "estimatePhone" TEXT,
    "estimateEmail" TEXT,
    "estimateWebsite" TEXT,
    "estimateGstin" TEXT,
    "estimateCin" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
