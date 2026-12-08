import express from "express";
import { authenticate, requireSuperAdmin } from "../middleware/auth.js";
import { handleMultipleUpload } from "../middleware/upload.js";
import {
  listExpenseCategories,
  createExpenseCategory,
  updateExpenseCategory,
  deleteExpenseCategory,
  createExpense,
  listMyExpenses,
  listAllExpenses,
  getExpense,
  reviewExpense,
  viewExpenseAttachment,
  exportExpensesExcel,
} from "../controllers/expenseController.js";

const router = express.Router();

router.use(authenticate);

const requireExpenseEmployee = (req, res, next) => {
  if (req.user.role !== "MEMBER" && req.user.role !== "ESTIMATOR") {
    return res.status(403).json({ message: "Member or Estimator access required." });
  }
  next();
};

router.get("/categories", (req, res, next) => {
  if (req.user.role !== "MEMBER" && req.user.role !== "ESTIMATOR" && req.user.role !== "SUPER_ADMIN") {
    return res.status(403).json({ message: "Category access denied." });
  }
  next();
}, listExpenseCategories);
router.post("/categories", requireSuperAdmin, createExpenseCategory);
router.patch("/categories/:id", requireSuperAdmin, updateExpenseCategory);
router.delete("/categories/:id", requireSuperAdmin, deleteExpenseCategory);

router.post("/", requireExpenseEmployee, handleMultipleUpload("attachments", 10), createExpense);
router.get("/my", requireExpenseEmployee, listMyExpenses);
router.get("/all", requireSuperAdmin, listAllExpenses);
router.get("/export-excel", (req, res, next) => {
  if (req.user.role !== "MEMBER" && req.user.role !== "ESTIMATOR" && req.user.role !== "SUPER_ADMIN") {
    return res.status(403).json({ message: "Expense export access denied." });
  }
  next();
}, exportExpensesExcel);
router.post("/:id/review", requireSuperAdmin, reviewExpense);
router.get("/attachments/:id", (req, res, next) => {
  if (req.user.role !== "MEMBER" && req.user.role !== "ESTIMATOR" && req.user.role !== "SUPER_ADMIN") {
    return res.status(403).json({ message: "Attachment access denied." });
  }
  next();
}, viewExpenseAttachment);
router.get("/:id", (req, res, next) => {
  if (req.user.role !== "MEMBER" && req.user.role !== "ESTIMATOR" && req.user.role !== "SUPER_ADMIN") {
    return res.status(403).json({ message: "Expense access denied." });
  }
  next();
}, getExpense);

export default router;
