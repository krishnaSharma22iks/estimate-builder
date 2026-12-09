import prisma from "../config/database.js";

// =====================================================
// HELPERS
// =====================================================

const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : fallback;
};

const toNullableString = (value) => {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  return String(value).trim() || null;
};

const toStringValue = (value, fallback = "") => {
  if (value === undefined || value === null) {
    return fallback;
  }

  return String(value).trim();
};

const toQuantity = (value, fallback = 1) => {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : fallback;
};

// =====================================================
// CATEGORY HELPER
// =====================================================
//
// Frontend can send either:
//
// categoryId: 1
//
// OR
//
// category: "CNC Laser"
//
// This keeps old frontend logic working.
// =====================================================

const resolveCategoryId = async ({ categoryId, category }) => {
  // ---------------------------------------------
  // If categoryId is already provided
  // ---------------------------------------------

  if (
    categoryId !== undefined &&
    categoryId !== null &&
    categoryId !== ""
  ) {
    const numericCategoryId = Number(categoryId);

    if (!Number.isInteger(numericCategoryId)) {
      throw new Error("INVALID_CATEGORY_ID");
    }

    const existingCategory =
      await prisma.productCategory.findUnique({
        where: {
          id: numericCategoryId,
        },
      });

    if (!existingCategory) {
      throw new Error("CATEGORY_NOT_FOUND");
    }

    return numericCategoryId;
  }

  // ---------------------------------------------
  // Backward compatibility:
  // category: "CNC Laser"
  // ---------------------------------------------

  if (category !== undefined && category !== null) {
    const categoryName = String(category).trim();

    if (!categoryName) {
      return null;
    }

    let existingCategory =
      await prisma.productCategory.findUnique({
        where: {
          name: categoryName,
        },
      });

    // Automatically create category if it doesn't exist.
    if (!existingCategory) {
      existingCategory =
        await prisma.productCategory.create({
          data: {
            name: categoryName,
          },
        });
    }

    return existingCategory.id;
  }

  return null;
};

const resolveAttachProductCategoryId = async (value) => {
  if (value === undefined || value === null || value === "") {
    throw new Error("ATTACH_PRODUCT_CATEGORY_REQUIRED");
  }

  const categoryId = Number(value);
  if (!Number.isInteger(categoryId)) {
    throw new Error("INVALID_ATTACH_PRODUCT_CATEGORY_ID");
  }

  const category = await prisma.attachProductCategory.findUnique({
    where: { id: categoryId },
  });
  if (!category) {
    throw new Error("ATTACH_PRODUCT_CATEGORY_NOT_FOUND");
  }

  return categoryId;
};

const serializeProduct = (product) => {
  if (!product) return product;

  const isAttachProduct = product.productType === "ATTACH";
  const serialized = {
    ...product,
    category: isAttachProduct
      ? product.attachProductCategory
      : product.category,
    categoryId: isAttachProduct
      ? product.attachProductCategoryId
      : product.categoryId,
  };

  if (Array.isArray(product.attachments)) {
    serialized.attachments = product.attachments.map((attachment) => ({
      ...attachment,
      attachProduct: serializeProduct(attachment.attachProduct),
    }));
  }

  return serialized;
};

// =====================================================
// INCLUDED ITEM NORMALIZER
// =====================================================

const normalizeIncludedItem = (item, index = 0) => {
  const name = toStringValue(item?.name);

  if (!name) {
    throw new Error(
      `INCLUDED_ITEM_NAME_REQUIRED_${index + 1}`
    );
  }

  const price =
    item?.price === "" ||
    item?.price === undefined ||
    item?.price === null
      ? 0
      : Number(item.price);

  if (!Number.isFinite(price)) {
    throw new Error(
      `INVALID_INCLUDED_ITEM_PRICE_${index + 1}`
    );
  }

  return {
    itemNumber:
      item?.itemNumber === "" ||
      item?.itemNumber === undefined ||
      item?.itemNumber === null
        ? index + 1
        : Number(item.itemNumber),

    name,

    description:
      toNullableString(item?.description),

    quantity:
      item?.quantity === "" ||
      item?.quantity === undefined ||
      item?.quantity === null
        ? null
        : toQuantity(item.quantity, 1),

    unit:
      toNullableString(item?.unit),

    price,

    status:
      toStringValue(item?.status, "Included") ||
      "Included",
  };
};

// =====================================================
// TECHNICAL CONTENT BLOCK NORMALIZER
// =====================================================

