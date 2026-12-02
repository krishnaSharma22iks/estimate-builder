import prisma from "../config/database.js";

// =====================================================
// HELPERS
// =====================================================

// -----------------------------------------------------
// Normalize Models
// -----------------------------------------------------
//
// Accepted input:
//
// ["1530", "3040", "5060"]
//
// OR:
//
// "1530"
// "3040"
// "5060"
//
// OR JSON string:
//
// '["1530","3040","5060"]'
//
// Database mein models JSON string ke form mein save honge.
// Frontend ko response mein array milega.
// -----------------------------------------------------

const normalizeModels = (models) => {
  if (models === undefined || models === null) {
    return [];
  }

  let value = models;

  // -----------------------------------------
  // If models is already a JSON string
  // -----------------------------------------

  if (typeof value === "string") {
    const trimmed = value.trim();

    if (!trimmed) {
      return [];
    }

    try {
      const parsed = JSON.parse(trimmed);

      if (Array.isArray(parsed)) {
        value = parsed;
      } else {
        value = [trimmed];
      }
    } catch {
      // If normal string, treat as single model
      value = [trimmed];
    }
  }

  // -----------------------------------------
  // Must be array
  // -----------------------------------------

  if (!Array.isArray(value)) {
    return [];
  }

  // -----------------------------------------
  // Clean models
  // -----------------------------------------

  const cleaned = value
    .map((model) => String(model ?? "").trim())
    .filter(Boolean);

  // -----------------------------------------
  // Remove duplicate models
  // Case insensitive
  // -----------------------------------------

  const uniqueModels = [];
  const seen = new Set();

  for (const model of cleaned) {
    const key = model.toLowerCase();

    if (!seen.has(key)) {
      seen.add(key);
      uniqueModels.push(model);
    }
  }

  return uniqueModels;
};

// -----------------------------------------------------
// Convert database category into frontend category
// -----------------------------------------------------

const serializeCategory = (category) => {
  if (!category) {
    return category;
  }

  let models = [];

  try {
    if (typeof category.models === "string") {
      const parsed = JSON.parse(category.models);

      if (Array.isArray(parsed)) {
        models = parsed;
      }
    } else if (Array.isArray(category.models)) {
      models = category.models;
    }
  } catch {
    models = [];
  }

  return {
    ...category,
    models,
  };
};

// -----------------------------------------------------
// Serialize array of categories
// -----------------------------------------------------

const serializeCategories = (categories) => {
  return categories.map(serializeCategory);
};

// =====================================================
// GET ALL CATEGORIES
// =====================================================
//
// GET /api/categories
//
// Response:
//
// [
//   {
//     id: 1,
//     name: "Plasma CNC",
//     description: "...",
//     models: ["1530", "3040", "5060"]
//   }
// ]
//
// =====================================================

export const getCategories = async (req, res) => {
  try {
    const categories = await prisma.productCategory.findMany({
      orderBy: {
        createdAt: "desc",
      },

      include: {
        _count: {
          select: {
            products: true,
            additionalItems: true,
          },
        },
      },
    });

    res.status(200).json(
      serializeCategories(categories)
    );
  } catch (error) {
    console.error(
      "Get categories error:",
      error
    );

    res.status(500).json({
      message: "Failed to fetch categories",
    });
  }
};

// =====================================================
// GET SINGLE CATEGORY
// =====================================================
//
// GET /api/categories/:id
//
// Returns:
//
// {
//   id,
//   name,
//   description,
//   models,
//   products,
//   additionalItems
// }
//
// =====================================================

export const getCategoryById = async (req, res) => {
  try {
    const categoryId = Number(req.params.id);

    if (!Number.isInteger(categoryId)) {
      return res.status(400).json({
        message: "Invalid category ID",
      });
    }

    const category =
      await prisma.productCategory.findUnique({
        where: {
          id: categoryId,
        },

        include: {
          products: {
            orderBy: {
              createdAt: "desc",
            },
          },

          additionalItems: {
            orderBy: {
              createdAt: "desc",
            },
          },

          _count: {
            select: {
              products: true,
              additionalItems: true,
            },
          },
        },
      });

    if (!category) {
      return res.status(404).json({
        message: "Category not found",
      });
    }

    res.status(200).json(
      serializeCategory(category)
    );
  } catch (error) {
    console.error(
      "Get category error:",
      error
    );

    res.status(500).json({
      message: "Failed to fetch category",
    });
  }
};

