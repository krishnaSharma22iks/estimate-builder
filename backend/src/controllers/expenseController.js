import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import prisma from "../config/database.js";

const includeExpense = {
  employee: { select: { id: true, name: true, email: true, phone: true, designation: true, status: true } },
  category: { select: { id: true, name: true, isActive: true } },
  reviewer: { select: { id: true, name: true, email: true } },
  lineItems: { orderBy: { sortOrder: "asc" } },
  attachments: { orderBy: { createdAt: "asc" } },
  reviews: {
    orderBy: { createdAt: "asc" },
    include: { reviewer: { select: { id: true, name: true, email: true } } },
  },
};

const cleanupFiles = (files = []) => {
  for (const file of files) {
    if (file?.path) fs.unlink(file.path, () => {});
  }
};

const validDate = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
};

const applyExpenseFilters = (query, employeeId) => {
  const where = employeeId ? { employeeId } : {};

  if (query.status && ["PENDING", "APPROVED", "REJECTED"].includes(query.status)) {
    where.status = query.status;
  }
  if (query.categoryId) {
    const categoryId = Number(query.categoryId);
    if (Number.isInteger(categoryId)) where.categoryId = categoryId;
  }
  if (!employeeId && query.employeeId) {
    const id = Number(query.employeeId);
    if (Number.isInteger(id)) where.employeeId = id;
  }

  const now = new Date();
  if (query.period === "week") {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    where.expenseDate = { gte: start };
  } else if (query.period === "month") {
    where.expenseDate = { gte: new Date(now.getFullYear(), now.getMonth(), 1) };
  } else if (query.fromDate || query.toDate) {
    const range = {};
    const from = validDate(query.fromDate);
    const to = validDate(query.toDate);
    if (from) range.gte = from;
    if (to) {
      const end = new Date(to);
      end.setUTCDate(end.getUTCDate() + 1);
      range.lt = end;
    }
    if (Object.keys(range).length) where.expenseDate = range;
  }
  return where;
};

const serializeExpense = (expense) => ({
  ...expense,
  attachments: expense.attachments.map((item) => ({
    id: item.id,
    originalName: item.originalName,
    mimeType: item.mimeType,
    fileSize: item.fileSize,
  })),
});

export const listExpenseCategories = async (req, res) => {
  try {
    const activeOnly = req.query.activeOnly === "true";
    const categories = await prisma.expenseCategory.findMany({
      where: activeOnly ? { isActive: true } : {},
      orderBy: { name: "asc" },
    });
    res.json({ success: true, categories });
  } catch (error) {
    console.error("List expense categories failed:", error);
    res.status(500).json({ message: "Failed to load expense categories." });
  }
};

export const createExpenseCategory = async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const description = String(req.body.description || "").trim() || null;
    if (!name) return res.status(400).json({ message: "Category name is required." });
    if (name.length > 100) return res.status(400).json({ message: "Category name is too long." });
    const category = await prisma.expenseCategory.create({ data: { name, description } });
    res.status(201).json({ success: true, category });
  } catch (error) {
    if (error?.code === "P2002") return res.status(409).json({ message: "An expense category with this name already exists." });
    console.error("Create expense category failed:", error);
    res.status(500).json({ message: "Failed to create expense category." });
  }
};

export const updateExpenseCategory = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const name = req.body.name === undefined ? undefined : String(req.body.name).trim();
    const description = req.body.description === undefined ? undefined : String(req.body.description).trim() || null;
    const data = {};
    if (name !== undefined) {
      if (!name) return res.status(400).json({ message: "Category name is required." });
      data.name = name;
    }
    if (description !== undefined) data.description = description;
    if (typeof req.body.isActive === "boolean") data.isActive = req.body.isActive;
    const category = await prisma.expenseCategory.update({ where: { id }, data });
    res.json({ success: true, category });
  } catch (error) {
    if (error?.code === "P2002") return res.status(409).json({ message: "An expense category with this name already exists." });
    if (error?.code === "P2025") return res.status(404).json({ message: "Expense category not found." });
    console.error("Update expense category failed:", error);
    res.status(500).json({ message: "Failed to update expense category." });
  }
};