const normalizeTechnicalContentBlock = (
  block,
  index = 0
) => {
  if (!block || typeof block !== "object") {
    throw new Error(
      `INVALID_TECHNICAL_CONTENT_BLOCK_${index + 1}`
    );
  }

  const type = toStringValue(block.type);

  if (!type) {
    throw new Error(
      `TECHNICAL_CONTENT_BLOCK_TYPE_REQUIRED_${index + 1}`
    );
  }

  let content = block.content;

  if (typeof content === "string") {
    try {
      JSON.parse(content);
    } catch {
      throw new Error(
        `INVALID_TECHNICAL_CONTENT_BLOCK_CONTENT_${index + 1}`
      );
    }
  } else {
    try {
      content = JSON.stringify(content ?? {});
    } catch {
      throw new Error(
        `INVALID_TECHNICAL_CONTENT_BLOCK_CONTENT_${index + 1}`
      );
    }
  }

  return {
    type,

    sortOrder:
      block.sortOrder === undefined ||
      block.sortOrder === null ||
      block.sortOrder === ""
        ? index
        : Number(block.sortOrder),

    content,
  };
};

// =====================================================
// ADDITIONAL ITEM NORMALIZER
// =====================================================

const normalizeAdditionalItem = (item, index = 0) => {
  const name = toStringValue(item?.name);

  if (!name) {
    throw new Error(
      `ADDITIONAL_ITEM_NAME_REQUIRED_${index + 1}`
    );
  }

  const price =
    item?.price === "" ||
    item?.price === undefined ||
    item?.price === null
      ? 0
      : Number(item.price);

  if (!Number.isFinite(price)) {
    throw new Error(
      `INVALID_ADDITIONAL_ITEM_PRICE_${index + 1}`
    );
  }

  return {
    name,

    description:
      toNullableString(item?.description),

    unit:
      toNullableString(item?.unit),

    price,
  };
};

const prepareProductAttachments = async (attachments, productType) => {
  if (!Array.isArray(attachments) || productType !== "MAIN") {
    return [];
  }

  const normalized = attachments.map((attachment, index) => {
    const attachProductId = Number(attachment?.attachProductId);
    const quantity = Number(attachment?.quantity ?? 1);
    const sortOrder = Number(attachment?.sortOrder ?? index);

    if (!Number.isInteger(attachProductId) || attachProductId <= 0) {
      throw new Error(`INVALID_ATTACH_PRODUCT_ID_${index + 1}`);
    }

    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new Error(`INVALID_ATTACH_PRODUCT_QUANTITY_${index + 1}`);
    }

    return {
      attachProductId,
      quantity,
      sortOrder,
      includeTechnicalContent:
        attachment?.includeTechnicalContent !== false,
    };
  });

  if (new Set(normalized.map((attachment) => attachment.attachProductId)).size !== normalized.length) {
    throw new Error("DUPLICATE_ATTACH_PRODUCT");
  }

  const masters = await prisma.product.findMany({
    where: {
      id: { in: normalized.map((attachment) => attachment.attachProductId) },
      productType: "ATTACH",
    },
    select: { id: true },
  });

  if (masters.length !== normalized.length) {
    throw new Error("ATTACH_PRODUCT_NOT_FOUND");
  }

  return normalized;
};

// =====================================================
// PRODUCT INCLUDE
// =====================================================

const productInclude = {
  category: true,
  attachProductCategory: true,

  includedItems: {
    orderBy: [
      {
        itemNumber: "asc",
      },
      {
        id: "asc",
      },
    ],
  },

  technicalContentBlocks: {
    orderBy: [
      {
        sortOrder: "asc",
      },
      {
        id: "asc",
      },
    ],
  },

  attachments: {
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    include: {
      attachProduct: {
        include: {
          category: true,
          attachProductCategory: true,
          includedItems: {
            orderBy: [{ itemNumber: "asc" }, { id: "asc" }],
          },
          technicalContentBlocks: {
            orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          },
        },
      },
    },
  },
};

// =====================================================
// GET ALL PRODUCTS
// =====================================================

export const getProducts = async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      include: productInclude,

      orderBy: {
        createdAt: "desc",
      },
    });

    res.status(200).json(products.map(serializeProduct));
  } catch (error) {
    console.error("Get products error:", error);

    res.status(500).json({
      message: "Failed to fetch products",
    });
  }
};

export const getProductList = async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      select: {
        id: true,
        name: true,
        description: true,
        unit: true,
        price: true,
        priceEntered: true,
        productType: true,
        categoryId: true,
        attachProductCategoryId: true,
        model: true,
        category: {
          select: { id: true, name: true },
        },
        attachProductCategory: {
          select: { id: true, name: true },
        },
        _count: {
          select: { includedItems: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return res.status(200).json(
      products.map((product) => {
        const isAttachProduct = product.productType === "ATTACH";
        return {
          id: product.id,
          name: product.name,
          description: product.description,
          unit: product.unit,
          price: product.price,
          priceEntered: product.priceEntered,
          productType: product.productType,
          categoryId: isAttachProduct
            ? product.attachProductCategoryId
            : product.categoryId,
          attachProductCategoryId: product.attachProductCategoryId,
          model: product.model,
          category: isAttachProduct
            ? product.attachProductCategory
            : product.category,
          includedItemCount: product._count.includedItems,
        };
      })
    );
  } catch (error) {
    console.error("Get product list error:", error);

    return res.status(500).json({
      message: "Failed to fetch products",
    });
  }
};

export const getProductImage = async (req, res) => {
  try {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({ message: "Invalid product ID" });
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
      select: { machineImage: true },
    });

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    return res.status(200).json({ machineImage: product.machineImage });
  } catch (error) {
    console.error("Get product image error:", error);

    return res.status(500).json({
      message: "Failed to fetch product image",
    });
  }
};

