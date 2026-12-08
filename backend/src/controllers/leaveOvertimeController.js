import fs from "node:fs";
import path from "node:path";
import prisma from "../config/database.js";

const employeeRoles = new Set(["MEMBER", "ESTIMATOR"]);
const statusValues = new Set(["PENDING", "APPROVED", "REJECTED"]);
const includeRequest = {
  employee: { select: { id: true, name: true, email: true, phone: true, designation: true, status: true, role: true } },
  reviewer: { select: { id: true, name: true, email: true } },
  actions: {
    orderBy: { createdAt: "asc" },
    include: { actor: { select: { id: true, name: true, email: true } } },
  },
  attachments: { orderBy: { createdAt: "asc" } },
};

const employeeRoleGuard = (req, res, next) => {
  if (!employeeRoles.has(req.user.role)) {
    return res.status(403).json({ message: "Member or Estimator access required." });
  }
  next();
};

const requestReaderGuard = (req, res, next) => {
  if (!employeeRoles.has(req.user.role) && req.user.role !== "SUPER_ADMIN") {
    return res.status(403).json({ message: "Leave and overtime request access denied." });
  }
  next();
};

const parseDateOnly = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
};

const cleanupFile = (file) => {
  if (file?.path) fs.unlink(file.path, () => {});
};

const serializeRequest = (request) => ({
  ...request,
  attachments: request.attachments.map(({ id, originalName, mimeType, fileSize }) => ({
    id,
    originalName,
    mimeType,
    fileSize,
  })),
});

const buildWhere = (kind, query, employeeId) => {
  const where = employeeId ? { employeeId } : {};
  if (!employeeId && query.employeeId) {
    const requestedEmployeeId = Number(query.employeeId);
    if (!Number.isInteger(requestedEmployeeId) || requestedEmployeeId <= 0) {
      throw Object.assign(new Error("Invalid employee filter."), { status: 400 });
    }
    where.employeeId = requestedEmployeeId;
  }
  if (query.status) {
    if (!statusValues.has(query.status)) throw Object.assign(new Error("Invalid status filter."), { status: 400 });
    where.status = query.status;
  }
  if (kind === "leave" && query.leaveTypeId) {
    const leaveTypeId = Number(query.leaveTypeId);
    if (!Number.isInteger(leaveTypeId) || leaveTypeId <= 0) {
      throw Object.assign(new Error("Invalid leave type filter."), { status: 400 });
    }
    where.leaveTypeId = leaveTypeId;
  }

  const dateField = kind === "leave" ? "startDate" : "overtimeDate";
  if (query.period === "week" || query.period === "month") {
    const now = new Date();
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    if (query.period === "week") {
      start.setUTCDate(now.getUTCDate() - ((now.getUTCDay() + 6) % 7));
    }
    where[dateField] = { gte: start };
  } else if (query.fromDate || query.toDate) {
    const range = {};
    if (query.fromDate) {
      const from = parseDateOnly(query.fromDate);
      if (!from) throw Object.assign(new Error("Invalid start of date range."), { status: 400 });
      range.gte = from;
    }
    if (query.toDate) {
      const to = parseDateOnly(query.toDate);
      if (!to) throw Object.assign(new Error("Invalid end of date range."), { status: 400 });
      to.setUTCDate(to.getUTCDate() + 1);
      range.lt = to;
    }
    if (range.gte && range.lt && range.gte >= range.lt) {
      throw Object.assign(new Error("Date range start must not be after its end."), { status: 400 });
    }
    where[dateField] = range;
  } else if (query.period) {
    throw Object.assign(new Error("Period must be week or month."), { status: 400 });
  }

  const search = typeof query.search === "string" ? query.search.trim() : "";
  if (search) {
    where.OR = [
      { employeeName: { contains: search, mode: "insensitive" } },
      { employeeEmail: { contains: search, mode: "insensitive" } },
      { reason: { contains: search, mode: "insensitive" } },
      ...(kind === "leave" ? [{ leaveTypeName: { contains: search, mode: "insensitive" } }] : []),
    ];
  }
  return where;
};

