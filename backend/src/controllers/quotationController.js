import prisma from "../config/database.js";

const DEFAULT_SALESPERSON_NAME = "AJAY SURYA";
const DEFAULT_SALESPERSON_MOBILE = "+91 96252 11358";
const DEFAULT_TIME_OF_SHIPMENT =
  "45 Days After Receipt of Your Firm Order with Advance Payment";
const DEFAULT_TERMS_OF_PAYMENT =
  "100% Advance Payment with All Applicable Taxes Before Dispatch.";
const DEFAULT_QUOTATION_HEADING = "ESTIMATE";
const MAX_QUOTATION_HEADING_LENGTH = 60;

const validateQuotationHeading = (value) => {
  if (value === undefined || value === null) {
    return { value: DEFAULT_QUOTATION_HEADING };
  }
  if (typeof value !== "string") {
    return { error: "Quotation heading must be text" };
  }

  const heading = value.trim() || DEFAULT_QUOTATION_HEADING;
  if (heading.length > MAX_QUOTATION_HEADING_LENGTH) {
    return {
      error: `Quotation heading must be ${MAX_QUOTATION_HEADING_LENGTH} characters or fewer`,
    };
  }

  return { value: heading };
};

// =====================================================
// HELPERS
// =====================================================

const generateQuotationNumber = async () => {
  const last = await prisma.quotation.findFirst({
    orderBy: { id: "desc" },
    select: { quotationNumber: true },
  });

  const n = last
    ? Number(last.quotationNumber.replace("QTN-", ""))
    : 0;

  return `QTN-${String(Number.isFinite(n) ? n + 1 : 1).padStart(4, "0")}`;
};

const normalizeJSON = (value) => {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string") {
    try {
      JSON.parse(value);
      return value;
    } catch {
      return JSON.stringify(value);
    }
  }
  try {
    return JSON.stringify(value);
  } catch (error) {
    console.error("JSON stringify error:", error);
    return null;
  }
};

const parseJSON = (value) => {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return value;

  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

const normalizeQuotationSpecifications = (value) => {
  const parsed = parseJSON(value);
  const specifications = Array.isArray(parsed)
    ? parsed
        .filter((spec) => spec && typeof spec === "object")
        .map((spec) => {
          const label = String(spec.label ?? spec.name ?? "").trim();
          const normalizedLabel = label.toLowerCase();
          return {
            ...spec,
            label:
              normalizedLabel === "plate thickness"
                ? "Full Width"
                : normalizedLabel === "melting point"
                  ? "Full Length"
                  : label,
          };
        })
    : [];
  return specifications;
};

// =====================================================
// TECHNICAL CONTENT BLOCK
// =====================================================

const normalizeTechnicalBlock = (block, index = 0) => {
  if (!block || typeof block !== "object" || Array.isArray(block))
    throw new Error(`INVALID_TECHNICAL_CONTENT_BLOCK_${index + 1}`);

  const type = String(block.type ?? "").trim();
  if (!type)
    throw new Error(`TECHNICAL_CONTENT_BLOCK_TYPE_REQUIRED_${index + 1}`);

  let content = block.content ?? {};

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
      content = JSON.stringify(content);
    } catch {
      throw new Error(
        `INVALID_TECHNICAL_CONTENT_BLOCK_CONTENT_${index + 1}`
      );
    }
  }

  const sortOrder =
    block.sortOrder === undefined ||
    block.sortOrder === null ||
    block.sortOrder === ""
      ? index
      : Number(block.sortOrder);

  if (!Number.isFinite(sortOrder))
    throw new Error(
      `INVALID_TECHNICAL_CONTENT_BLOCK_SORT_ORDER_${index + 1}`
    );

  return { type, sortOrder, content };
};

const prepareTechnicalContentBlocks = async (item, existingItem = null) => {
  if (Array.isArray(item?.technicalContentBlocks)) {
    return item.technicalContentBlocks
      .filter(Boolean)
      .map(normalizeTechnicalBlock);
  }

  if (existingItem?.technicalContentBlocks) {
    return Array.isArray(existingItem.technicalContentBlocks)
      ? existingItem.technicalContentBlocks
          .filter(Boolean)
          .map(normalizeTechnicalBlock)
      : [];
  }

  const productId = Number(item?.productId);
  if (!Number.isInteger(productId) || productId <= 0) return [];

  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: {
      technicalContentBlocks: {
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      },
    },
  });

  return product?.technicalContentBlocks?.map(normalizeTechnicalBlock) || [];
};