// =====================================================
// GET SINGLE PRODUCT
// =====================================================

export const getProductById = async (req, res) => {
  try {
    const { id } = req.params;

    const productId = Number(id);

    if (!Number.isInteger(productId)) {
      return res.status(400).json({
        message: "Invalid product ID",
      });
    }

    const product = await prisma.product.findUnique({
      where: {
        id: productId,
      },

      include: productInclude,
    });

    if (!product) {
      return res.status(404).json({
        message: "Product not found",
      });
    }

    res.status(200).json(serializeProduct(product));
  } catch (error) {
    console.error("Get product error:", error);

    res.status(500).json({
      message: "Failed to fetch product",
    });
  }
};

// =====================================================
// CREATE PRODUCT
// =====================================================

export const createProduct = async (req, res) => {
  try {
    /* =================================================
       MULTIPART FORM DATA
    ================================================= */

    let requestBody = req.body;

    if (req.body?.productData) {
      try {
        requestBody = JSON.parse(
          req.body.productData
        );
      } catch (error) {
        return res.status(400).json({
          message:
            "Invalid product data format",
        });
      }
    }

    const {
      name,
      description,
      unit,
      price,
      productType,

      // ---------------------------------------------
      // CATEGORY
      // ---------------------------------------------

      categoryId,
      category,
      attachProductCategoryId,

      // ---------------------------------------------
      // MACHINE
      // ---------------------------------------------

      model,

      // ---------------------------------------------
      // SPECIFICATIONS
      // ---------------------------------------------

      effectiveWidth,
      effectiveLength,
      fullWidth,
      sourcePower,
      fullLength,

      // ---------------------------------------------
      // IMAGE
      // ---------------------------------------------

      machineImage,

      // ---------------------------------------------
      // INCLUDED ITEMS
      // ---------------------------------------------

      includedItems,

      // ---------------------------------------------
      // TECHNICAL CONTENT BUILDER
      // ---------------------------------------------

      technicalContentBlocks,
      attachments,
    } = requestBody;

    /* =================================================
       MACHINE IMAGE
    ================================================= */

    let finalMachineImage =
      machineImage || null;

    if (req.file) {
      finalMachineImage =
        `data:${req.file.mimetype};base64,${req.file.buffer.toString(
          "base64"
        )}`;
    }

    /* =================================================
       VALIDATION
    ================================================= */

    if (!name || !String(name).trim()) {
      return res.status(400).json({
        message:
          "Product name is required",
      });
    }

    const normalizedProductType = String(productType || "MAIN").trim().toUpperCase();
    if (!["MAIN", "ATTACH"].includes(normalizedProductType)) {
      return res.status(400).json({ message: "Invalid product type" });
    }
    const priceEntered =
      price !== undefined && price !== null && String(price).trim() !== "";

    if (normalizedProductType === "MAIN" && !priceEntered) {
      return res.status(400).json({
        message:
          "Product price is required",
      });
    }

    const numericPrice = priceEntered ? Number(price) : 0;

    if (
      !Number.isFinite(
        numericPrice
      )
    ) {
      return res.status(400).json({
        message:
          "Product price must be a valid number",
      });
    }

    /* =================================================
       CATEGORY
    ================================================= */

    let resolvedCategoryId =
      null;
    let resolvedAttachProductCategoryId =
      null;

    if (normalizedProductType === "ATTACH") {
      try {
        resolvedAttachProductCategoryId =
          await resolveAttachProductCategoryId(attachProductCategoryId);
      } catch (error) {
        if (error.message === "ATTACH_PRODUCT_CATEGORY_REQUIRED") {
          return res.status(400).json({
            message: "Attach Product Category is required",
          });
        }
        if (error.message === "INVALID_ATTACH_PRODUCT_CATEGORY_ID") {
          return res.status(400).json({
            message: "Invalid Attach Product Category ID",
          });
        }
        if (error.message === "ATTACH_PRODUCT_CATEGORY_NOT_FOUND") {
          return res.status(404).json({
            message: "Attach Product Category not found",
          });
        }
        throw error;
      }
    } else {
      try {
        resolvedCategoryId =
          await resolveCategoryId({
            categoryId,
            category,
          });
      } catch (error) {
        if (error.message === "INVALID_CATEGORY_ID") {
          return res.status(400).json({
            message: "Invalid category ID",
          });
        }
        if (error.message === "CATEGORY_NOT_FOUND") {
          return res.status(404).json({
            message: "Category not found",
          });
        }
        throw error;
      }
    }

    let normalizedAttachments = [];
    try {
      normalizedAttachments = await prepareProductAttachments(
        attachments,
        normalizedProductType
      );
    } catch (error) {
      return res.status(400).json({
        message: "Invalid attached products",
        details: error.message,
      });
    }

    /* =================================================
       INCLUDED ITEMS
    ================================================= */

    let normalizedIncludedItems =
      [];

    if (
      normalizedProductType === "MAIN" &&
      Array.isArray(includedItems)
    ) {
      try {
        normalizedIncludedItems =
          includedItems
            .filter(
              (item) => item
            )
            .map(
              (item, index) =>
                normalizeIncludedItem(
                  item,
                  index
                )
            );
      } catch (error) {
        return res.status(400).json({
          message:
            "Invalid included item data",

          details:
            error.message,
        });
      }
    }

    /* =================================================
       TECHNICAL CONTENT BLOCKS
    ================================================= */

    let normalizedTechnicalContentBlocks =
      [];

    if (
      Array.isArray(
        technicalContentBlocks
      )
    ) {
      try {
        normalizedTechnicalContentBlocks =
          technicalContentBlocks
            .filter(
              (block) => block
            )
            .map(
              (block, index) =>
                normalizeTechnicalContentBlock(
                  block,
                  index
                )
            );
      } catch (error) {
        return res.status(400).json({
          message:
            "Invalid technical content block data",

          details:
            error.message,
        });
      }
    }

    /* =================================================
       CREATE PRODUCT
    ================================================= */

    const product =
      await prisma.product.create({
        data: {
          /* -------------------------------------------
             BASIC PRODUCT DETAILS
          ------------------------------------------- */

          name:
            String(name).trim(),

          description:
            toNullableString(
              description
            ),

          unit:
            toStringValue(
              unit,
              "Nos"
            ) || "Nos",

          price:
            numericPrice,
          priceEntered,
          productType: normalizedProductType,

          /* -------------------------------------------
             CATEGORY
          ------------------------------------------- */

          categoryId:
            resolvedCategoryId,
          attachProductCategoryId:
            resolvedAttachProductCategoryId,

          /* -------------------------------------------
             MACHINE
          ------------------------------------------- */

          model:
            toNullableString(
              model
            ),

          /* -------------------------------------------
             SPECIFICATIONS
          ------------------------------------------- */

          effectiveWidth:
            normalizedProductType === "MAIN"
              ? toNullableString(effectiveWidth)
              : null,

          effectiveLength:
            normalizedProductType === "MAIN"
              ? toNullableString(effectiveLength)
              : null,

          fullWidth:
            normalizedProductType === "MAIN"
              ? toNullableString(fullWidth)
              : null,

          sourcePower:
            normalizedProductType === "MAIN"
              ? toNullableString(sourcePower)
              : null,

          fullLength:
            normalizedProductType === "MAIN"
              ? toNullableString(fullLength)
              : null,

          /* -------------------------------------------
             MACHINE IMAGE
          ------------------------------------------- */

          machineImage:
            toNullableString(
              finalMachineImage
            ),

          /* -------------------------------------------
             INCLUDED ITEMS
          ------------------------------------------- */

          includedItems:
            normalizedIncludedItems.length >
            0
              ? {
                  create:
                    normalizedIncludedItems,
                }
              : undefined,

          /* -------------------------------------------
             TECHNICAL CONTENT BLOCKS
          ------------------------------------------- */

          technicalContentBlocks:
            normalizedTechnicalContentBlocks.length >
            0
              ? {
                  create:
                    normalizedTechnicalContentBlocks,
                }
              : undefined,

          attachments: normalizedAttachments.length
            ? {
                create: normalizedAttachments,
              }
            : undefined,
        },

        /* -------------------------------------------
           INCLUDE PRODUCT RELATIONS
        ------------------------------------------- */

        include:
          productInclude,
      });

    /* =================================================
       RESPONSE
    ================================================= */

    res
      .status(201)
      .json(serializeProduct(product));

  } catch (error) {
    console.error(
      "Create product error:",
      error
    );

    res.status(500).json({
      message:
        "Failed to create product",

      error:
        process.env.NODE_ENV ===
        "development"
          ? error.message
          : undefined,
    });
  }
};

