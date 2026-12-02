import express from "express";
import { requireSuperAdmin } from "../middleware/auth.js";

import {
  getCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
  getCategoryProducts,
} from "../controllers/categoryController.js";

const router = express.Router();

// =====================================================
// CATEGORY MASTER ROUTES
// =====================================================
//
// Category structure:
//
// Plasma CNC
//   ├── 1530
//   ├── 3040
//   └── 5060
//
// Fiber Laser
//   ├── 1530
//   ├── 2040
//   └── 2560
//
// Press Brake
//   ├── 40T
//   ├── 63T
//   └── 100T
//
// Models are stored inside ProductCategory.models
// as a JSON array.
//
// =====================================================


// =====================================================
// GET ALL CATEGORIES
// =====================================================
//
// GET /api/categories
//
// Used by:
// - Category Page
// - Product Form category dropdown
// - Product List category filter
//
// Response example:
//
// [
//   {
//     "id": 1,
//     "name": "Plasma CNC",
//     "description": "CNC Plasma Cutting Machines",
//     "models": [
//       "1530",
//       "3040",
//       "5060"
//     ]
//   }
// ]
//
// =====================================================

router.get(
  "/",
  getCategories
);


// =====================================================
// GET CATEGORY PRODUCTS / MODELS
// =====================================================
//
// IMPORTANT:
// This route MUST stay before /:id.
//
// GET /api/categories/:id/products
//
// Example:
//
// GET /api/categories/1/products
//
// Response:
//
// {
//   "category": {
//     "id": 1,
//     "name": "Plasma CNC",
//     "models": [
//       "1530",
//       "3040",
//       "5060"
//     ]
//   },
//   "products": [
//     {
//       "id": 10,
//       "name": "HIKARI Plasma CNC",
//       "model": "1530"
//     }
//   ]
// }
//
// =====================================================

router.get(
  "/:id/products",
  getCategoryProducts
);


// =====================================================
// GET SINGLE CATEGORY
// =====================================================
//
// GET /api/categories/:id
//
// Returns:
//
// - Category name
// - Description
// - Model numbers
// - Products
// - Additional items
// - Counts
//
// Example:
//
// GET /api/categories/1
//
// =====================================================

router.get(
  "/:id",
  getCategoryById
);


// =====================================================
// CREATE CATEGORY
// =====================================================
//
// POST /api/categories
//
// Request body:
//
// {
//   "name": "Plasma CNC",
//   "description": "CNC Plasma Cutting Machines",
//   "models": [
//     "1530",
//     "3040",
//     "5060"
//   ]
// }
//
// Another example:
//
// {
//   "name": "Fiber Laser",
//   "description": "Fiber Laser Cutting Machines",
//   "models": [
//     "1530",
//     "2040",
//     "2560"
//   ]
// }
//
// =====================================================

router.post(
  "/",
  requireSuperAdmin,
  createCategory
);


// =====================================================
// UPDATE CATEGORY
// =====================================================
//
// PUT /api/categories/:id
//
// Request body:
//
// {
//   "name": "Plasma CNC",
//   "description": "Updated description",
//   "models": [
//     "1530",
//     "3040",
//     "5060",
//     "6080"
//   ]
// }
//
// Existing models can be updated here.
//
// =====================================================

router.put(
  "/:id",
  requireSuperAdmin,
  updateCategory
);


// =====================================================
// DELETE CATEGORY
// =====================================================
//
// DELETE /api/categories/:id
//
// Category delete will be blocked by the controller
// if products/models are already assigned to it.
//
// =====================================================

router.delete(
  "/:id",
  requireSuperAdmin,
  deleteCategory
);


// =====================================================
// EXPORT ROUTER
// =====================================================

export default router;