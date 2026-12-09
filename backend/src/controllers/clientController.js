import fs from "node:fs";
import path from "node:path";
import prisma from "../config/database.js";

const SALES_STATUSES = new Set(["PENDING", "WON", "LOST"]);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[+\d().\-\s]{7,25}$/;
const GSTIN_PATTERN = /^[A-Z0-9]{15}$/;

const clientScope = (user) =>
  user.role === "SUPER_ADMIN"
    ? {}
    : {
        OR: [
          { createdByUserId: user.id },
          { quotations: { some: { createdByUserId: user.id } } },
        ],
      };

const clientSelect = {
  id: true,
  name: true,
  company: true,
  phone: true,
  email: true,
  address: true,
  gstin: true,
  city: true,
  state: true,
  country: true,
  industry: true,
  notes: true,
  createdByUserId: true,
  createdAt: true,
  updatedAt: true,
  machineEntries: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      category: { select: { id: true, name: true } },
    },
  },
  quotations: {
    orderBy: [{ date: "desc" }, { id: "desc" }],
    include: {
      statusUpdatedByUser: { select: { id: true, name: true } },
      createdByUser: { select: { id: true, name: true } },
      items: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              model: true,
              categoryId: true,
              category: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
  },
  externalEstimates: {
    orderBy: [{ estimateDate: "desc" }, { createdAt: "desc" }],
    include: {
      uploadedBy: { select: { id: true, name: true } },
      statusUpdatedBy: { select: { id: true, name: true } },
    },
  },
};

const clientListSelect = {
  id: true,
  name: true,
  company: true,
  phone: true,
  email: true,
  createdByUserId: true,
  createdAt: true,
  updatedAt: true,
  machineEntries: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      productId: true,
      categoryId: true,
      categoryName: true,
      machineName: true,
      model: true,
      quantity: true,
      isManual: true,
      category: { select: { name: true } },
    },
  },
  quotations: {
    orderBy: [{ date: "desc" }, { id: "desc" }],
    select: {
      createdByUserId: true,
      date: true,
      createdAt: true,
      updatedAt: true,
      salesStatus: true,
      items: {
        select: {
          productId: true,
          productName: true,
          model: true,
          quantity: true,
          product: {
            select: {
              name: true,
              model: true,
              categoryId: true,
              category: { select: { name: true } },
            },
          },
        },
      },
    },
  },
  externalEstimates: {
    orderBy: [{ estimateDate: "desc" }, { createdAt: "desc" }],
    select: {
      estimateDate: true,
      createdAt: true,
      updatedAt: true,
      salesStatus: true,
    },
  },
};

const clientDataFromBody = (body = {}) => ({
  name: String(body.name ?? "").trim(),
  company: optionalText(body.company),
  phone: optionalText(body.phone),
  email: optionalText(body.email)?.toLowerCase() ?? null,
  gstin: optionalText(body.gstin)?.toUpperCase() ?? null,
  address: optionalText(body.address),
  city: optionalText(body.city),
  state: optionalText(body.state),
  country: optionalText(body.country),
  industry: optionalText(body.industry),
  notes: optionalText(body.notes),
});

function optionalText(value) {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text || null;
}

function validateClientData(data) {
  if (!data.name || data.name.length > 200) {
    return "Client / contact person name is required and must be 200 characters or fewer.";
  }
  if (data.company?.length > 200) return "Company name must be 200 characters or fewer.";
  if (data.phone && (!PHONE_PATTERN.test(data.phone) || data.phone.replace(/\D/g, "").length < 7)) {
    return "Enter a valid phone number.";
  }
  if (data.email && (data.email.length > 254 || !EMAIL_PATTERN.test(data.email))) {
    return "Enter a valid email address.";
  }
  if (data.gstin && !GSTIN_PATTERN.test(data.gstin)) {
    return "GSTIN must contain 15 letters or numbers.";
  }
  if (data.address?.length > 1000 || data.notes?.length > 5000) {
    return "Address or notes exceed the maximum length.";
  }
  for (const field of ["city", "state", "country", "industry"]) {
    if (data[field]?.length > 120) return `${field} must be 120 characters or fewer.`;
  }
  return null;
}