export const deleteExpenseCategory = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const used = await prisma.expense.count({ where: { categoryId: id } });
    if (used > 0) return res.status(409).json({ message: "This category is used by expense records. Deactivate it instead." });
    await prisma.expenseCategory.delete({ where: { id } });
    res.json({ success: true, message: "Expense category deleted." });
  } catch (error) {
    if (error?.code === "P2025") return res.status(404).json({ message: "Expense category not found." });
    console.error("Delete expense category failed:", error);
    res.status(500).json({ message: "Failed to delete expense category." });
  }
};

export const createExpense = async (req, res) => {
  const files = req.files || [];
  try {
    let items;
    try {
      items = typeof req.body.items === "string" ? JSON.parse(req.body.items) : req.body.items;
    } catch {
      cleanupFiles(files);
      return res.status(400).json({ message: "Invalid expense line items." });
    }

    const title = String(req.body.title || "").trim();
    const description = String(req.body.description || "").trim() || null;
    const expenseDate = validDate(req.body.expenseDate);
    const categoryId = Number(req.body.categoryId);
    if (!title || title.length > 200) { cleanupFiles(files); return res.status(400).json({ message: "A valid expense title is required." }); }
    if (!expenseDate) { cleanupFiles(files); return res.status(400).json({ message: "A valid expense date is required." }); }
    if (!Number.isInteger(categoryId) || categoryId <= 0) { cleanupFiles(files); return res.status(400).json({ message: "A valid expense category is required." }); }
    if (!Array.isArray(items) || items.length === 0) { cleanupFiles(files); return res.status(400).json({ message: "At least one expense line item is required." }); }

    let subtotal = 0;
    let taxAmount = 0;
    const lineItems = items.map((item, index) => {
      const description = String(item.description || "").trim();
      const amount = Number(item.amount);
      const taxRate = Number(item.taxRate ?? 0);
      if (!description || !Number.isFinite(amount) || amount <= 0 || !Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) {
        throw Object.assign(new Error("VALIDATION"), { status: 400 });
      }
      const lineTax = Math.round((amount * taxRate / 100 + Number.EPSILON) * 100) / 100;
      const total = Math.round((amount + lineTax + Number.EPSILON) * 100) / 100;
      subtotal += amount;
      taxAmount += lineTax;
      return { description, amount: Math.round(amount * 100) / 100, taxRate: Math.round(taxRate * 100) / 100, taxAmount: lineTax, totalAmount: total, sortOrder: index };
    });
    subtotal = Math.round(subtotal * 100) / 100;
    taxAmount = Math.round(taxAmount * 100) / 100;
    const totalAmount = Math.round((subtotal + taxAmount) * 100) / 100;

    const category = await prisma.expenseCategory.findUnique({ where: { id: categoryId } });
    if (!category || !category.isActive) { cleanupFiles(files); return res.status(400).json({ message: "The selected expense category is not available." }); }

    const expense = await prisma.expense.create({
      data: {
        employeeId: req.user.id,
        employeeName: req.user.name,
        employeeEmail: req.user.email,
        categoryId: category.id,
        categoryName: category.name,
        title,
        description,
        expenseDate,
        subtotal,
        taxAmount,
        totalAmount,
        status: "PENDING",
        lineItems: { create: lineItems },
        attachments: files.length ? {
          create: files.map((file) => ({
            originalName: file.originalname,
            storedName: file.filename,
            filePath: file.path,
            mimeType: file.mimetype,
            fileSize: file.size,
            uploadedById: req.user.id,
          })),
        } : undefined,
        reviews: {
          create: { reviewerId: req.user.id, decision: "SUBMITTED", comments: "Expense submitted for review." },
        },
      },
      include: includeExpense,
    });

    res.status(201).json({ success: true, expense: serializeExpense(expense) });
  } catch (error) {
    cleanupFiles(files);
    if (error?.status === 400) return res.status(400).json({ message: "Invalid expense line item amount, tax, or description." });
    console.error("Create expense failed:", error);
    res.status(500).json({ message: "Failed to submit expense." });
  }
};

