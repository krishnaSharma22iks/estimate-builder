import express from "express";
import { authenticate, requireSuperAdmin } from "../middleware/auth.js";
import { handleSingleUpload, handleMultipleUpload } from "../middleware/upload.js";
import {
  clockIn,
  clockOut,
  getTodayAttendance,
  getMyAttendanceHistory,
  getAllAttendance,
  createDailyWorkReport,
  updateDailyWorkReport,
  getMyDailyWorkReports,
  getAllDailyWorkReports,
  createCustomerVisitReport,
  updateCustomerVisitReport,
  getMyCustomerVisitReports,
  getAllCustomerVisitReports,
  viewAttachment,
  downloadAttachment,
  deleteAttachment,
  exportActivitiesExcel,
  updateAttendance,
  deleteAttendance,
  deleteDailyWorkReport,
  deleteCustomerVisitReport,
} from "../controllers/memberActivityController.js";

const router = express.Router();

// All member activity routes require authentication
router.use(authenticate);

// Attendance routes (supports optional photo upload via "photo")
router.post("/attendance/clock-in", handleSingleUpload("photo"), clockIn);
router.post("/attendance/clock-out", handleSingleUpload("photo"), clockOut);
router.get("/attendance/today", getTodayAttendance);
router.get("/attendance/history", getMyAttendanceHistory);
router.get("/attendance/all", requireSuperAdmin, getAllAttendance);
router.put("/attendance/:id", requireSuperAdmin, updateAttendance);
router.delete("/attendance/:id", requireSuperAdmin, deleteAttendance);

// Daily work reports (supports multiple attachments via "attachments")
router.post("/reports/daily", handleMultipleUpload("attachments", 10), createDailyWorkReport);
router.put("/reports/daily/:id", handleMultipleUpload("attachments", 10), updateDailyWorkReport);
router.delete("/reports/daily/:id", requireSuperAdmin, deleteDailyWorkReport);
router.get("/reports/daily/my", getMyDailyWorkReports);
router.get("/reports/daily/all", requireSuperAdmin, getAllDailyWorkReports);

// Customer visit reports (supports multiple attachments via "attachments")
router.post("/reports/visit", handleMultipleUpload("attachments", 10), createCustomerVisitReport);
router.put("/reports/visit/:id", handleMultipleUpload("attachments", 10), updateCustomerVisitReport);
router.delete("/reports/visit/:id", requireSuperAdmin, deleteCustomerVisitReport);
router.get("/reports/visit/my", getMyCustomerVisitReports);
router.get("/reports/visit/all", requireSuperAdmin, getAllCustomerVisitReports);

// Attachment file access & management
router.get("/attachments/:id/view", viewAttachment);
router.get("/attachments/:id/download", downloadAttachment);
router.delete("/attachments/:id", deleteAttachment);

// Excel export for Super Admin
router.get("/reports/export-excel", requireSuperAdmin, exportActivitiesExcel);

export default router;