const normalizeClientMachineEntries = async (input, createdById) => {
  if (!Array.isArray(input)) {
    return { error: "Machines must be provided as a list." };
  }
  if (input.length > 50) return { error: "A client can have at most 50 machine entries." };
  const masterIds = input
    .filter((entry) => entry && typeof entry === "object" && entry.mode !== "manual" && entry.isManual !== true)
    .map((entry) => Number(entry.productId))
    .filter((id) => Number.isInteger(id) && id > 0);
  const products = masterIds.length
    ? await prisma.product.findMany({
        where: { id: { in: [...new Set(masterIds)] }, productType: "MAIN" },
        select: {
          id: true,
          name: true,
          model: true,
          categoryId: true,
          category: { select: { name: true } },
        },
      })
    : [];
  const productsById = new Map(products.map((product) => [product.id, product]));
  const normalized = [];

  for (const [index, raw] of input.entries()) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { error: `Machine entry ${index + 1} is invalid.` };
    }
    const quantity = Number(raw.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1000000) {
      return { error: `Machine entry ${index + 1} needs a quantity greater than 0.` };
    }
    const quotedPrice =
      raw.quotedPrice === "" || raw.quotedPrice === null || raw.quotedPrice === undefined
        ? null
        : Number(raw.quotedPrice);
    if (quotedPrice !== null && (!Number.isFinite(quotedPrice) || quotedPrice < 0)) {
      return { error: `Machine entry ${index + 1} has an invalid quoted price.` };
    }
    const model = optionalText(raw.model);
    const notes = optionalText(raw.notes);
    const details = optionalText(raw.details);
    if (model?.length > 160 || notes?.length > 2000 || details?.length > 5000) {
      return { error: `Machine entry ${index + 1} has text that is too long.` };
    }

    if (raw.mode === "manual" || raw.isManual === true) {
      const categoryName = optionalText(raw.categoryName);
      const machineName = optionalText(raw.machineName);
      if (!categoryName || !machineName) {
        return { error: `Machine entry ${index + 1} needs a category and machine name.` };
      }
      if (categoryName.length > 160 || machineName.length > 200) {
        return { error: `Machine entry ${index + 1} has a category or name that is too long.` };
      }
      normalized.push({
        productId: null,
        categoryId: null,
        categoryName,
        machineName,
        model,
        quantity,
        quotedPrice,
        notes,
        details,
        isManual: true,
        createdById,
      });
      continue;
    }

    const productId = Number(raw.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      return { error: `Machine entry ${index + 1} needs a Product Master machine.` };
    }
    const product = productsById.get(productId);
    if (!product || !product.categoryId || !product.category) {
      return { error: `Machine entry ${index + 1} no longer matches an available categorized machine.` };
    }
    normalized.push({
      productId: product.id,
      categoryId: product.categoryId,
      categoryName: product.category.name,
      machineName: product.name,
      model: model || product.model || null,
      quantity,
      quotedPrice,
      notes,
      details,
      isManual: false,
      createdById,
    });
  }
  return { entries: normalized };
};

const normalizePhone = (value) => String(value || "").replace(/\D/g, "");

const canManageClient = (client, user) =>
  user.role === "SUPER_ADMIN" ||
  client.createdByUserId === user.id ||
  client.quotations.some((quotation) => quotation.createdByUserId === user.id);

const serializeExternalEstimate = (estimate, user) => ({
  id: estimate.id,
  estimateNumber: estimate.estimateNumber,
  estimateDate: estimate.estimateDate,
  notes: estimate.notes,
  originalName: estimate.originalName,
  mimeType: estimate.mimeType,
  fileSize: estimate.fileSize,
  salesStatus: estimate.salesStatus,
  statusUpdatedAt: estimate.statusUpdatedAt,
  statusNote: estimate.statusNote,
  uploadedBy: estimate.uploadedBy,
  statusUpdatedBy: estimate.statusUpdatedBy,
  createdAt: estimate.createdAt,
  updatedAt: estimate.updatedAt,
  canUpdateStatus:
    user.role === "SUPER_ADMIN" || estimate.uploadedById === user.id,
});