const parseSnapshotValue = (value, fallback) => {
  const parsed = parseJSON(value);
  return parsed === null || parsed === undefined ? fallback : parsed;
};

const prepareQuotationAttachments = async (item, existingItem = null) => {
  let attachments = Array.isArray(item?.attachments)
    ? item.attachments
    : (existingItem?.attachments || []).map((attachment) => ({
        sourceProductId: attachment.sourceProductId,
        productName: attachment.productName,
        model: attachment.model,
        categoryName: attachment.categoryName,
        description: attachment.description,
        machineImage: attachment.machineImage,
        specifications: parseSnapshotValue(attachment.specifications, []),
        includedItems: parseSnapshotValue(attachment.includedItems, []),
        technicalContentBlocks: parseSnapshotValue(
          attachment.technicalContentBlocks,
          []
        ),
        quantity: attachment.quantity,
        unit: attachment.unit,
        unitPrice: attachment.unitPrice,
        includeTechnicalContent: attachment.includeTechnicalContent,
        chargeSeparately: attachment.chargeSeparately,
        sortOrder: attachment.sortOrder,
      }));

  const normalized = attachments.map((attachment, index) => {
    const productName = String(attachment?.productName || "").trim();
    const quantity = Number(attachment?.quantity ?? 1);
    const unitPrice =
      attachment?.unitPrice === "" ||
      attachment?.unitPrice === null ||
      attachment?.unitPrice === undefined
        ? null
        : Number(attachment.unitPrice);
    const sourceProductId =
      attachment?.sourceProductId === null ||
      attachment?.sourceProductId === undefined ||
      attachment?.sourceProductId === ""
        ? null
        : Number(attachment.sourceProductId);

    if (!productName) {
      throw new Error(`ATTACH_PRODUCT_NAME_REQUIRED_${index + 1}`);
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new Error(`INVALID_ATTACH_PRODUCT_QUANTITY_${index + 1}`);
    }
    if (unitPrice !== null && (!Number.isFinite(unitPrice) || unitPrice < 0)) {
      throw new Error(`INVALID_ATTACH_PRODUCT_PRICE_${index + 1}`);
    }
    if (sourceProductId !== null && (!Number.isInteger(sourceProductId) || sourceProductId <= 0)) {
      throw new Error(`INVALID_ATTACH_PRODUCT_ID_${index + 1}`);
    }

    const technicalContentBlocks = Array.isArray(attachment.technicalContentBlocks)
      ? attachment.technicalContentBlocks
          .filter(Boolean)
          .map(normalizeTechnicalBlock)
      : [];

    return {
      sourceProductId,
      productName,
      model: attachment.model ? String(attachment.model).trim() : null,
      categoryName: attachment.categoryName
        ? String(attachment.categoryName).trim()
        : null,
      description: attachment.description
        ? String(attachment.description).trim()
        : null,
      machineImage: attachment.machineImage || null,
      specifications: normalizeJSON(attachment.specifications ?? []),
      includedItems: normalizeJSON(attachment.includedItems ?? []),
      technicalContentBlocks: normalizeJSON(technicalContentBlocks),
      quantity,
      unit: attachment.unit ? String(attachment.unit).trim() : null,
      unitPrice,
      amount: unitPrice > 0 ? quantity * unitPrice : 0,
      includeTechnicalContent: attachment.includeTechnicalContent !== false,
      chargeSeparately: attachment.chargeSeparately === true,
      sortOrder: Number.isFinite(Number(attachment.sortOrder))
        ? Number(attachment.sortOrder)
        : index,
    };
  });

  const sourceIds = normalized
    .map((attachment) => attachment.sourceProductId)
    .filter((id) => id !== null);
  if (new Set(sourceIds).size !== sourceIds.length) {
    throw new Error("DUPLICATE_ATTACH_PRODUCT");
  }
  if (sourceIds.length) {
    const masterProducts = await prisma.product.findMany({
      where: { id: { in: sourceIds }, productType: "ATTACH" },
      select: { id: true },
    });
    if (masterProducts.length !== sourceIds.length) {
      throw new Error("ATTACH_PRODUCT_NOT_FOUND");
    }
  }

  return normalized;
};

// =====================================================
// QUOTATION ITEMS
// =====================================================