export const listMyExpenses = async (req, res) => {
  try {
    const where = applyExpenseFilters(req.query, req.user.id);
    const expenses = await prisma.expense.findMany({ where, include: includeExpense, orderBy: [{ expenseDate: "desc" }, { submittedAt: "desc" }] });
    res.json({ success: true, expenses: expenses.map(serializeExpense) });
  } catch (error) {
    console.error("List my expenses failed:", error);
    res.status(500).json({ message: "Failed to load expenses." });
  }
};

export const listAllExpenses = async (req, res) => {
  try {
    const where = applyExpenseFilters(req.query);
    const [expenses, pendingCount, approvedAggregate, rejectedCount] = await Promise.all([
      prisma.expense.findMany({ where, include: includeExpense, orderBy: [{ expenseDate: "desc" }, { submittedAt: "desc" }] }),
      prisma.expense.count({ where: { ...where, status: "PENDING" } }),
      prisma.expense.aggregate({ where: { ...where, status: "APPROVED" }, _sum: { totalAmount: true } }),
      prisma.expense.count({ where: { ...where, status: "REJECTED" } }),
    ]);
    res.json({
      success: true,
      expenses: expenses.map(serializeExpense),
      summary: {
        pendingClaims: pendingCount,
        approvedAmount: approvedAggregate._sum.totalAmount || 0,
        rejectedClaims: rejectedCount,
      },
    });
  } catch (error) {
    console.error("List all expenses failed:", error);
    res.status(500).json({ message: "Failed to load expenses." });
  }
};

export const getExpense = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const expense = await prisma.expense.findUnique({ where: { id }, include: includeExpense });
    if (!expense) return res.status(404).json({ message: "Expense not found." });
    if (req.user.role !== "SUPER_ADMIN" && expense.employeeId !== req.user.id) {
      return res.status(403).json({ message: "You can only view your own expenses." });
    }
    res.json({ success: true, expense: serializeExpense(expense) });
  } catch (error) {
    console.error("Get expense failed:", error);
    res.status(500).json({ message: "Failed to load expense." });
  }
};

export const reviewExpense = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const decision = String(req.body.decision || "").toUpperCase();
    const comments = String(req.body.comments || "").trim() || null;
    if (!["APPROVED", "REJECTED"].includes(decision)) return res.status(400).json({ message: "Choose APPROVED or REJECTED." });
    if (decision === "REJECTED" && !comments) return res.status(400).json({ message: "A rejection reason is required." });

    const expense = await prisma.expense.findUnique({ where: { id }, select: { id: true, status: true } });
    if (!expense) return res.status(404).json({ message: "Expense not found." });
    if (expense.status !== "PENDING") return res.status(409).json({ message: `This expense has already been ${expense.status.toLowerCase()}.` });

    const claimed = await prisma.expense.updateMany({
      where: { id, status: "PENDING" },
      data: { status: decision, reviewerId: req.user.id, reviewedAt: new Date(), reviewComments: comments },
    });
    if (claimed.count !== 1) return res.status(409).json({ message: "This expense was reviewed by another request." });
    await prisma.expenseReview.create({ data: { expenseId: id, reviewerId: req.user.id, decision, comments } });
    const updated = await prisma.expense.findUnique({ where: { id }, include: includeExpense });
    res.json({ success: true, expense: serializeExpense(updated) });
  } catch (error) {
    console.error("Review expense failed:", error);
    res.status(500).json({ message: "Failed to review expense." });
  }
};

