import express from "express";

import {
  createQuotation,
  getQuotations,
  getDashboardSummary,
  getQuotationById,
  updateQuotation,
  refreshQuotationItemFromMaster,
} from "../controllers/quotationController.js";

import {
  generateQuotationPdf,
} from "../controllers/quotationPdfController.js";

const router = express.Router();

// ========================================
// GET ALL QUOTATIONS
// ========================================

router.get(
  "/",
  getQuotations
);

router.get(
  "/dashboard-summary",
  getDashboardSummary
);

// ========================================
// GET SINGLE QUOTATION
// ========================================

router.get(
  "/:id",
  getQuotationById
);

// ========================================
// CREATE QUOTATION
// ========================================

router.post(
  "/",
  createQuotation
);

// ========================================
// UPDATE QUOTATION
// ========================================

router.put(
  "/:id",
  updateQuotation
);

// ========================================
// REFRESH ONE ITEM FROM MASTER
// ========================================

router.post(
  "/:id/items/:itemId/refresh-from-master",
  refreshQuotationItemFromMaster
);

// ========================================
// GENERATE QUOTATION PDF
// ========================================

router.get(
  "/:id/pdf",
  generateQuotationPdf
);

export default router;