const validateQuotationItem = (item, index) => {
  const productId = Number(item?.productId);

  if (!item || typeof item !== "object")
    throw new Error(`INVALID_QUOTATION_ITEM_${index + 1}`);

  if (!Number.isInteger(productId) || productId <= 0)
    throw new Error(`INVALID_PRODUCT_ID_${index + 1}`);

  return productId;
};

const prepareQuotationItems = async (items, options = {}) => {
  const result = [];
  const existingItems = Array.isArray(options.existingItems)
    ? options.existingItems
    : [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const productId = validateQuotationItem(item, i);
    const mainProduct = await prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, productType: true },
    });
    if (!mainProduct || mainProduct.productType === "ATTACH") {
      throw new Error(`INVALID_MAIN_PRODUCT_ID_${i + 1}`);
    }
    const existingItem = existingItems[i] ?? null;
    const blocks = await prepareTechnicalContentBlocks(item, existingItem);
    const attachments = await prepareQuotationAttachments(item, existingItem);

    const hasProductName = item.productName !== undefined;
    const hasModel = item.model !== undefined;
    const hasMachineImage = item.machineImage !== undefined;
    const hasSpecifications = item.specifications !== undefined;
    const hasIncludedItems = item.includedItems !== undefined;
    const hasDescription = item.description !== undefined;
    const hasUnitPrice = item.unitPrice !== undefined;

    let master = null;
    const requiresMaster =
      options.mode !== "update" &&
      (!hasProductName ||
        !hasModel ||
        !hasMachineImage ||
        !hasSpecifications ||
        !hasIncludedItems ||
        !hasDescription ||
        !hasUnitPrice ||
        blocks.length === 0);

    if (requiresMaster) {
      master = await prisma.product.findUnique({
        where: { id: productId },
        include: {
          includedItems: true,
          technicalContentBlocks: {
            orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          },
        },
      });
    }

    const masterSpecifications = master
      ? [
          ...(master.effectiveWidth
            ? [{ label: "Effective Width", value: master.effectiveWidth }]
            : []),
          ...(master.effectiveLength
            ? [{ label: "Effective Length", value: master.effectiveLength }]
            : []),
          ...(master.fullWidth
            ? [{ label: "Full Width", value: master.fullWidth }]
            : []),
          ...(master.sourcePower
            ? [{ label: "Source Power", value: master.sourcePower }]
            : []),
          ...(master.fullLength
            ? [{ label: "Full Length", value: master.fullLength }]
            : []),
        ]
      : [];

    result.push({
      productId,
      productName:
        options.mode === "update"
          ? (hasProductName ? (item.productName ?? item.product ?? item.name ?? null) : (existingItem?.productName ?? null))
          : (item.productName ?? item.product ?? item.name ?? master?.name ?? null),
      model:
        options.mode === "update"
          ? (hasModel ? (item.model ?? null) : (existingItem?.model ?? null))
          : (item.model ?? master?.model ?? master?.name ?? null),
      machineImage:
        options.mode === "update"
          ? (hasMachineImage ? (item.machineImage ?? null) : (existingItem?.machineImage ?? null))
          : (item.machineImage ?? master?.machineImage ?? null),
      specifications: normalizeJSON(
        options.mode === "update"
          ? (hasSpecifications
              ? normalizeQuotationSpecifications(item.specifications)
              : parseJSON(existingItem?.specifications) ?? [])
          : (hasSpecifications
              ? normalizeQuotationSpecifications(item.specifications)
              : masterSpecifications)
      ),
      includedItems: normalizeJSON(
        options.mode === "update"
          ? (hasIncludedItems
              ? item.includedItems
              : parseJSON(existingItem?.includedItems) ?? [])
          : (hasIncludedItems
              ? item.includedItems
              : (master?.includedItems ?? []))
      ),
      description:
        options.mode === "update"
          ? (hasDescription ? (item.description || null) : (existingItem?.description ?? null))
          : (item.description || master?.description || null),
      quantity: Number(item.quantity || existingItem?.quantity || 0),
      unitPrice:
        options.mode === "update"
          ? (hasUnitPrice ? Number(item.unitPrice || 0) : Number(existingItem?.unitPrice || 0))
          : Number(item.unitPrice ?? master?.price ?? 0),
      amount: Number(item.amount || 0),

      technicalContentBlocks: blocks.length
        ? {
            create: blocks.map((block, index) => ({
              type: block.type,
              sortOrder: block.sortOrder ?? index,
              content: block.content,
            })),
          }
        : undefined,

      attachments: attachments.length
        ? {
            create: attachments,
          }
        : undefined,
    });
  }

  return result;
};