// =====================================================
// UPDATE PRODUCT
// =====================================================

export const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;

    const productId = Number(id);

    if (!Number.isInteger(productId)) {
      return res.status(400).json({
        message: "Invalid product ID",
      });
    }

    /* =================================================
       MULTIPART FORM DATA
    ================================================= */

    let requestBody = req.body;

    if (req.body?.productData) {
      try {
        requestBody = JSON.parse(
          req.body.productData
        );
      } catch (error) {
        return res.status(400).json({
          message:
            "Invalid product data format",
        });
      }
    }

    const {
      name,
      description,
      unit,
      price,

      // ---------------------------------------------
      // CATEGORY
      // ---------------------------------------------

      categoryId,
      category,
      attachProductCategoryId,

      // ---------------------------------------------
      // MACHINE
      // ---------------------------------------------

      model,

      // ---------------------------------------------
      // SPECIFICATIONS
      // ---------------------------------------------

      effectiveWidth,
      effectiveLength,
      fullWidth,
      sourcePower,
      fullLength,

      // ---------------------------------------------
      // IMAGE
      // ---------------------------------------------

      machineImage,

      // ---------------------------------------------
      // INCLUDED ITEMS
      // ---------------------------------------------

      includedItems,

      // ---------------------------------------------
      // TECHNICAL CONTENT BUILDER
      // ---------------------------------------------

      technicalContentBlocks,
      attachments,
    } = requestBody;

    /* =================================================
       CHECK PRODUCT
    ================================================= */

    const existingProduct =
      await prisma.product.findUnique({
        where: {
          id: productId,
        },
      });

    if (!existingProduct) {
      return res.status(404).json({
        message: "Product not found",
      });
    }

    const normalizedProductType = String(
      requestBody.productType || existingProduct.productType || "MAIN"
    ).trim().toUpperCase();
    if (!["MAIN", "ATTACH"].includes(normalizedProductType)) {
      return res.status(400).json({ message: "Invalid product type" });
    }
    if (
      requestBody.productType &&
      normalizedProductType !== existingProduct.productType
    ) {
      return res.status(400).json({
        message: "Product type cannot be changed after creation",
      });
    }

    if (!name || !String(name).trim()) {
      return res.status(400).json({
        message:
          "Product name is required",
      });
    }

    const priceWasProvided = price !== undefined;
    const priceEntered =
      priceWasProvided && price !== null && String(price).trim() !== "";
    if (normalizedProductType === "MAIN" && !priceEntered) {
      return res.status(400).json({
        message:
          "Product price is required",
      });
    }

    const numericPrice = priceEntered
      ? Number(price)
      : priceWasProvided
        ? 0
        : existingProduct.price;

    if (!Number.isFinite(numericPrice)) {
      return res.status(400).json({
        message:
          "Product price must be a valid number",
      });
    }

    /* =================================================
       MACHINE IMAGE
    ================================================= */

    let finalMachineImage =
      existingProduct.machineImage;

    if (req.file) {
      finalMachineImage =
        `data:${req.file.mimetype};base64,${req.file.buffer.toString(
          "base64"
        )}`;
    }

    else if (
      machineImage !== undefined &&
      machineImage !== null &&
      String(machineImage).trim() !== ""
    ) {
      finalMachineImage =
        String(machineImage).trim();
    }

    /* =================================================
       CATEGORY
    ================================================= */

    let resolvedCategoryId = existingProduct.categoryId;
    let resolvedAttachProductCategoryId =
      existingProduct.attachProductCategoryId;

    if (normalizedProductType === "ATTACH") {
      if (attachProductCategoryId !== undefined) {
        try {
          resolvedAttachProductCategoryId =
            await resolveAttachProductCategoryId(attachProductCategoryId);
        } catch (error) {
          if (error.message === "ATTACH_PRODUCT_CATEGORY_REQUIRED") {
            return res.status(400).json({
              message: "Attach Product Category is required",
            });
          }
          if (error.message === "INVALID_ATTACH_PRODUCT_CATEGORY_ID") {
            return res.status(400).json({
              message: "Invalid Attach Product Category ID",
            });
          }
          if (error.message === "ATTACH_PRODUCT_CATEGORY_NOT_FOUND") {
            return res.status(404).json({
              message: "Attach Product Category not found",
            });
          }
          throw error;
        }
      }

      if (!resolvedAttachProductCategoryId) {
        return res.status(400).json({
          message: "Attach Product Category is required",
        });
      }
    } else if (
      categoryId !== undefined ||
      category !== undefined
    ) {
      try {
        resolvedCategoryId =
          await resolveCategoryId({
            categoryId,
            category,
          });
      } catch (error) {
        if (
          error.message ===
          "INVALID_CATEGORY_ID"
        ) {
          return res.status(400).json({
            message:
              "Invalid category ID",
          });
        }

        if (
          error.message ===
          "CATEGORY_NOT_FOUND"
        ) {
          return res.status(404).json({
            message:
              "Category not found",
          });
        }

        throw error;
      }
    }

    let normalizedAttachments;
    if (Array.isArray(attachments)) {
      try {
        normalizedAttachments = await prepareProductAttachments(
          attachments,
          normalizedProductType
        );
      } catch (error) {
        return res.status(400).json({
          message: "Invalid attached products",
          details: error.message,
        });
      }
    }

    /* =================================================
       UPDATE BASIC PRODUCT DATA
    ================================================= */

    const product =
      await prisma.product.update({
        where: {
          id: productId,
        },

        data: {
          /* -------------------------------------------
             BASIC PRODUCT DATA
          ------------------------------------------- */

          name:
            String(name).trim(),

          description:
            toNullableString(
              description
            ),

          unit:
            toStringValue(
              unit,
              "Nos"
            ) || "Nos",

          price:
            numericPrice,
          priceEntered: priceWasProvided
            ? priceEntered
            : existingProduct.priceEntered,
          productType: normalizedProductType,

          /* -------------------------------------------
             CATEGORY
          ------------------------------------------- */

          categoryId:
            normalizedProductType === "MAIN"
              ? resolvedCategoryId
              : null,
          attachProductCategoryId:
            normalizedProductType === "ATTACH"
              ? resolvedAttachProductCategoryId
              : null,

          /* -------------------------------------------
             MACHINE
          ------------------------------------------- */

          model:
            toNullableString(
              model
            ),

          /* -------------------------------------------
             SPECIFICATIONS
          ------------------------------------------- */

          effectiveWidth:
            normalizedProductType === "ATTACH"
              ? existingProduct.effectiveWidth
              : toNullableString(effectiveWidth),

          effectiveLength:
            normalizedProductType === "ATTACH"
              ? existingProduct.effectiveLength
              : toNullableString(effectiveLength),

          fullWidth:
            normalizedProductType === "ATTACH"
              ? existingProduct.fullWidth
              : toNullableString(fullWidth),

          sourcePower:
            normalizedProductType === "ATTACH"
              ? existingProduct.sourcePower
              : toNullableString(sourcePower),

          fullLength:
            normalizedProductType === "ATTACH"
              ? existingProduct.fullLength
              : toNullableString(fullLength),

          /* -------------------------------------------
             MACHINE IMAGE
          ------------------------------------------- */

          machineImage:
            toNullableString(
              finalMachineImage
            ),
        },
      });

    if (normalizedAttachments) {
      await prisma.productAttachment.deleteMany({
        where: { mainProductId: productId },
      });

      if (normalizedAttachments.length) {
        await prisma.productAttachment.createMany({
          data: normalizedAttachments.map((attachment) => ({
            ...attachment,
            mainProductId: productId,
          })),
        });
      }
    }

    /* =================================================
       INCLUDED ITEMS
    ================================================= */

    /*
     * If includedItems is NOT sent:
     * existing included items remain untouched.
     *
     * If includedItems IS sent:
     * existing items are replaced.
     */

    if (
      normalizedProductType === "MAIN" &&
      Array.isArray(includedItems)
    ) {
      let normalizedIncludedItems;

      try {
        normalizedIncludedItems =
          includedItems
            .filter(
              (item) => item
            )
            .map(
              (item, index) =>
                normalizeIncludedItem(
                  item,
                  index
                )
            );
      } catch (error) {
        return res.status(400).json({
          message:
            "Invalid included item data",

          details:
            error.message,
        });
      }

      /* ---------------------------------------------
         DELETE OLD INCLUDED ITEMS
      --------------------------------------------- */

      await prisma.productIncludedItem.deleteMany({
        where: {
          productId,
        },
      });

      /* ---------------------------------------------
         CREATE NEW INCLUDED ITEMS
      --------------------------------------------- */

      if (
        normalizedIncludedItems.length >
        0
      ) {
        await prisma.productIncludedItem.createMany({
          data:
            normalizedIncludedItems.map(
              (item) => ({
                productId,

                itemNumber:
                  item.itemNumber,

                name:
                  item.name,

                description:
                  item.description,

                quantity:
                  item.quantity,

                unit:
                  item.unit,

                price:
                  item.price,

                status:
                  item.status,
              })
            ),
        });
      }
    }

    /* =================================================
       TECHNICAL CONTENT BLOCKS
    ================================================= */

    /*
     * If technicalContentBlocks is NOT sent:
     * existing technical content remains untouched.
     *
     * If technicalContentBlocks IS sent:
     * existing master blocks are replaced.
     */

    if (
      Array.isArray(
        technicalContentBlocks
      )
    ) {
      let normalizedTechnicalContentBlocks;

      try {
        normalizedTechnicalContentBlocks =
          technicalContentBlocks
            .filter(
              (block) => block
            )
            .map(
              (block, index) =>
                normalizeTechnicalContentBlock(
                  block,
                  index
                )
            );
      } catch (error) {
        return res.status(400).json({
          message:
            "Invalid technical content block data",

          details:
            error.message,
        });
      }

      /* ---------------------------------------------
         DELETE OLD TECHNICAL CONTENT BLOCKS
      --------------------------------------------- */

      await prisma.productTechnicalContentBlock.deleteMany({
        where: {
          productId,
        },
      });

      /* ---------------------------------------------
         CREATE NEW TECHNICAL CONTENT BLOCKS
      --------------------------------------------- */

      if (
        normalizedTechnicalContentBlocks.length >
        0
      ) {
        await prisma.productTechnicalContentBlock.createMany({
          data:
            normalizedTechnicalContentBlocks.map(
              (block, index) => ({
                productId,

                type:
                  block.type,

                sortOrder:
                  block.sortOrder ?? index,

                content:
                  block.content,
              })
            ),
        });
      }
    }

    /* =================================================
       RETURN UPDATED PRODUCT
    ================================================= */

    const updatedProduct =
      await prisma.product.findUnique({
        where: {
          id: productId,
        },

        include:
          productInclude,
      });

    res
      .status(200)
      .json(
        serializeProduct(updatedProduct)
      );

  } catch (error) {
    console.error(
      "Update product error:",
      error
    );

    if (
      error.code ===
      "P2025"
    ) {
      return res.status(404).json({
        message:
          "Product not found",
      });
    }

    res.status(500).json({
      message:
        "Failed to update product",

      error:
        process.env.NODE_ENV ===
        "development"
          ? error.message
          : undefined,
    });
  }
};

