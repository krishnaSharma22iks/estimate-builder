import express from "express";
import cors from "cors";

import customerRoutes from "./routes/customerRoutes.js";
import clientRoutes from "./routes/clientRoutes.js";
import clientAssignmentRoutes from "./routes/clientAssignmentRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import quotationRoutes from "./routes/quotationRoutes.js";
import companySettingsRoutes from "./routes/companySettingsRoutes.js";
import categoryRoutes from "./routes/categoryRoutes.js";
import attachProductCategoryRoutes from "./routes/attachProductCategoryRoutes.js";
import salespersonRoutes from "./routes/salespersonRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import memberActivityRoutes from "./routes/memberActivityRoutes.js";
import mimiRoutes from "./routes/mimiRoutes.js";
import expenseRoutes from "./routes/expenseRoutes.js";
import { leaveTypes, leaveRequests, overtimeRequests } from "./routes/leaveOvertimeRoutes.js";
import { authenticate, requireEstimatorOrAdmin, requireSuperAdmin } from "./middleware/auth.js";

const app = express();

// ========================================
// MIDDLEWARE
// ========================================

app.use(cors());

// JSON request body
app.use(express.json({ limit: "10mb" }));

// URL encoded request body
app.use(
  express.urlencoded({
    extended: true,
    limit: "10mb",
  })
);

// ========================================
// API ROUTES
// ========================================

app.use("/api/auth", authRoutes);

app.use("/api/mimi", authenticate, requireSuperAdmin, mimiRoutes);

app.use("/api/customers", authenticate, requireEstimatorOrAdmin, customerRoutes);

app.use("/api/clients", authenticate, requireEstimatorOrAdmin, clientRoutes);

app.use("/api/assignments", authenticate, clientAssignmentRoutes);

app.use("/api/products", authenticate, requireEstimatorOrAdmin, productRoutes);

app.use("/api/categories", authenticate, requireEstimatorOrAdmin, categoryRoutes);

app.use(
  "/api/attach-product-categories",
  authenticate,
  requireEstimatorOrAdmin,
  attachProductCategoryRoutes
);

app.use("/api/quotations", authenticate, requireEstimatorOrAdmin, quotationRoutes);

app.use("/api/company-settings", authenticate, requireSuperAdmin, companySettingsRoutes);

app.use("/api/sales-team", authenticate, requireEstimatorOrAdmin, salespersonRoutes);

app.use("/api/members", memberActivityRoutes);
app.use("/api/expenses", expenseRoutes);
app.use("/api/leave-types", leaveTypes);
app.use("/api/leave-requests", leaveRequests);
app.use("/api/overtime-requests", overtimeRequests);

// ========================================
// API HEALTH CHECK
// ========================================

app.get("/api/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Quotation Generator Backend is running",
  });
});

// ========================================
// 404 API HANDLER
// ========================================

app.use("/api/*splat", (req, res) => {
  res.status(404).json({
    success: false,
    message: "API route not found",
    path: req.originalUrl,
  });
});

// ========================================
// GLOBAL ERROR HANDLER
// ========================================

app.use((err, req, res, next) => {
  console.error("Global server error:", err);

  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Internal server error",
  });
});

export default app;