// =====================================================
// ADDITIONAL ITEMS
// =====================================================

const prepareAdditionalItems = (items, attachmentItems = []) => [
  ...(Array.isArray(items)
    ? items.map((item) => ({
        additionalItemId: item.additionalItemId
          ? Number(item.additionalItemId)
          : null,
        name: item.name?.trim() || "Additional Item",
        description: item.description?.trim() || null,
        quantity: Number(item.quantity || 1),
        unit: item.unit?.trim() || null,
        unitPrice: Number(item.unitPrice || 0),
        amount: Number(item.amount || 0),
        isAttachment: false,
      }))
    : []),
  ...attachmentItems,
];

const getPricedAttachmentRows = (quotationItems) =>
  quotationItems.flatMap((item) =>
    (item.attachments?.create || [])
      .filter(
        (attachment) =>
          attachment.chargeSeparately && attachment.unitPrice > 0
      )
      .map((attachment) => ({
        additionalItemId: null,
        name: attachment.productName,
        description: [attachment.model, attachment.description]
          .filter(Boolean)
          .join(" — ") || null,
        quantity: attachment.quantity,
        unit: attachment.unit,
        unitPrice: attachment.unitPrice,
        amount: attachment.quantity * attachment.unitPrice,
        isAttachment: true,
      }))
  );

// =====================================================
// RESPONSE FORMATTER
// =====================================================

const formatQuotation = (quotation) => {
  if (!quotation) return null;
  const { createdByUserId: _creatorId, ...publicQuotation } = quotation;

  return {
    ...publicQuotation,
    quotationHeading:
      publicQuotation.quotationHeading || DEFAULT_QUOTATION_HEADING,

    items: Array.isArray(quotation.items)
      ? quotation.items.map((item) => ({
          ...item,
          specifications: parseJSON(item.specifications),
          includedItems: parseJSON(item.includedItems),

          technicalContentBlocks: Array.isArray(
            item.technicalContentBlocks
          )
            ? item.technicalContentBlocks.map((block) => ({
                ...block,
                content: parseJSON(block.content),
              }))
            : [],
          attachments: Array.isArray(item.attachments)
            ? item.attachments.map((attachment) => ({
                ...attachment,
                specifications: parseSnapshotValue(
                  attachment.specifications,
                  []
                ),
                includedItems: parseSnapshotValue(
                  attachment.includedItems,
                  []
                ),
                technicalContentBlocks: parseSnapshotValue(
                  attachment.technicalContentBlocks,
                  []
                ),
              }))
            : [],
        }))
      : [],

    additionalItems: Array.isArray(quotation.additionalItems)
      ? quotation.additionalItems
      : [],
  };
};

const formatQuotationForUser = (quotation, user) => ({
  ...formatQuotation(quotation),
  canEdit:
    user.role === "SUPER_ADMIN" ||
    (quotation.createdByUserId === user.id &&
      Date.now() - new Date(quotation.createdAt).getTime() < 12 * 60 * 60 * 1000),
});

// =====================================================
// PRISMA INCLUDE
// =====================================================

const quotationInclude = {
  customer: true,

  items: {
    include: {
      product: {
        select: {
          id: true,
          name: true,
          description: true,
        },
      },

      technicalContentBlocks: {
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      },
      attachments: {
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      },
    },
  },

  additionalItems: {
    include: {
      additionalItem: true,
    },
  },
};

const addProductImageFallback = async (quotation) => {
  if (!quotation || !Array.isArray(quotation.items)) return quotation;

  const productIdsNeedingImages = [
    ...new Set(
      quotation.items
        .filter((item) => !item.machineImage && item.productId)
        .map((item) => item.productId)
    ),
  ];
  if (!productIdsNeedingImages.length) return quotation;

  const products = await prisma.product.findMany({
    where: { id: { in: productIdsNeedingImages } },
    select: { id: true, machineImage: true },
  });
  const productImages = new Map(
    products.map((product) => [product.id, product.machineImage])
  );

  return {
    ...quotation,
    items: quotation.items.map((item) => {
      if (item.machineImage || !item.product) return item;
      return {
        ...item,
        product: {
          ...item.product,
          machineImage: productImages.get(item.productId) || null,
        },
      };
    }),
  };
};