const serializeClient = (client, user) => {
  const canEdit = canManageClient(client, user);
  return {
    id: client.id,
    name: client.name,
    company: client.company,
    phone: client.phone,
    email: client.email,
    address: client.address,
    gstin: client.gstin,
    city: client.city,
    state: client.state,
    country: client.country,
    industry: client.industry,
    notes: client.notes,
    createdAt: client.createdAt,
    updatedAt: client.updatedAt,
    canEdit,
    machineEntries: (client.machineEntries || []).map((entry) => ({
      id: entry.id,
      productId: entry.productId,
      categoryId: entry.categoryId,
      categoryName: entry.category?.name || entry.categoryName,
      machineName: entry.machineName,
      model: entry.model,
      quantity: entry.quantity,
      quotedPrice: entry.quotedPrice,
      notes: entry.notes,
      details: entry.details,
      isManual: entry.isManual,
    })),
    quotations: client.quotations.map((quotation) => ({
      id: quotation.id,
      quotationNumber: quotation.quotationNumber,
      date: quotation.date,
      createdAt: quotation.createdAt,
      updatedAt: quotation.updatedAt,
      grandTotal: quotation.grandTotal,
      salesStatus: quotation.salesStatus,
      statusUpdatedAt: quotation.statusUpdatedAt,
      statusNote: quotation.statusNote,
      statusUpdatedByUser: quotation.statusUpdatedByUser,
      notes: quotation.notes,
      createdByUser: quotation.createdByUser,
      canUpdateStatus:
        user.role === "SUPER_ADMIN" || quotation.createdByUserId === user.id,
      items: quotation.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        categoryId: item.product.categoryId,
        name: item.productName || item.product?.name || "Machine",
        model: item.model || item.product?.model || null,
        category: item.product?.category?.name || null,
        quantity: item.quantity,
      })),
    })),
    externalEstimates: client.externalEstimates.map((estimate) =>
      serializeExternalEstimate(estimate, user)
    ),
  };
};

const findAccessibleClient = async (id, user) =>
  prisma.customer.findFirst({
    where: { id, ...clientScope(user) },
    select: clientSelect,
  });

export const requireClientAccess = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ message: "Invalid client ID." });
    }
    const client = await findAccessibleClient(id, req.user);
    if (!client) return res.status(404).json({ message: "Client not found." });
    req.client = client;
    req.canEditClient = canManageClient(client, req.user);
    return next();
  } catch (error) {
    console.error("Client access check failed:", error);
    return res.status(500).json({ message: "Unable to verify client access." });
  }
};

const validDate = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value
    ? null
    : date;
};

const estimateDateWhere = (from, to) => {
  const range = {};
  if (from) range.gte = from;
  if (to) {
    const end = new Date(to);
    end.setUTCDate(end.getUTCDate() + 1);
    range.lt = end;
  }
  return range;
};

const parseModels = (value) => {
  if (Array.isArray(value)) return value.map((model) => String(model || "").trim()).filter(Boolean);
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.map((model) => String(model || "").trim()).filter(Boolean)
      : [];
  } catch {
    return [];
  }
};

const addAndFilter = (where, condition) => {
  where.AND = [...(where.AND || []), condition];
};