export const viewExpenseAttachment = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const attachment = await prisma.expenseAttachment.findUnique({
      where: { id },
      include: { expense: { select: { employeeId: true } } },
    });
    if (!attachment) return res.status(404).json({ message: "Attachment not found." });
    if (req.user.role !== "SUPER_ADMIN" && attachment.expense.employeeId !== req.user.id) {
      return res.status(403).json({ message: "Access denied." });
    }
    if (!fs.existsSync(attachment.filePath)) return res.status(404).json({ message: "Attachment file not found." });
    res.setHeader("Content-Type", attachment.mimeType);
    res.setHeader("Content-Disposition", `inline; filename="${path.basename(attachment.originalName)}"`);
    fs.createReadStream(attachment.filePath).pipe(res);
  } catch (error) {
    console.error("View expense attachment failed:", error);
    res.status(500).json({ message: "Failed to open attachment." });
  }
};

export const exportExpensesExcel = async (req, res) => {
  try {
    const isEmployeeExport = req.user.role === "MEMBER" || req.user.role === "ESTIMATOR";
    const employeeId = isEmployeeExport ? req.user.id : req.query.employeeId ? Number(req.query.employeeId) : undefined;
    const where = applyExpenseFilters(req.query, employeeId);
    const expenses = await prisma.expense.findMany({
      where,
      include: includeExpense,
      orderBy: [{ expenseDate: "desc" }, { submittedAt: "desc" }],
    });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Estimate Builder";
    workbook.created = new Date();
    const sheet = workbook.addWorksheet("Expenses");
    sheet.columns = [
      { header: "Employee", key: "employee", width: 24 },
      { header: "Employee Email", key: "email", width: 28 },
      { header: "Expense Date", key: "expenseDate", width: 14 },
      { header: "Submission Date", key: "submittedAt", width: 18 },
      { header: "Title", key: "title", width: 26 },
      { header: "Category", key: "category", width: 18 },
      { header: "Description", key: "description", width: 32 },
      { header: "Line Items", key: "lineItems", width: 42 },
      { header: "Subtotal", key: "subtotal", width: 12 },
      { header: "Tax", key: "tax", width: 12 },
      { header: "Total", key: "total", width: 12 },
      { header: "Status", key: "status", width: 12 },
      { header: "Reviewer", key: "reviewer", width: 24 },
      { header: "Review Date", key: "reviewDate", width: 18 },
      { header: "Review Comments", key: "comments", width: 32 },
      { header: "Attachments", key: "attachments", width: 36 },
    ];
    sheet.getRow(1).font = { bold: true };

    expenses.forEach((expense) => {
      sheet.addRow({
        employee: expense.employeeName,
        email: expense.employeeEmail,
        expenseDate: expense.expenseDate,
        submittedAt: expense.submittedAt,
        title: expense.title,
        category: expense.categoryName,
        description: expense.description || "",
        lineItems: expense.lineItems.map((item) => `${item.description} (Tax ${item.taxRate}%): ${item.amount}`).join("; "),
        subtotal: expense.subtotal,
        tax: expense.taxAmount,
        total: expense.totalAmount,
        status: expense.status,
        reviewer: expense.reviewer?.name || "",
        reviewDate: expense.reviewedAt,
        comments: expense.reviewComments || "",
        attachments: expense.attachments.map((item) => item.originalName).join("; "),
      });
    });

    sheet.eachRow((row) => {
      row.eachCell((cell) => {
        cell.alignment = { vertical: "top", wrapText: true };
      });
    });
    sheet.getColumn("expenseDate").numFmt = "dd-mmm-yyyy";
    sheet.getColumn("submittedAt").numFmt = "dd-mmm-yyyy hh:mm";
    sheet.getColumn("reviewDate").numFmt = "dd-mmm-yyyy hh:mm";
    ["subtotal", "tax", "total"].forEach((key) => { sheet.getColumn(key).numFmt = "0.00"; });

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", 'attachment; filename="Expenses.xlsx"');
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error("Export expenses failed:", error);
    res.status(500).json({ message: "Failed to export expenses." });
  }
};