// =====================================================
// CREATE CATEGORY
// =====================================================
//
// POST /api/categories
//
// Body:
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
// =====================================================

export const createCategory = async (req, res) => {
  try {
    const {
      name,
      description,
      models,
    } = req.body;

    // -----------------------------------------
    // VALIDATION
    // -----------------------------------------

    if (!name || !String(name).trim()) {
      return res.status(400).json({
        message: "Category name is required",
      });
    }

    const categoryName = String(name).trim();

    // -----------------------------------------
    // NORMALIZE MODELS
    // -----------------------------------------

    const normalizedModels =
      normalizeModels(models);

    // -----------------------------------------
    // CHECK DUPLICATE CATEGORY NAME
    // -----------------------------------------

    const existingCategory =
      await prisma.productCategory.findUnique({
        where: {
          name: categoryName,
        },
      });

    if (existingCategory) {
      return res.status(409).json({
        message:
          "Category with this name already exists",
      });
    }

    // -----------------------------------------
    // CREATE CATEGORY
    // -----------------------------------------

    const category =
      await prisma.productCategory.create({
        data: {
          name: categoryName,

          description:
            typeof description === "string"
              ? description.trim() || null
              : null,

          models: JSON.stringify(
            normalizedModels
          ),
        },
      });

    // -----------------------------------------
    // RETURN FRONTEND FORMAT
    // -----------------------------------------

    res.status(201).json(
      serializeCategory(category)
    );
  } catch (error) {
    console.error(
      "Create category error:",
      error
    );

    // Prisma unique constraint
    if (error.code === "P2002") {
      return res.status(409).json({
        message:
          "Category with this name already exists",
      });
    }

    res.status(500).json({
      message: "Failed to create category",
    });
  }
};

// =====================================================
// UPDATE CATEGORY
// =====================================================
//
// PUT /api/categories/:id
//
// Body:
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
// =====================================================

export const updateCategory = async (req, res) => {
  try {
    const categoryId = Number(req.params.id);

    if (!Number.isInteger(categoryId)) {
      return res.status(400).json({
        message: "Invalid category ID",
      });
    }

    const {
      name,
      description,
      models,
    } = req.body;

    // -----------------------------------------
    // VALIDATION
    // -----------------------------------------

    if (!name || !String(name).trim()) {
      return res.status(400).json({
        message: "Category name is required",
      });
    }

    const categoryName = String(name).trim();

    // -----------------------------------------
    // CHECK CATEGORY
    // -----------------------------------------

    const existingCategory =
      await prisma.productCategory.findUnique({
        where: {
          id: categoryId,
        },
      });

    if (!existingCategory) {
      return res.status(404).json({
        message: "Category not found",
      });
    }

    // -----------------------------------------
    // CHECK DUPLICATE CATEGORY NAME
    // -----------------------------------------

    const duplicateCategory =
      await prisma.productCategory.findFirst({
        where: {
          name: categoryName,

          NOT: {
            id: categoryId,
          },
        },
      });

    if (duplicateCategory) {
      return res.status(409).json({
        message:
          "Another category with this name already exists",
      });
    }

    // -----------------------------------------
    // MODELS
    // -----------------------------------------
    //
    // IMPORTANT:
    //
    // If models is provided:
    // update it.
    //
    // If models is NOT provided:
    // preserve existing models.
    //
    // This prevents old category models from
    // accidentally getting deleted.
    //
    // -----------------------------------------

    const updateData = {
      name: categoryName,

      description:
        typeof description === "string"
          ? description.trim() || null
          : null,
    };

    if (models !== undefined) {
      const normalizedModels =
        normalizeModels(models);

      updateData.models =
        JSON.stringify(normalizedModels);
    }

    // -----------------------------------------
    // UPDATE
    // -----------------------------------------

    const category =
      await prisma.productCategory.update({
        where: {
          id: categoryId,
        },

        data: updateData,
      });

    // -----------------------------------------
    // RETURN FRONTEND FORMAT
    // -----------------------------------------

    res.status(200).json(
      serializeCategory(category)
    );
  } catch (error) {
    console.error(
      "Update category error:",
      error
    );

    if (error.code === "P2002") {
      return res.status(409).json({
        message:
          "Another category with this name already exists",
      });
    }

    if (error.code === "P2025") {
      return res.status(404).json({
        message: "Category not found",
      });
    }

    res.status(500).json({
      message: "Failed to update category",
    });
  }
};