const loadQuotationForResponse = async (id) => {
  const quotation = await prisma.quotation.findUnique({
    where: { id },
    include: quotationInclude,
  });
  return addProductImageFallback(quotation);
};

// =====================================================
// CREATE QUOTATION
// =====================================================

export const createQuotation = async (req, res) => {
  try {
    const {
      date,
      validUntil,
      quotationHeading: requestedQuotationHeading,
      customerName,
      company,
      phone,
      email,
      gstin,
      address,
      items,
      additionalItems,
      subtotal,
      discount,
      gst,
      grandTotal,
      salespersonId,
      salespersonName,
      salespersonMobile,
      timeOfShipment,
      termsOfPayment,
      amountInWords,
      terms,
      notes,
    } = req.body;

    if (!customerName?.trim())
      return res.status(400).json({
        message: "Customer name is required",
      });

    if (!date)
      return res.status(400).json({
        message: "Quotation date is required",
      });

    const headingResult = validateQuotationHeading(
      requestedQuotationHeading
    );
    if (headingResult.error) {
      return res.status(400).json({ message: headingResult.error });
    }

    if (!Array.isArray(items) || !items.length)
      return res.status(400).json({
        message: "At least one item is required",
      });

    let selectedSalesperson = null;
    if (salespersonId !== undefined && salespersonId !== null && salespersonId !== "") {
      const parsedSalespersonId = Number(salespersonId);
      if (!Number.isInteger(parsedSalespersonId) || parsedSalespersonId <= 0) {
        return res.status(400).json({ message: "Invalid salesperson ID" });
      }

      selectedSalesperson = await prisma.salesperson.findUnique({
        where: { id: parsedSalespersonId },
      });
      if (!selectedSalesperson) {
        return res.status(400).json({ message: "Selected salesperson was not found" });
      }
    }

    const quotationNumber = await generateQuotationNumber();
    const quotationItems = await prepareQuotationItems(items);
    const quotationAdditionalItems = prepareAdditionalItems(
      additionalItems,
      getPricedAttachmentRows(quotationItems)
    );

    const createdQuotation = await prisma.$transaction(async (tx) => {
      let customer = null;

      if (email?.trim()) {
        customer = await tx.customer.findFirst({
          where: { email: email.trim() },
        });
      }

      if (!customer && phone?.trim()) {
        customer = await tx.customer.findFirst({
          where: { phone: phone.trim() },
        });
      }

      const customerData = {
        name: customerName.trim(),
        company: company?.trim() || null,
        phone: phone?.trim() || null,
        email: email?.trim() || null,
        gstin: gstin?.trim() || null,
        address: address?.trim() || null,
      };

      customer
        ? await tx.customer.update({
            where: { id: customer.id },
            data: customerData,
          })
        : (customer = await tx.customer.create({
            data: customerData,
          }));

      return tx.quotation.create({
        data: {
          quotationNumber,
          quotationHeading: headingResult.value,
          date: new Date(date),
          validUntil: validUntil ? new Date(validUntil) : null,
          customerId: customer.id,
          createdByUserId: req.user.id,
          statusUpdatedByUserId: req.user.id,

          subtotal: Number(subtotal || 0),
          discount: Number(discount || 0),
          gst: Number(gst || 0),
          grandTotal: Number(grandTotal || 0),

          salespersonId: selectedSalesperson?.id ?? null,
          salespersonName:
            selectedSalesperson?.name ??
            salespersonName ??
            DEFAULT_SALESPERSON_NAME,
          salespersonMobile:
            selectedSalesperson?.mobile ??
            salespersonMobile ??
            DEFAULT_SALESPERSON_MOBILE,
          timeOfShipment:
            timeOfShipment ?? DEFAULT_TIME_OF_SHIPMENT,
          termsOfPayment:
            termsOfPayment ?? DEFAULT_TERMS_OF_PAYMENT,

          amountInWords: amountInWords || null,
          terms: terms || null,
          notes: notes || null,

          items: {
            create: quotationItems,
          },

          additionalItems: quotationAdditionalItems.length
            ? {
                create: quotationAdditionalItems,
              }
            : undefined,
        },
      });
    }, { timeout: 15000 });

    const quotation = await loadQuotationForResponse(
      createdQuotation.id
    );
    if (!quotation) {
      throw new Error("Created quotation could not be loaded");
    }

    return res.status(201).json({
      message: "Quotation created successfully",
      quotation: formatQuotationForUser(quotation, req.user),
    });
  } catch (error) {
    console.error("Create quotation error:", error);

    return res.status(500).json({
      message: "Failed to create quotation",
      error: error.message,
    });
  }
};