const listRequests = async (req, res, kind, isAdmin) => {
  const model = kind === "leave" ? prisma.leaveRequest : prisma.overtimeRequest;
  try {
    const where = buildWhere(kind, req.query, isAdmin ? undefined : req.user.id);
    const requests = await model.findMany({
      where,
      include: includeRequest,
      orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
    });
    res.json({ success: true, requests: requests.map(serializeRequest) });
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ message: error.message });
    console.error(`List ${kind} requests failed:`, error);
    res.status(500).json({ message: `Failed to load ${kind} requests.` });
  }
};

const getRequest = async (req, res, kind) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid request ID." });
    const model = kind === "leave" ? prisma.leaveRequest : prisma.overtimeRequest;
    const request = await model.findUnique({ where: { id }, include: includeRequest });
    if (!request) return res.status(404).json({ message: "Request not found." });
    if (req.user.role !== "SUPER_ADMIN" && request.employeeId !== req.user.id) {
      return res.status(403).json({ message: "You can only view your own requests." });
    }
    res.json({ success: true, request: serializeRequest(request) });
  } catch (error) {
    console.error(`Get ${kind} request failed:`, error);
    res.status(500).json({ message: `Failed to load ${kind} request.` });
  }
};

const reviewRequest = async (req, res, kind) => {
  const decision = String(req.body.decision || "").toUpperCase();
  const comments = String(req.body.comments || "").trim() || null;
  const id = Number(req.params.id);
  if (!["APPROVED", "REJECTED"].includes(decision)) {
    return res.status(400).json({ message: "Choose APPROVED or REJECTED." });
  }
  if (decision === "REJECTED" && !comments) {
    return res.status(400).json({ message: "A rejection reason is required." });
  }
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid request ID." });

  const modelName = kind === "leave" ? "leaveRequest" : "overtimeRequest";
  const actionModelName = kind === "leave" ? "leaveRequestAction" : "overtimeRequestAction";
  try {
    const request = await prisma.$transaction(async (tx) => {
      const current = await tx[modelName].findUnique({ where: { id }, select: { id: true, status: true } });
      if (!current) throw Object.assign(new Error("Request not found."), { status: 404 });
      if (current.status !== "PENDING") {
        throw Object.assign(new Error(`This request has already been ${current.status.toLowerCase()}.`), { status: 409 });
      }

      const claimed = await tx[modelName].updateMany({
        where: { id, status: "PENDING" },
        data: {
          status: decision,
          reviewerId: req.user.id,
          reviewedAt: new Date(),
          reviewComments: comments,
        },
      });
      if (claimed.count !== 1) {
        throw Object.assign(new Error("This request was reviewed by another request."), { status: 409 });
      }
      await tx[actionModelName].create({
        data: {
          requestId: id,
          actorId: req.user.id,
          actorName: req.user.name,
          action: decision,
          comments,
        },
      });
      return tx[modelName].findUnique({ where: { id }, include: includeRequest });
    });
    res.json({ success: true, request: serializeRequest(request) });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    console.error(`Review ${kind} request failed:`, error);
    res.status(500).json({ message: `Failed to review ${kind} request.` });
  }
};

const createAttachmentData = (file, userId) => file ? {
  create: {
    originalName: file.originalname,
    storedName: file.filename,
    filePath: file.path,
    mimeType: file.mimetype,
    fileSize: file.size,
    uploadedById: userId,
  },
} : undefined;