// =====================================================
// DELETE CATEGORY
// =====================================================
//
// DELETE /api/categories/:id
//
// Category will NOT be deleted if products/models
// are already assigned to it.
//
// =====================================================

export const deleteCategory = async (req, res) => {
  try {
    const categoryId = Number(req.params.id);

    if (!Number.isInteger(categoryId)) {
      return res.status(400).json({
        message: "Invalid category ID",
      });
    }

    // -----------------------------------------
    // CHECK CATEGORY
    // -----------------------------------------

    const category =
      await prisma.productCategory.findUnique({
        where: {
          id: categoryId,
        },

        include: {
          _count: {
            select: {
              products: true,
              additionalItems: true,
            },
          },
        },
      });

    if (!category) {
      return res.status(404).json({
        message: "Category not found",
      });
    }

    // -----------------------------------------
    // DON'T DELETE IF PRODUCTS EXIST
    // -----------------------------------------

    if (category._count.products > 0) {
      return res.status(409).json({
        message:
          "This category cannot be deleted because products/models are already assigned to it.",
      });
    }

    // -----------------------------------------
    // DELETE CATEGORY
    // -----------------------------------------
    //
    // ProductAdditionalItem will be deleted
    // automatically because Prisma relation uses:
    //
    // onDelete: Cascade
    //
    // -----------------------------------------

    await prisma.productCategory.delete({
      where: {
        id: categoryId,
      },
    });

    res.status(200).json({
      message: "Category deleted successfully",
    });
  } catch (error) {
    console.error(
      "Delete category error:",
      error
    );

    if (error.code === "P2003") {
      return res.status(409).json({
        message:
          "This category cannot be deleted because it is being used by existing records.",
      });
    }

    if (error.code === "P2025") {
      return res.status(404).json({
        message: "Category not found",
      });
    }

    res.status(500).json({
      message: "Failed to delete category",
    });
  }
};

// =====================================================
// GET CATEGORY PRODUCTS / MODELS
// =====================================================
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
//   category: {
//     id: 1,
//     name: "Plasma CNC",
//     models: [
//       "1530",
//       "3040",
//       "5060"
//     ]
//   },
//
//   products: [
//     {
//       id: 10,
//       name: "HIKARI Plasma CNC",
//       model: "1530"
//     }
//   ]
// }
//
// =====================================================

export const getCategoryProducts = async (
  req,
  res
) => {
  try {
    const categoryId = Number(req.params.id);

    if (!Number.isInteger(categoryId)) {
      return res.status(400).json({
        message: "Invalid category ID",
      });
    }

    // -----------------------------------------
    // CHECK CATEGORY
    // -----------------------------------------

    const category =
      await prisma.productCategory.findUnique({
        where: {
          id: categoryId,
        },
      });

    if (!category) {
      return res.status(404).json({
        message: "Category not found",
      });
    }

    // -----------------------------------------
    // GET PRODUCTS / MODELS
    // -----------------------------------------

    const products =
      await prisma.product.findMany({
        where: {
          categoryId: categoryId,
        },

        orderBy: {
          createdAt: "desc",
        },

        include: {
          includedItems: {
            orderBy: {
              itemNumber: "asc",
            },
          },

          technicalContentBlocks: {
            orderBy: {
              sortOrder: "asc",
            },
          },
        },
      });

    // -----------------------------------------
    // RETURN
    // -----------------------------------------

    res.status(200).json({
      category:
        serializeCategory(category),

      products,
    });
  } catch (error) {
    console.error(
      "Get category products error:",
      error
    );

    res.status(500).json({
      message:
        "Failed to fetch category models",
    });
  }
};