const buildClientFilters = async (query) => {
  const where = {};
  const search = optionalText(query.search);
  if (search) {
    addAndFilter(where, {
      OR: [
        { name: { contains: search, mode: "insensitive" } },
        { company: { contains: search, mode: "insensitive" } },
      ],
    });
  }
  for (const [field, value] of [
    ["name", query.name],
    ["company", query.company],
  ]) {
    const term = optionalText(value);
    if (term) addAndFilter(where, { [field]: { contains: term, mode: "insensitive" } });
  }
  const contact = optionalText(query.contact);
  if (contact) {
    addAndFilter(where, {
      OR: [
        { phone: { contains: contact, mode: "insensitive" } },
        { email: { contains: contact, mode: "insensitive" } },
      ],
    });
  }
  if (query.machineId) {
    const machineId = Number(query.machineId);
    if (!Number.isInteger(machineId) || machineId <= 0) {
      return { error: "Invalid machine filter." };
    }
    const machine = await prisma.product.findFirst({
      where: { id: machineId, productType: "MAIN" },
      select: { name: true },
    });
    addAndFilter(where, {
      OR: [
        { quotations: { some: { items: { some: { productId: machineId } } } } },
        { machineEntries: { some: { productId: machineId } } },
        ...(machine
          ? [{
              machineEntries: {
                some: {
                  isManual: true,
                  machineName: { contains: machine.name, mode: "insensitive" },
                },
              },
            }]
          : []),
      ],
    });
  }
  if (query.categoryId) {
    const categoryId = Number(query.categoryId);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      return { error: "Invalid machine category filter." };
    }
    const category = await prisma.productCategory.findUnique({
      where: { id: categoryId },
      select: { name: true },
    });
    addAndFilter(where, {
      OR: [
        { quotations: { some: { items: { some: { product: { categoryId } } } } } },
        { machineEntries: { some: { categoryId } } },
        ...(category
          ? [{
              machineEntries: {
                some: {
                  isManual: true,
                  categoryName: { equals: category.name, mode: "insensitive" },
                },
              },
            }]
          : []),
      ],
    });
  }
  if (query.status) {
    const status = String(query.status).toUpperCase();
    if (!SALES_STATUSES.has(status)) return { error: "Invalid sales status filter." };
    addAndFilter(where, {
      OR: [
        { quotations: { some: { salesStatus: status } } },
        { externalEstimates: { some: { salesStatus: status } } },
      ],
    });
  }

  const from = query.fromDate ? validDate(query.fromDate) : null;
  const to = query.toDate ? validDate(query.toDate) : null;
  if ((query.fromDate && !from) || (query.toDate && !to)) {
    return { error: "Date filters must use YYYY-MM-DD." };
  }
  if (from && to && from > to) return { error: "Start date must not be after end date." };
  if (from || to) {
    const range = estimateDateWhere(from, to);
    addAndFilter(where, {
      OR: [
        { quotations: { some: { date: range } } },
        { externalEstimates: { some: { estimateDate: range } } },
      ],
    });
  }
  return { where };
};

export const getClientFilters = async (_req, res) => {
  try {
    const [products, categories] = await Promise.all([
      prisma.product.findMany({
        where: { productType: "MAIN" },
        select: {
          id: true,
          name: true,
          model: true,
          categoryId: true,
          category: { select: { id: true, name: true, models: true } },
        },
        orderBy: [{ name: "asc" }, { model: "asc" }],
      }),
      prisma.productCategory.findMany({
        select: { id: true, name: true, models: true },
        orderBy: { name: "asc" },
      }),
    ]);
    return res.json({
      products: products.map((product) => ({
        ...product,
        category: product.category
          ? { ...product.category, models: parseModels(product.category.models) }
          : null,
      })),
      categories: categories.map((category) => ({
        ...category,
        models: parseModels(category.models),
      })),
    });
  } catch (error) {
    console.error("Client filter options failed:", error);
    return res.status(500).json({ message: "Unable to load client filter options." });
  }
};

export const listClients = async (req, res) => {
  try {
    const filters = await buildClientFilters(req.query);
    if (filters.error) return res.status(400).json({ message: filters.error });
    const clients = await prisma.customer.findMany({
      where: { ...clientScope(req.user), ...filters.where },
      select: clientListSelect,
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    });
    return res.json(
      clients.map((client) => {
        const estimates = [
          ...client.quotations.map((quotation) => quotation.date),
          ...client.externalEstimates.map((estimate) => estimate.estimateDate),
        ].filter(Boolean);
        const latestEstimateDate = estimates.sort(
          (a, b) => new Date(b).getTime() - new Date(a).getTime()
        )[0] || null;
        const allEstimates = [
          ...client.quotations,
          ...client.externalEstimates,
        ];
        return {
          id: client.id,
          name: client.name,
          company: client.company,
          phone: client.phone,
          email: client.email,
          canEdit:
            req.user.role === "SUPER_ADMIN" ||
            client.createdByUserId === req.user.id ||
            client.quotations.some(
              (quotation) => quotation.createdByUserId === req.user.id
            ),
          latestEstimateDate,
          lastActivityDate: [
            client.updatedAt,
            ...allEstimates.map((estimate) => estimate.updatedAt || estimate.createdAt),
          ]
            .filter(Boolean)
            .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0],
          machines: [
            ...client.machineEntries.map((entry) => ({
              productId: entry.productId,
              categoryId: entry.categoryId,
              category: entry.category?.name || entry.categoryName,
              name: entry.machineName,
              model: entry.model,
              quantity: entry.quantity,
              isManual: entry.isManual,
            })),
            ...client.quotations.flatMap((quotation) =>
              quotation.items.map((item) => ({
                productId: item.productId,
                categoryId: item.product?.categoryId || null,
                category: item.product?.category?.name || null,
                name: item.productName || item.product?.name || "Machine",
                model: item.model || item.product?.model || null,
                quantity: item.quantity,
                isManual: false,
              }))
            ),
          ],
          salesStatuses: [...new Set(allEstimates.map((estimate) => estimate.salesStatus))],
        };
      })
    );
  } catch (error) {
    console.error("List clients failed:", error);
    return res.status(500).json({ message: "Unable to load clients." });
  }
};

