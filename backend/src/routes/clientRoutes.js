import express from "express";
import {
  addExternalEstimate,
  createClient,
  getClient,
  getClientFilters,
  linkQuotation,
  listClients,
  listLinkableQuotations,
  requireClientAccess,
  updateClient,
  updateExternalEstimateStatus,
  updateQuotationStatus,
  viewExternalEstimateFile,
} from "../controllers/clientController.js";
import { handleSingleUpload } from "../middleware/upload.js";

const router = express.Router();

const requireClientEdit = (req, res, next) => {
  if (!req.canEditClient) {
    return res.status(403).json({ message: "You cannot edit this client." });
  }
  return next();
};

router.get("/filters", getClientFilters);
router.get("/", listClients);
router.post("/", createClient);

router.get("/:id/linkable-quotations", requireClientAccess, listLinkableQuotations);
router.put("/:id/quotations/:quotationId", requireClientAccess, linkQuotation);
router.patch(
  "/:id/quotations/:quotationId/status",
  requireClientAccess,
  updateQuotationStatus
);
router.post(
  "/:id/external-estimates",
  requireClientAccess,
  requireClientEdit,
  handleSingleUpload("file"),
  addExternalEstimate
);
router.patch(
  "/:id/external-estimates/:estimateId/status",
  requireClientAccess,
  updateExternalEstimateStatus
);
router.get(
  "/:id/external-estimates/:estimateId/file",
  requireClientAccess,
  viewExternalEstimateFile
);

router.get("/:id", requireClientAccess, getClient);
router.put("/:id", requireClientAccess, updateClient);

export default router;
