import express from "express";
import { authenticate, requireMemberOrEstimator, requireSuperAdmin } from "../middleware/auth.js";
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
  getTodayEmployeeActivity,
  getEmployeeActivityHistory,
  getEmployeeActivityDetails,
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
router.post("/attendance/clock-in", requireMemberOrEstimator, handleSingleUpload("photo"), clockIn);
router.post("/attendance/clock-out", requireMemberOrEstimator, handleSingleUpload("photo"), clockOut);
router.get("/attendance/today", requireMemberOrEstimator, getTodayAttendance);
router.get("/attendance/history", requireMemberOrEstimator, getMyAttendanceHistory);
router.get("/attendance/all", requireSuperAdmin, getAllAttendance);
router.get("/activity/today", requireSuperAdmin, getTodayEmployeeActivity);
router.get("/activity/history", requireSuperAdmin, getEmployeeActivityHistory);
router.get("/activity/employees/:userId", requireSuperAdmin, getEmployeeActivityDetails);
router.put("/attendance/:id", requireSuperAdmin, updateAttendance);
router.delete("/attendance/:id", requireSuperAdmin, deleteAttendance);

// Daily work reports (supports multiple attachments via "attachments")
router.post("/reports/daily", requireMemberOrEstimator, handleMultipleUpload("attachments", 10), createDailyWorkReport);
router.put("/reports/daily/:id", handleMultipleUpload("attachments", 10), updateDailyWorkReport);
router.delete("/reports/daily/:id", requireSuperAdmin, deleteDailyWorkReport);
router.get("/reports/daily/my", requireMemberOrEstimator, getMyDailyWorkReports);
router.get("/reports/daily/all", requireSuperAdmin, getAllDailyWorkReports);

// Customer visit reports (supports multiple attachments via "attachments")
router.post("/reports/visit", requireMemberOrEstimator, handleMultipleUpload("attachments", 10), createCustomerVisitReport);
router.put("/reports/visit/:id", handleMultipleUpload("attachments", 10), updateCustomerVisitReport);
router.delete("/reports/visit/:id", requireSuperAdmin, deleteCustomerVisitReport);
router.get("/reports/visit/my", requireMemberOrEstimator, getMyCustomerVisitReports);
router.get("/reports/visit/all", requireSuperAdmin, getAllCustomerVisitReports);

// Attachment file access & management
router.get("/attachments/:id/view", viewAttachment);
router.get("/attachments/:id/download", downloadAttachment);
router.delete("/attachments/:id", deleteAttachment);

// Excel export for Super Admin
router.get("/reports/export-excel", requireSuperAdmin, exportActivitiesExcel);

export default router;