export const createLeaveRequest = async (req, res) => {
  const file = req.file;
  try {
    const startDate = parseDateOnly(req.body.startDate);
    const endDate = parseDateOnly(req.body.endDate);
    const leaveTypeId = Number(req.body.leaveTypeId);
    const reason = String(req.body.reason || "").trim();
    if (!Number.isInteger(leaveTypeId) || leaveTypeId <= 0) {
      cleanupFile(file);
      return res.status(400).json({ message: "Select a valid leave type." });
    }
    if (!startDate || !endDate) {
      cleanupFile(file);
      return res.status(400).json({ message: "Enter valid leave start and end dates." });
    }
    if (endDate < startDate) {
      cleanupFile(file);
      return res.status(400).json({ message: "Leave end date cannot be before its start date." });
    }
    if (!reason || reason.length > 5000) {
      cleanupFile(file);
      return res.status(400).json({ message: "A reason of up to 5,000 characters is required." });
    }
    const leaveType = await prisma.leaveType.findFirst({ where: { id: leaveTypeId, isActive: true } });
    if (!leaveType) {
      cleanupFile(file);
      return res.status(400).json({ message: "The selected leave type is not active." });
    }
    const daysRequested = Math.floor((endDate.getTime() - startDate.getTime()) / 86400000) + 1;
    const request = await prisma.leaveRequest.create({
      data: {
        employeeId: req.user.id,
        employeeName: req.user.name,
        employeeEmail: req.user.email,
        leaveTypeId: leaveType.id,
        leaveTypeName: leaveType.name,
        startDate,
        endDate,
        daysRequested,
        reason,
        attachments: createAttachmentData(file, req.user.id),
        actions: {
          create: {
            actorId: req.user.id,
            actorName: req.user.name,
            action: "SUBMITTED",
            comments: "Leave request submitted.",
          },
        },
      },
      include: includeRequest,
    });
    res.status(201).json({ success: true, request: serializeRequest(request) });
  } catch (error) {
    cleanupFile(file);
    console.error("Create leave request failed:", error);
    res.status(500).json({ message: "Failed to submit leave request." });
  }
};

export const createOvertimeRequest = async (req, res) => {
  const file = req.file;
  try {
    const overtimeDate = parseDateOnly(req.body.overtimeDate);
    const hours = Number(req.body.hours);
    const reason = String(req.body.reason || "").trim();
    if (!overtimeDate) {
      cleanupFile(file);
      return res.status(400).json({ message: "Enter a valid overtime date." });
    }
    if (!Number.isFinite(hours) || hours <= 0) {
      cleanupFile(file);
      return res.status(400).json({ message: "Enter the overtime hours worked as a positive number." });
    }
    if (!reason || reason.length > 5000) {
      cleanupFile(file);
      return res.status(400).json({ message: "A reason of up to 5,000 characters is required." });
    }
    const request = await prisma.overtimeRequest.create({
      data: {
        employeeId: req.user.id,
        employeeName: req.user.name,
        employeeEmail: req.user.email,
        overtimeDate,
        hours,
        reason,
        attachments: createAttachmentData(file, req.user.id),
        actions: {
          create: {
            actorId: req.user.id,
            actorName: req.user.name,
            action: "SUBMITTED",
            comments: "Overtime request submitted.",
          },
        },
      },
      include: includeRequest,
    });
    res.status(201).json({ success: true, request: serializeRequest(request) });
  } catch (error) {
    cleanupFile(file);
    console.error("Create overtime request failed:", error);
    res.status(500).json({ message: "Failed to submit overtime request." });
  }
};

export const listMyLeaveRequests = (req, res) => listRequests(req, res, "leave", false);
export const listAllLeaveRequests = (req, res) => listRequests(req, res, "leave", true);
export const getLeaveRequest = (req, res) => getRequest(req, res, "leave");
export const reviewLeaveRequest = (req, res) => reviewRequest(req, res, "leave");

export const listMyOvertimeRequests = (req, res) => listRequests(req, res, "overtime", false);
export const listAllOvertimeRequests = (req, res) => listRequests(req, res, "overtime", true);
export const getOvertimeRequest = (req, res) => getRequest(req, res, "overtime");
export const reviewOvertimeRequest = (req, res) => reviewRequest(req, res, "overtime");

