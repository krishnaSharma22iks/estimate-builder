import express from "express";

import {
  getCompanySettings,
  updateCompanySettings,
} from "../controllers/companySettingsController.js";

const router = express.Router();

// ========================================
// GET COMPANY SETTINGS
// ========================================

router.get(
  "/",
  getCompanySettings
);

// ========================================
// UPDATE COMPANY SETTINGS
// ========================================

router.put(
  "/",
  updateCompanySettings
);

export default router;