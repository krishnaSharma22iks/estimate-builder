import express from "express";
import { requireSuperAdmin } from "../middleware/auth.js";
import {
  createSalesperson,
  deleteSalesperson,
  exportSalespersonQuotations,
  getSalespeople,
  getSalespersonQuotations,
  updateSalesperson,
} from "../controllers/salespersonController.js";

const router = express.Router();

router.get("/", getSalespeople);
router.get("/:id/quotations/export", exportSalespersonQuotations);
router.get("/:id/quotations", getSalespersonQuotations);
router.post("/", requireSuperAdmin, createSalesperson);
router.put("/:id", requireSuperAdmin, updateSalesperson);
router.delete("/:id", requireSuperAdmin, deleteSalesperson);

export default router;