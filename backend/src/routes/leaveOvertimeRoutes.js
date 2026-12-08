import express from "express";
import { authenticate, requireSuperAdmin } from "../middleware/auth.js";
import { handleSingleUpload } from "../middleware/upload.js";
import {
  employeeRoleGuard,
  requestReaderGuard,
  listLeaveTypes,
  createLeaveType,
  updateLeaveType,
  deleteLeaveType,
  createLeaveRequest,
  listMyLeaveRequests,
  listAllLeaveRequests,
  getLeaveRequest,
  reviewLeaveRequest,
  viewLeaveRequestAttachment,
  createOvertimeRequest,
  listMyOvertimeRequests,
  listAllOvertimeRequests,
  getOvertimeRequest,
  reviewOvertimeRequest,
  viewOvertimeRequestAttachment,
} from "../controllers/leaveOvertimeController.js";

const leaveTypes = express.Router();
leaveTypes.use(authenticate);
leaveTypes.get("/", requestReaderGuard, listLeaveTypes);
leaveTypes.post("/", requireSuperAdmin, createLeaveType);
leaveTypes.patch("/:id", requireSuperAdmin, updateLeaveType);
leaveTypes.delete("/:id", requireSuperAdmin, deleteLeaveType);

const leaveRequests = express.Router();
leaveRequests.use(authenticate);
leaveRequests.post("/", employeeRoleGuard, handleSingleUpload("attachment"), createLeaveRequest);
leaveRequests.get("/my", employeeRoleGuard, listMyLeaveRequests);
leaveRequests.get("/all", requireSuperAdmin, listAllLeaveRequests);
leaveRequests.post("/:id/review", requireSuperAdmin, reviewLeaveRequest);
leaveRequests.get("/attachments/:attachmentId", requestReaderGuard, viewLeaveRequestAttachment);
leaveRequests.get("/:id", requestReaderGuard, getLeaveRequest);

const overtimeRequests = express.Router();
overtimeRequests.use(authenticate);
overtimeRequests.post("/", employeeRoleGuard, handleSingleUpload("attachment"), createOvertimeRequest);
overtimeRequests.get("/my", employeeRoleGuard, listMyOvertimeRequests);
overtimeRequests.get("/all", requireSuperAdmin, listAllOvertimeRequests);
overtimeRequests.post("/:id/review", requireSuperAdmin, reviewOvertimeRequest);
overtimeRequests.get("/attachments/:attachmentId", requestReaderGuard, viewOvertimeRequestAttachment);
overtimeRequests.get("/:id", requestReaderGuard, getOvertimeRequest);

export { leaveTypes, leaveRequests, overtimeRequests };