// =====================================================
// DELETE PRODUCT
// =====================================================

export const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;

    const productId = Number(id);

    // =================================================
    // VALIDATE ID
    // =================================================

    if (!Number.isInteger(productId)) {
      return res.status(400).json({
        message: "Invalid product ID",
      });
    }

    // =================================================
    // CHECK PRODUCT
    // =================================================

    const product =
      await prisma.product.findUnique({
        where: {
          id: productId,
        },
      });

    if (!product) {
      return res.status(404).json({
        message: "Product not found",
      });
    }

    // =================================================
    // CHECK QUOTATION USAGE
    // =================================================

    const quotationItem =
      await prisma.quotationItem.findFirst({
        where: {
          productId,
        },
      });

    if (quotationItem) {
      return res.status(409).json({
        message:
          "This product cannot be deleted because it is already used in an existing quotation.",
      });
    }

    if (product.productType === "ATTACH") {
      const mainProductLink = await prisma.productAttachment.findFirst({
        where: { attachProductId: productId },
        select: { mainProductId: true },
      });

      if (mainProductLink) {
        return res.status(409).json({
          message:
            "This Attach Product is linked to a Main Product. Detach it from all Main Products before deleting it.",
        });
      }

      await prisma.$transaction(async (transaction) => {
        await transaction.quotationItemAttachment.updateMany({
          where: { sourceProductId: productId },
          data: { sourceProductId: null },
        });
        await transaction.product.delete({
          where: { id: productId },
        });
      });
    } else {
      await prisma.product.delete({
        where: { id: productId },
      });
    }

    // =================================================
    // DELETE PRODUCT
    // =================================================
    //
    // ProductIncludedItem automatically deletes
    // because Product -> IncludedItem has
    // onDelete: Cascade. Estimate attachment snapshots
    // were disconnected from the master in the transaction.
    // =================================================

    res.status(200).json({
      message:
        "Product deleted successfully",
    });
  } catch (error) {
    console.error(
      "Delete product error:",
      error
    );

    // Foreign key
    if (error.code === "P2003") {
      return res.status(409).json({
        message:
          "This product cannot be deleted because it is already used in an existing quotation.",
      });
    }

    // Not found
    if (error.code === "P2025") {
      return res.status(404).json({
        message: "Product not found",
      });
    }

    res.status(500).json({
      message: "Failed to delete product",
    });
  }
};