// =====================================================
// GET ALL QUOTATIONS
// =====================================================

export const getQuotations = async (req, res) => {
  try {
    const quotations = await prisma.quotation.findMany({
      where:
        req.user.role === "SUPER_ADMIN"
          ? undefined
          : { createdByUserId: req.user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        quotationNumber: true,
        date: true,
        createdAt: true,
        createdByUserId: true,
        grandTotal: true,
        customer: {
          select: {
            name: true,
            company: true,
            phone: true,
          },
        },
      },
    });

    return res.status(200).json(
      quotations.map((quotation) => ({
        id: quotation.id,
        quotationNumber: quotation.quotationNumber,
        date: quotation.date,
        createdAt: quotation.createdAt,
        grandTotal: quotation.grandTotal,
        customer: quotation.customer,
        canEdit:
          req.user.role === "SUPER_ADMIN" ||
          (quotation.createdByUserId === req.user.id &&
            Date.now() - new Date(quotation.createdAt).getTime() <
              12 * 60 * 60 * 1000),
      }))
    );
  } catch (error) {
    console.error("Get quotations error:", error);

    return res.status(500).json({
      message: "Failed to fetch quotations",
      error: error.message,
    });
  }
};

export const getDashboardSummary = async (req, res) => {
  try {
    const quotationWhere =
      req.user.role === "SUPER_ADMIN"
        ? undefined
        : { createdByUserId: req.user.id };

    const [quotationAggregate, recentQuotations, totalProducts] =
      await Promise.all([
        prisma.quotation.aggregate({
          where: quotationWhere,
          _count: { _all: true },
          _sum: { grandTotal: true },
        }),
        prisma.quotation.findMany({
          where: quotationWhere,
          orderBy: { createdAt: "desc" },
          take: 5,
          select: {
            id: true,
            quotationNumber: true,
            date: true,
            createdAt: true,
            grandTotal: true,
            customer: {
              select: { name: true },
            },
          },
        }),
        prisma.product.count(),
      ]);

    return res.status(200).json({
      totalQuotations: quotationAggregate._count._all,
      totalProducts,
      totalValue: quotationAggregate._sum.grandTotal || 0,
      recentQuotations,
    });
  } catch (error) {
    console.error("Dashboard summary error:", error);

    return res.status(500).json({
      message: "Failed to fetch dashboard summary",
      error: error.message,
    });
  }
};

// =====================================================
// GET SINGLE QUOTATION
// =====================================================

export const getQuotationById = async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0)
      return res.status(400).json({
        message: "Invalid quotation ID",
      });

    const quotation = await prisma.quotation.findUnique({
      where: { id },
      include: quotationInclude,
    });

    if (
      !quotation ||
      (req.user.role !== "SUPER_ADMIN" &&
        quotation.createdByUserId !== req.user.id)
    )
      return res.status(404).json({
        message: "Quotation not found",
      });

    const quotationWithImageFallback =
      await addProductImageFallback(quotation);

    return res.status(200).json(
      formatQuotationForUser(quotationWithImageFallback, req.user)
    );
  } catch (error) {
    console.error("Get quotation by ID error:", error);

    return res.status(500).json({
      message: "Failed to fetch quotation",
      error: error.message,
    });
  }
};

// =====================================================
// REFRESH QUOTATION ITEM FROM MASTER PRODUCT
// =====================================================

