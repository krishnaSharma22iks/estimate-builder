import express from "express";
import {
  assignmentRoleGate,
  createAssignment,
  createAssignmentReason,
  getAssignment,
  getAssignmentClientOptions,
  listAssignmentClients,
  listAssignmentEmployees,
  listAssignmentReasons,
  listAssignments,
  updateAssignment,
  updateAssignmentProgress,
  updateAssignmentReason,
  viewAssignmentExternalEstimate,
  viewAssignmentQuotationPdf,
} from "../controllers/clientAssignmentController.js";

const router = express.Router();
const adminOnly = assignmentRoleGate(true, false);
const assignmentUsers = assignmentRoleGate(true, true);

router.get("/reasons", assignmentUsers, listAssignmentReasons);
router.get("/clients", adminOnly, listAssignmentClients);
router.get("/clients/:clientId/options", adminOnly, getAssignmentClientOptions);
router.get("/employees", adminOnly, listAssignmentEmployees);
router.post("/reasons", adminOnly, createAssignmentReason);
router.patch("/reasons/:reasonId", adminOnly, updateAssignmentReason);

router.get("/", assignmentUsers, listAssignments);
router.post("/", adminOnly, createAssignment);
router.get("/:id", assignmentUsers, getAssignment);
router.put("/:id", adminOnly, updateAssignment);
router.patch("/:id/progress", assignmentRoleGate(false, true), updateAssignmentProgress);
router.get("/:id/external-estimates/:estimateId/file", assignmentUsers, viewAssignmentExternalEstimate);
router.get("/:id/quotations/:quotationId/pdf", assignmentUsers, viewAssignmentQuotationPdf);

export default router;