export const getClient = async (req, res) =>
  res.json(serializeClient(req.client, req.user));

export const createClient = async (req, res) => {
  try {
    const data = clientDataFromBody(req.body);
    const validationError = validateClientData(data);
    if (validationError) return res.status(400).json({ message: validationError });
    const machineInput = req.body?.machineEntries ?? [];
    const machines = await normalizeClientMachineEntries(machineInput, req.user.id);
    if (machines.error) return res.status(400).json({ message: machines.error });

    const candidates = data.email || data.phone
      ? await prisma.customer.findMany({
          where: {
            OR: [
              ...(data.email
                ? [{ email: { equals: data.email, mode: "insensitive" } }]
                : []),
              ...(data.phone ? [{ phone: { not: null } }] : []),
            ],
          },
          select: { id: true, phone: true, email: true },
        })
      : [];
    const matchingIds = candidates
      .filter(
        (candidate) =>
          (data.email && candidate.email?.toLowerCase() === data.email) ||
          (data.phone &&
            normalizePhone(candidate.phone) === normalizePhone(data.phone))
      )
      .map((candidate) => candidate.id);
    const uniqueIds = [...new Set(matchingIds)];
    if (uniqueIds.length > 1) {
      return res.status(409).json({
        message: "Email and phone match different existing clients. Resolve the match before saving.",
      });
    }

    let client;
    if (uniqueIds.length === 1) {
      const existing = await findAccessibleClient(uniqueIds[0], req.user);
      if (!existing) return res.status(403).json({ message: "Access to the matching client is denied." });
      if (!canManageClient(existing, req.user)) {
        return res.status(403).json({ message: "You cannot edit the matching client." });
      }
      client = await prisma.customer.update({
        where: { id: existing.id },
        data: {
          ...data,
          machineEntries: machines.entries.length
            ? { create: machines.entries }
            : undefined,
        },
        select: { id: true },
      });
    } else {
      client = await prisma.customer.create({
        data: {
          ...data,
          createdByUserId: req.user.id,
          machineEntries: machines.entries.length
            ? { create: machines.entries }
            : undefined,
        },
        select: { id: true },
      });
    }
    const savedClient = await findAccessibleClient(client.id, req.user);
    return res.status(201).json(serializeClient(savedClient, req.user));
  } catch (error) {
    console.error("Create client failed:", error);
    return res.status(500).json({ message: "Unable to save client." });
  }
};

export const updateClient = async (req, res) => {
  try {
    if (!req.canEditClient) return res.status(403).json({ message: "You cannot edit this client." });
    const data = clientDataFromBody(req.body);
    const validationError = validateClientData(data);
    if (validationError) return res.status(400).json({ message: validationError });
    const machineEntriesProvided = Object.prototype.hasOwnProperty.call(
      req.body || {},
      "machineEntries"
    );
    let machines = { entries: [] };
    if (machineEntriesProvided) {
      machines = await normalizeClientMachineEntries(req.body.machineEntries, req.user.id);
      if (machines.error) return res.status(400).json({ message: machines.error });
    }

    const possibleMatches = data.email || data.phone
      ? await prisma.customer.findMany({
          where: {
            id: { not: req.client.id },
            OR: [
              ...(data.email
                ? [{ email: { equals: data.email, mode: "insensitive" } }]
                : []),
              ...(data.phone ? [{ phone: { not: null } }] : []),
            ],
          },
          select: { id: true, phone: true, email: true },
        })
      : [];
    const duplicate = possibleMatches.some(
      (candidate) =>
        (data.email &&
          candidate.email?.toLowerCase() === data.email) ||
        (data.phone &&
          normalizePhone(candidate.phone) === normalizePhone(data.phone))
    );
    if (duplicate) {
      return res.status(409).json({ message: "Another client already uses this email or phone number." });
    }

    await prisma.$transaction(async (tx) => {
      await tx.customer.update({ where: { id: req.client.id }, data });
      if (machineEntriesProvided) {
        await tx.clientMachine.deleteMany({ where: { customerId: req.client.id } });
        if (machines.entries.length) {
          await tx.clientMachine.createMany({
            data: machines.entries.map((entry) => ({
              ...entry,
              customerId: req.client.id,
            })),
          });
        }
      }
    });
    const savedClient = await findAccessibleClient(req.client.id, req.user);
    return res.json(serializeClient(savedClient, req.user));
  } catch (error) {
    console.error("Update client failed:", error);
    return res.status(500).json({ message: "Unable to update client." });
  }
};