export const refreshQuotationItemFromMaster = async (req, res) => {
  try {
    const quotationId = Number(req.params.id);
    const quotationItemId = Number(req.params.itemId);

    if (!Number.isInteger(quotationId) || quotationId <= 0 ||
        !Number.isInteger(quotationItemId) || quotationItemId <= 0) {
      return res.status(400).json({ message: "Invalid quotation or item ID" });
    }

    const quotation = await prisma.quotation.findUnique({
      where: { id: quotationId },
      include: {
        items: {
          where: { id: quotationItemId },
        },
      },
    });

    if (
      !quotation ||
      (req.user.role !== "SUPER_ADMIN" &&
        quotation.createdByUserId !== req.user.id)
    ) {
      return res.status(404).json({ message: "Quotation not found" });
    }

    const existingItem = quotation.items[0];
    if (!existingItem) {
      return res.status(404).json({ message: "Quotation item not found" });
    }

    const master = await prisma.product.findUnique({
      where: { id: existingItem.productId },
      include: {
        includedItems: true,
        technicalContentBlocks: {
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        },
      },
    });

    if (!master) {
      return res.status(404).json({ message: "Linked master product not found" });
    }

    const specifications = [
      ...(master.effectiveWidth
        ? [{ label: "Effective Width", value: master.effectiveWidth }]
        : []),
      ...(master.effectiveLength
        ? [{ label: "Effective Length", value: master.effectiveLength }]
        : []),
      ...(master.fullWidth
        ? [{ label: "Full Width", value: master.fullWidth }]
        : []),
      ...(master.sourcePower
        ? [{ label: "Source Power", value: master.sourcePower }]
        : []),
      ...(master.fullLength
        ? [{ label: "Full Length", value: master.fullLength }]
        : []),
    ];

    const refreshed = await prisma.$transaction(async (tx) => {
      await tx.quotationTechnicalContentBlock.deleteMany({
        where: { quotationItemId: existingItem.id },
      });

      return tx.quotationItem.update({
        where: { id: existingItem.id },
        data: {
          productName: master.name,
          model: master.model ?? master.name,
          machineImage: master.machineImage,
          description: master.description,
          specifications: normalizeJSON(specifications),
          includedItems: normalizeJSON(
            master.includedItems.map((includedItem, index) => ({
              itemNumber: includedItem.itemNumber ?? index + 1,
              name: includedItem.name,
              description: includedItem.description,
              quantity: includedItem.quantity,
              unit: includedItem.unit,
              price: includedItem.price,
              status: includedItem.status,
            }))
          ),
          unitPrice: master.price,
          amount: Number(existingItem.quantity || 0) * Number(master.price || 0),
          technicalContentBlocks: {
            create: master.technicalContentBlocks.map((block, index) => ({
              type: block.type,
              sortOrder: block.sortOrder ?? index,
              content: block.content,
            })),
          },
        },
        include: {
          technicalContentBlocks: {
            orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          },
        },
      });
    });

    return res.status(200).json({
      message: "Quotation item refreshed from master product",
      item: formatQuotation({
        items: [refreshed],
      }).items[0],
    });
  } catch (error) {
    console.error("Refresh quotation item error:", error);
    return res.status(500).json({
      message: "Failed to refresh quotation item",
      error: error.message,
    });
  }
};

// =====================================================
// UPDATE QUOTATION
// =====================================================

