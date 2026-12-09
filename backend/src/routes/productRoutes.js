import express from "express";
import multer from "multer";
import { requireSuperAdmin } from "../middleware/auth.js";

import {
  getProducts,
  getProductList,
  getProductImage,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
} from "../controllers/productController.js";

const router = express.Router();

/* =====================================================
   MACHINE IMAGE UPLOAD
   ===================================================== */

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 5 * 1024 * 1024,      // 5 MB machine image limit
    fieldSize: 20 * 1024 * 1024,    // 20 MB productData limit
  },

  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(
        new Error(
          "Only image files are allowed."
        )
      );
    }
  },
});

/* =====================================================
   PRODUCT ROUTES
   ===================================================== */

// GET ALL PRODUCTS
router.get(
  "/",
  getProducts
);

router.get(
  "/list",
  getProductList
);

router.get(
  "/:id/image",
  getProductImage
);

// GET SINGLE PRODUCT
router.get(
  "/:id",
  getProductById
);

// CREATE PRODUCT
router.post(
  "/",
  requireSuperAdmin,
  upload.single("machineImage"),
  createProduct
);

// UPDATE PRODUCT
router.put(
  "/:id",
  requireSuperAdmin,
  upload.single("machineImage"),
  updateProduct
);

// DELETE PRODUCT
router.delete(
  "/:id",
  requireSuperAdmin,
  deleteProduct
);

export default router;