export const listLinkableQuotations = async (req, res) => {
  try {
    if (!req.canEditClient) return res.status(403).json({ message: "You cannot link quotations to this client." });
    const quotations = await prisma.quotation.findMany({
      where: {
        customerId: { not: req.client.id },
        ...(req.user.role === "SUPER_ADMIN" ? {} : { createdByUserId: req.user.id }),
      },
      select: {
        id: true,
        quotationNumber: true,
        date: true,
        customer: { select: { name: true, company: true } },
      },
      orderBy: { date: "desc" },
      take: 200,
    });
    return res.json(quotations);
  } catch (error) {
    console.error("List linkable quotations failed:", error);
    return res.status(500).json({ message: "Unable to load quotations." });
  }
};

export const linkQuotation = async (req, res) => {
  try {
    if (!req.canEditClient) return res.status(403).json({ message: "You cannot link quotations to this client." });
    const quotationId = Number(req.params.quotationId);
    if (!Number.isInteger(quotationId) || quotationId <= 0) {
      return res.status(400).json({ message: "Invalid quotation ID." });
    }
    const where = {
      id: quotationId,
      ...(req.user.role === "SUPER_ADMIN" ? {} : { createdByUserId: req.user.id }),
    };
    const quotation = await prisma.quotation.findFirst({ where, select: { id: true } });
    if (!quotation) return res.status(404).json({ message: "Quotation not found." });
    await prisma.quotation.update({
      where: { id: quotation.id },
      data: { customerId: req.client.id },
    });
    return res.json({ success: true });
  } catch (error) {
    console.error("Link quotation failed:", error);
    return res.status(500).json({ message: "Unable to link quotation." });
  }
};

const updateSalesStatus = async ({
  model,
  id,
  clientId,
  user,
  status,
  note,
  ownerField,
  updaterField,
}) => {
  if (!SALES_STATUSES.has(status)) {
    return { error: "Status must be Pending, Won, or Lost.", statusCode: 400 };
  }
  const record = await model.findFirst({
    where: {
      id,
      customerId: clientId,
      ...(user.role === "SUPER_ADMIN" ? {} : { [ownerField]: user.id }),
    },
    select: { id: true },
  });
  if (!record) return { error: "Estimate not found or access denied.", statusCode: 404 };
  const updated = await model.update({
    where: { id: record.id },
    data: {
      salesStatus: status,
      statusUpdatedAt: new Date(),
      statusNote: note,
      [updaterField]: user.id,
    },
  });
  return { updated };
};

export const updateQuotationStatus = async (req, res) => {
  try {
    const quotationId = Number(req.params.quotationId);
    const body = req.body || {};
    const note = optionalText(body.note);
    if (!Number.isInteger(quotationId) || quotationId <= 0) {
      return res.status(400).json({ message: "Invalid quotation ID." });
    }
    if (note?.length > 2000) return res.status(400).json({ message: "Status note is too long." });
    const result = await updateSalesStatus({
      model: prisma.quotation,
      id: quotationId,
      clientId: req.client.id,
      user: req.user,
      status: String(body.status || "").toUpperCase(),
      note,
      ownerField: "createdByUserId",
      updaterField: "statusUpdatedByUserId",
    });
    if (result.error) return res.status(result.statusCode).json({ message: result.error });
    return res.json({ success: true });
  } catch (error) {
    console.error("Update quotation status failed:", error);
    return res.status(500).json({ message: "Unable to update estimate status." });
  }
};