export const updateQuotation = async (req, res) => {
  try {
    const id = Number(req.params.id);

    const {
      date,
      validUntil,
      quotationHeading: requestedQuotationHeading,
      customerName,
      company,
      phone,
      email,
      gstin,
      address,
      items,
      additionalItems,
      subtotal,
      discount,
      gst,
      grandTotal,
      salespersonId,
      salespersonName,
      salespersonMobile,
      timeOfShipment,
      termsOfPayment,
      amountInWords,
      terms,
      notes,
    } = req.body;

    if (!Number.isInteger(id) || id <= 0)
      return res.status(400).json({
        message: "Invalid quotation ID",
      });

    if (!customerName?.trim())
      return res.status(400).json({
        message: "Customer name is required",
      });

    if (!date)
      return res.status(400).json({
        message: "Quotation date is required",
      });

    if (!Array.isArray(items))
      return res.status(400).json({
        message: "Quotation items are required",
      });

    const existingQuotation = await prisma.quotation.findUnique({
      where: { id },
      include: {
        items: {
          include: {
            technicalContentBlocks: {
              orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
            },
            attachments: {
              orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
            },
          },
          orderBy: [{ id: "asc" }],
        },
      },
    });

    if (!existingQuotation)
      return res.status(404).json({
        message: "Quotation not found",
      });

    if (req.user.role !== "SUPER_ADMIN") {
      if (existingQuotation.createdByUserId !== req.user.id) {
        return res.status(404).json({ message: "Quotation not found" });
      }
      if (
        Date.now() - new Date(existingQuotation.createdAt).getTime() >=
        12 * 60 * 60 * 1000
      ) {
        return res.status(403).json({
          message: "Estimates can only be edited within 12 hours of creation",
        });
      }
    }

    let resolvedQuotationHeading =
      existingQuotation.quotationHeading || DEFAULT_QUOTATION_HEADING;
    if (Object.prototype.hasOwnProperty.call(req.body, "quotationHeading")) {
      const headingResult = validateQuotationHeading(
        requestedQuotationHeading
      );
      if (headingResult.error) {
        return res.status(400).json({ message: headingResult.error });
      }
      resolvedQuotationHeading = headingResult.value;
    }

    const salespersonProvided = Object.prototype.hasOwnProperty.call(
      req.body,
      "salespersonId"
    );
    let requestedSalespersonId = null;
    let selectedSalesperson = null;
    if (salespersonProvided && salespersonId !== null && salespersonId !== "") {
      requestedSalespersonId = Number(salespersonId);
      if (!Number.isInteger(requestedSalespersonId) || requestedSalespersonId <= 0) {
        return res.status(400).json({ message: "Invalid salesperson ID" });
      }

      selectedSalesperson = await prisma.salesperson.findUnique({
        where: { id: requestedSalespersonId },
      });
      if (!selectedSalesperson) {
        return res.status(400).json({ message: "Selected salesperson was not found" });
      }
    }

    const salespersonChanged =
      salespersonProvided &&
      requestedSalespersonId !== existingQuotation.salespersonId;

    const quotationItems = await prepareQuotationItems(items, {
      mode: "update",
      existingItems: existingQuotation.items,
    });
    const quotationAdditionalItems = prepareAdditionalItems(
      additionalItems,
      getPricedAttachmentRows(quotationItems)
    );

    const updatedQuotation = await prisma.$transaction(async (tx) => {
      await tx.customer.update({
        where: { id: existingQuotation.customerId },
        data: {
          name: customerName.trim(),
          company: company?.trim() || null,
          phone: phone?.trim() || null,
          email: email?.trim() || null,
          gstin: gstin?.trim() || null,
          address: address?.trim() || null,
        },
      });

      // Technical blocks are children of quotation items.
      // Cascade delete removes old blocks automatically.
      await tx.quotationItem.deleteMany({
        where: { quotationId: id },
      });

      await tx.quotationAdditionalItem.deleteMany({
        where: { quotationId: id },
      });

      return tx.quotation.update({
        where: { id },

        data: {
          quotationHeading: resolvedQuotationHeading,
          date: new Date(date),
          validUntil: validUntil ? new Date(validUntil) : null,

          subtotal: Number(subtotal || 0),
          discount: Number(discount || 0),
          gst: Number(gst || 0),
          grandTotal: Number(grandTotal || 0),

          salespersonId:
            salespersonProvided
              ? requestedSalespersonId
              : existingQuotation.salespersonId,
          salespersonName:
            (salespersonChanged && selectedSalesperson
              ? selectedSalesperson.name
              : salespersonName) ??
            existingQuotation.salespersonName ??
            DEFAULT_SALESPERSON_NAME,
          salespersonMobile:
            (salespersonChanged && selectedSalesperson
              ? selectedSalesperson.mobile
              : salespersonMobile) ??
            existingQuotation.salespersonMobile ??
            DEFAULT_SALESPERSON_MOBILE,
          timeOfShipment:
            timeOfShipment ??
            existingQuotation.timeOfShipment ??
            DEFAULT_TIME_OF_SHIPMENT,
          termsOfPayment:
            termsOfPayment ??
            existingQuotation.termsOfPayment ??
            DEFAULT_TERMS_OF_PAYMENT,

          amountInWords: amountInWords || null,
          terms: terms || null,
          notes: notes || null,

          items: {
            create: quotationItems,
          },

          additionalItems: quotationAdditionalItems.length
            ? {
                create: quotationAdditionalItems,
              }
            : undefined,
        },
      });
    }, { timeout: 15000 });

    const quotation = await loadQuotationForResponse(
      updatedQuotation.id
    );
    if (!quotation) {
      throw new Error("Updated quotation could not be loaded");
    }

    return res.status(200).json({
      message: "Quotation updated successfully",
      quotation: formatQuotationForUser(quotation, req.user),
    });
  } catch (error) {
    console.error("Update quotation error:", error);

    return res.status(500).json({
      message: "Failed to update quotation",
      error: error.message,
    });
  }
};