const viewAttachment = async (req, res, kind) => {
  try {
    const id = Number(req.params.attachmentId);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid attachment ID." });
    const isLeave = kind === "leave";
    const attachment = await (isLeave ? prisma.leaveRequestAttachment : prisma.overtimeRequestAttachment).findUnique({
      where: { id },
      include: { request: { select: { employeeId: true } } },
    });
    if (!attachment) return res.status(404).json({ message: "Attachment not found." });
    if (req.user.role !== "SUPER_ADMIN" && attachment.request.employeeId !== req.user.id) {
      return res.status(403).json({ message: "Attachment access denied." });
    }
    if (!fs.existsSync(attachment.filePath)) return res.status(404).json({ message: "Attachment file not found." });
    res.setHeader("Content-Type", attachment.mimeType);
    res.setHeader("Content-Disposition", `inline; filename="${path.basename(attachment.originalName)}"`);
    fs.createReadStream(attachment.filePath).pipe(res);
  } catch (error) {
    console.error(`View ${kind} request attachment failed:`, error);
    res.status(500).json({ message: "Failed to open attachment." });
  }
};

export const viewLeaveRequestAttachment = (req, res) => viewAttachment(req, res, "leave");
export const viewOvertimeRequestAttachment = (req, res) => viewAttachment(req, res, "overtime");

export const listLeaveTypes = async (req, res) => {
  try {
    const where = employeeRoles.has(req.user.role) && req.query.includeInactive !== "true"
      ? { isActive: true }
      : req.query.activeOnly === "true" ? { isActive: true } : {};
    const leaveTypes = await prisma.leaveType.findMany({ where, orderBy: { name: "asc" } });
    res.json({ success: true, leaveTypes });
  } catch (error) {
    console.error("List leave types failed:", error);
    res.status(500).json({ message: "Failed to load leave types." });
  }
};

export const createLeaveType = async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const description = String(req.body.description || "").trim() || null;
    if (!name || name.length > 100) return res.status(400).json({ message: "A leave type name of up to 100 characters is required." });
    const duplicate = await prisma.leaveType.findFirst({ where: { name: { equals: name, mode: "insensitive" } } });
    if (duplicate) return res.status(409).json({ message: "A leave type with this name already exists." });
    const leaveType = await prisma.leaveType.create({ data: { name, description } });
    res.status(201).json({ success: true, leaveType });
  } catch (error) {
    if (error?.code === "P2002") return res.status(409).json({ message: "A leave type with this name already exists." });
    console.error("Create leave type failed:", error);
    res.status(500).json({ message: "Failed to create leave type." });
  }
};

export const updateLeaveType = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const data = {};
    if (req.body.name !== undefined) {
      const name = String(req.body.name).trim();
      if (!name || name.length > 100) return res.status(400).json({ message: "A leave type name of up to 100 characters is required." });
      const duplicate = await prisma.leaveType.findFirst({
        where: { id: { not: id }, name: { equals: name, mode: "insensitive" } },
      });
      if (duplicate) return res.status(409).json({ message: "A leave type with this name already exists." });
      data.name = name;
    }
    if (req.body.description !== undefined) data.description = String(req.body.description).trim() || null;
    if (typeof req.body.isActive === "boolean") data.isActive = req.body.isActive;
    const leaveType = await prisma.leaveType.update({ where: { id }, data });
    res.json({ success: true, leaveType });
  } catch (error) {
    if (error?.code === "P2002") return res.status(409).json({ message: "A leave type with this name already exists." });
    if (error?.code === "P2025") return res.status(404).json({ message: "Leave type not found." });
    console.error("Update leave type failed:", error);
    res.status(500).json({ message: "Failed to update leave type." });
  }
};

export const deleteLeaveType = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const used = await prisma.leaveRequest.count({ where: { leaveTypeId: id } });
    if (used) return res.status(409).json({ message: "This leave type is used by requests. Deactivate it instead." });
    await prisma.leaveType.delete({ where: { id } });
    res.json({ success: true, message: "Leave type deleted." });
  } catch (error) {
    if (error?.code === "P2025") return res.status(404).json({ message: "Leave type not found." });
    console.error("Delete leave type failed:", error);
    res.status(500).json({ message: "Failed to delete leave type." });
  }
};

export { employeeRoleGuard, requestReaderGuard };