// =====================================================
// GET INCLUDED ITEMS OF A PRODUCT
// =====================================================

export const getProductIncludedItems = async (
  req,
  res
) => {
  try {
    const productId = Number(
      req.params.id
    );

    if (!Number.isInteger(productId)) {
      return res.status(400).json({
        message: "Invalid product ID",
      });
    }

    const product =
      await prisma.product.findUnique({
        where: {
          id: productId,
        },
      });

    if (!product) {
      return res.status(404).json({
        message: "Product not found",
      });
    }

    const items =
      await prisma.productIncludedItem.findMany({
        where: {
          productId,
        },

        orderBy: [
          {
            itemNumber: "asc",
          },
          {
            id: "asc",
          },
        ],
      });

    res.status(200).json(items);
  } catch (error) {
    console.error(
      "Get included items error:",
      error
    );

    res.status(500).json({
      message:
        "Failed to fetch included items",
    });
  }
};

// =====================================================
// ADD INCLUDED ITEM
// =====================================================

export const addProductIncludedItem = async (
  req,
  res
) => {
  try {
    const productId = Number(
      req.params.id
    );

    if (!Number.isInteger(productId)) {
      return res.status(400).json({
        message: "Invalid product ID",
      });
    }

    const product =
      await prisma.product.findUnique({
        where: {
          id: productId,
        },
      });

    if (!product) {
      return res.status(404).json({
        message: "Product not found",
      });
    }

    const {
      itemNumber,
      name,
      description,
      quantity,
      unit,
      price,
      status,
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({
        message:
          "Included item name is required",
      });
    }

    const numericPrice =
      price === "" ||
      price === undefined ||
      price === null
        ? 0
        : Number(price);

    if (!Number.isFinite(numericPrice)) {
      return res.status(400).json({
        message:
          "Included item price must be a valid number",
      });
    }

    const item =
      await prisma.productIncludedItem.create({
        data: {
          productId,

          itemNumber:
            itemNumber === undefined ||
            itemNumber === null ||
            itemNumber === ""
              ? null
              : Number(itemNumber),

          name:
            String(name).trim(),

          description:
            toNullableString(
              description
            ),

          quantity:
            quantity === undefined ||
            quantity === null ||
            quantity === ""
              ? null
              : toQuantity(
                  quantity,
                  1
                ),

          unit:
            toNullableString(unit),

          price:
            numericPrice,

          status:
            toStringValue(
              status,
              "Included"
            ) ||
            "Included",
        },
      });

    res.status(201).json(item);
  } catch (error) {
    console.error(
      "Add included item error:",
      error
    );

    res.status(500).json({
      message:
        "Failed to add included item",
    });
  }
};

