import express from "express";
import { requireSuperAdmin } from "../middleware/auth.js";
import {
  createAttachProductCategory,
  deleteAttachProductCategory,
  getAttachProductCategories,
  getAttachProductCategory,
  updateAttachProductCategory,
} from "../controllers/attachProductCategoryController.js";

const router = express.Router();

router.get("/", getAttachProductCategories);
router.get("/:id", getAttachProductCategory);
router.post("/", requireSuperAdmin, createAttachProductCategory);
router.put("/:id", requireSuperAdmin, updateAttachProductCategory);
router.delete("/:id", requireSuperAdmin, deleteAttachProductCategory);

export default router;