export const updateExternalEstimateStatus = async (req, res) => {
  try {
    const estimateId = Number(req.params.estimateId);
    const body = req.body || {};
    const note = optionalText(body.note);
    if (!Number.isInteger(estimateId) || estimateId <= 0) {
      return res.status(400).json({ message: "Invalid estimate ID." });
    }
    if (note?.length > 2000) return res.status(400).json({ message: "Status note is too long." });
    const result = await updateSalesStatus({
      model: prisma.externalEstimate,
      id: estimateId,
      clientId: req.client.id,
      user: req.user,
      status: String(body.status || "").toUpperCase(),
      note,
      ownerField: "uploadedById",
      updaterField: "statusUpdatedById",
    });
    if (result.error) return res.status(result.statusCode).json({ message: result.error });
    return res.json({ success: true });
  } catch (error) {
    console.error("Update external estimate status failed:", error);
    return res.status(500).json({ message: "Unable to update estimate status." });
  }
};

export const addExternalEstimate = async (req, res) => {
  let uploadedPath = req.file?.path;
  try {
    if (!req.canEditClient) return res.status(403).json({ message: "You cannot add estimates to this client." });
    if (!req.file) return res.status(400).json({ message: "Select a PDF file to upload." });
    const estimateNumber = optionalText(req.body.estimateNumber);
    const notes = optionalText(req.body.notes);
    const estimateDateInput = optionalText(req.body.estimateDate);
    const estimateDate = estimateDateInput ? validDate(estimateDateInput) : null;
    if (estimateNumber?.length > 120 || notes?.length > 2000) {
      await fs.promises.unlink(req.file.path);
      uploadedPath = null;
      return res.status(400).json({ message: "Estimate reference or notes exceed the maximum length." });
    }
    if (estimateDateInput && !estimateDate) {
      await fs.promises.unlink(req.file.path);
      uploadedPath = null;
      return res.status(400).json({ message: "Estimate date must use YYYY-MM-DD." });
    }
    const extension = path.extname(req.file.originalname).toLowerCase();
    const signature = Buffer.alloc(5);
    const descriptor = await fs.promises.open(req.file.path, "r");
    try {
      await descriptor.read(signature, 0, signature.length, 0);
    } finally {
      await descriptor.close();
    }
    if (extension !== ".pdf" || req.file.mimetype !== "application/pdf" || signature.toString() !== "%PDF-") {
      await fs.promises.unlink(req.file.path);
      uploadedPath = null;
      return res.status(400).json({ message: "The attachment must be a valid PDF file." });
    }
    const externalEstimate = await prisma.externalEstimate.create({
      data: {
        customerId: req.client.id,
        estimateNumber,
        estimateDate,
        notes,
        originalName: path.basename(req.file.originalname).slice(0, 255),
        storedName: req.file.filename,
        filePath: req.file.path,
        mimeType: "application/pdf",
        fileSize: req.file.size,
        uploadedById: req.user.id,
        statusUpdatedById: req.user.id,
      },
      include: {
        uploadedBy: { select: { id: true, name: true } },
        statusUpdatedBy: { select: { id: true, name: true } },
      },
    });
    uploadedPath = null;
    return res.status(201).json(serializeExternalEstimate(externalEstimate, req.user));
  } catch (error) {
    console.error("External estimate upload failed:", error);
    if (uploadedPath) {
      try {
        await fs.promises.unlink(uploadedPath);
      } catch (cleanupError) {
        if (cleanupError.code !== "ENOENT") {
          console.error("Failed to remove rejected estimate upload:", cleanupError);
        }
      }
    }
    return res.status(500).json({ message: "Unable to save the external estimate PDF." });
  }
};

export const viewExternalEstimateFile = async (req, res) => {
  try {
    const estimateId = Number(req.params.estimateId);
    if (!Number.isInteger(estimateId) || estimateId <= 0) {
      return res.status(400).json({ message: "Invalid estimate ID." });
    }
    const estimate = await prisma.externalEstimate.findFirst({
      where: { id: estimateId, customerId: req.client.id },
    });
    if (!estimate) return res.status(404).json({ message: "Estimate file not found." });
    if (!fs.existsSync(estimate.filePath)) {
      return res.status(404).json({ message: "Estimate file is unavailable." });
    }
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(estimate.originalName)}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    return fs.createReadStream(estimate.filePath).pipe(res);
  } catch (error) {
    console.error("View external estimate failed:", error);
    return res.status(500).json({ message: "Unable to open estimate PDF." });
  }
};