// =====================================================
// UPDATE INCLUDED ITEM
// =====================================================

export const updateProductIncludedItem =
  async (req, res) => {
    try {
      const itemId = Number(
        req.params.itemId
      );

      if (!Number.isInteger(itemId)) {
        return res.status(400).json({
          message:
            "Invalid included item ID",
        });
      }

      const existingItem =
        await prisma.productIncludedItem.findUnique({
          where: {
            id: itemId,
          },
        });

      if (!existingItem) {
        return res.status(404).json({
          message:
            "Included item not found",
        });
      }

      const {
        itemNumber,
        name,
        description,
        quantity,
        unit,
        price,
        status,
      } = req.body;

      if (
        !name ||
        !String(name).trim()
      ) {
        return res.status(400).json({
          message:
            "Included item name is required",
        });
      }

      const numericPrice =
        price === "" ||
        price === undefined ||
        price === null
          ? 0
          : Number(price);

      if (!Number.isFinite(numericPrice)) {
        return res.status(400).json({
          message:
            "Included item price must be a valid number",
        });
      }

      const item =
        await prisma.productIncludedItem.update({
          where: {
            id: itemId,
          },

          data: {
            itemNumber:
              itemNumber === undefined ||
              itemNumber === null ||
              itemNumber === ""
                ? null
                : Number(itemNumber),

            name:
              String(name).trim(),

            description:
              toNullableString(
                description
              ),

            quantity:
              quantity === undefined ||
              quantity === null ||
              quantity === ""
                ? null
                : toQuantity(
                    quantity,
                    1
                  ),

            unit:
              toNullableString(unit),

            price:
              numericPrice,

            status:
              toStringValue(
                status,
                "Included"
              ) ||
              "Included",
          },
        });

      res.status(200).json(item);
    } catch (error) {
      console.error(
        "Update included item error:",
        error
      );

      if (error.code === "P2025") {
        return res.status(404).json({
          message:
            "Included item not found",
        });
      }

      res.status(500).json({
        message:
          "Failed to update included item",
      });
    }
  };

// =====================================================
// DELETE INCLUDED ITEM
// =====================================================

export const deleteProductIncludedItem =
  async (req, res) => {
    try {
      const itemId = Number(
        req.params.itemId
      );

      if (!Number.isInteger(itemId)) {
        return res.status(400).json({
          message:
            "Invalid included item ID",
        });
      }

      const existingItem =
        await prisma.productIncludedItem.findUnique({
          where: {
            id: itemId,
          },
        });

      if (!existingItem) {
        return res.status(404).json({
          message:
            "Included item not found",
        });
      }

      await prisma.productIncludedItem.delete({
        where: {
          id: itemId,
        },
      });

      res.status(200).json({
        message:
          "Included item deleted successfully",
      });
    } catch (error) {
      console.error(
        "Delete included item error:",
        error
      );

      if (error.code === "P2025") {
        return res.status(404).json({
          message:
            "Included item not found",
        });
      }

      res.status(500).json({
        message:
          "Failed to delete included item",
      });
    }
  };