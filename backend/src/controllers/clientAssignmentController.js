import fs from "node:fs";
import prisma from "../config/database.js";
import { generateQuotationPdf } from "./quotationPdfController.js";

const TASK_TYPES = new Map([
  ["FOLLOW_UP_ESTIMATE", "Follow up on estimate"],
  ["DISCUSS_REQUIREMENT", "Discuss machine requirement"],
  ["VISIT_CLIENT", "Visit client"],
  ["COLLECT_PAYMENT", "Collect payment"],
  ["DISCUSS_DELIVERY_INSTALLATION", "Discuss delivery or installation"],
  ["OTHER", "Other"],
]);
const ASSIGNMENT_STATUSES = new Set([
  "ASSIGNED",
  "IN_PROGRESS",
  "COMPLETED",
  "UNABLE_TO_COMPLETE",
  "CANCELLED",
]);
const EMPLOYEE_ROLES = ["MEMBER", "ESTIMATOR"];

const assignmentInclude = {
  client: {
    select: {
      id: true,
      name: true,
      company: true,
      phone: true,
      email: true,
      address: true,
      city: true,
    },
  },
  createdBy: { select: { id: true, name: true, role: true } },
  assignedTo: { select: { id: true, name: true, role: true, designation: true } },
  reason: { select: { id: true, name: true } },
  tasks: { orderBy: { id: "asc" } },
  machines: { orderBy: { id: "asc" } },
  estimates: {
    orderBy: { id: "asc" },
    include: { externalEstimate: { select: { id: true } } },
  },
  updates: {
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: { employee: { select: { id: true, name: true, role: true } } },
  },
  events: {
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: { actor: { select: { id: true, name: true, role: true } } },
  },
};
const assignmentListInclude = {
  client: assignmentInclude.client,
  createdBy: assignmentInclude.createdBy,
  assignedTo: assignmentInclude.assignedTo,
  reason: assignmentInclude.reason,
  tasks: { orderBy: { id: "asc" } },
  machines: { orderBy: { id: "asc" } },
  estimates: {
    orderBy: { id: "asc" },
    include: { externalEstimate: { select: { id: true } } },
  },
};

const isSuperAdmin = (user) => user.role === "SUPER_ADMIN";
const isEmployee = (user) => EMPLOYEE_ROLES.includes(user.role);

const roleGate = (allowSuperAdmin, allowEmployees) => (req, res, next) => {
  if (allowSuperAdmin && isSuperAdmin(req.user)) return next();
  if (allowEmployees && isEmployee(req.user)) return next();
  return res.status(403).json({ message: "Assignment access denied." });
};

const optionalText = (value) => {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text || null;
};

const validDate = (value, { optional = false } = {}) => {
  if ((value === undefined || value === null || value === "") && optional) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    ? date
    : null;
};

const dateRange = (fromValue, toValue) => {
  if (!fromValue && !toValue) return { range: null };
  const from = fromValue ? validDate(fromValue) : null;
  const to = toValue ? validDate(toValue) : null;
  if ((fromValue && !from) || (toValue && !to)) {
    return { error: "Dates must use YYYY-MM-DD." };
  }
  if (from && to && from > to) return { error: "Start date must not be after end date." };
  const range = {};
  if (from) range.gte = from;
  if (to) {
    const end = new Date(to);
    end.setUTCDate(end.getUTCDate() + 1);
    range.lt = end;
  }
  return { range };
};

const taskInput = (input) => {
  if (!Array.isArray(input) || input.length === 0 || input.length > 12) {
    return { error: "Select between 1 and 12 tasks." };
  }
  const seen = new Set();
  const tasks = [];
  for (const raw of input) {
    const type = String(raw?.taskType || "").toUpperCase();
    if (!TASK_TYPES.has(type)) return { error: "One or more task types are invalid." };
    const description = type === "OTHER"
      ? optionalText(raw.description)
      : TASK_TYPES.get(type);
    if (type === "OTHER" && (!description || description.length > 300)) {
      return { error: "Enter a custom description for the Other task (maximum 300 characters)." };
    }
    if (seen.has(`${type}:${description}`)) continue;
    seen.add(`${type}:${description}`);
    tasks.push({ taskType: type, description });
  }
  return { tasks };
};

const parseSelectionKeys = (input) => {
  if (!Array.isArray(input) || input.length < 1 || input.length > 50) {
    return { error: "Select between 1 and 50 machines." };
  }
  const clientMachineIds = [];
  const quotationItemIds = [];
  const seen = new Set();
  for (const raw of input) {
    const key = typeof raw === "string"
      ? raw
      : raw?.clientMachineId
        ? `cm-${raw.clientMachineId}`
        : raw?.quotationItemId
          ? `qi-${raw.quotationItemId}`
          : "";
    const match = key.match(/^(cm|qi)-(\d+)$/);
    if (!match || Number(match[2]) <= 0) return { error: "One or more selected machines are invalid." };
    if (seen.has(key)) return { error: "Do not select the same machine more than once." };
    seen.add(key);
    (match[1] === "cm" ? clientMachineIds : quotationItemIds).push(Number(match[2]));
  }
  return { clientMachineIds, quotationItemIds };
};

const fetchMachineSnapshots = async (clientId, selection) => {
  const [clientMachines, quotationItems] = await Promise.all([
    selection.clientMachineIds.length
      ? prisma.clientMachine.findMany({
          where: { id: { in: selection.clientMachineIds }, customerId: clientId },
          orderBy: { id: "asc" },
        })
      : [],
    selection.quotationItemIds.length
      ? prisma.quotationItem.findMany({
          where: {
            id: { in: selection.quotationItemIds },
            quotation: { customerId: clientId },
          },
          include: {
            quotation: { select: { id: true, quotationNumber: true, date: true } },
            product: { select: { name: true, category: { select: { name: true } } } },
            attachments: {
              orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
              select: {
                id: true,
                productName: true,
                model: true,
                categoryName: true,
                description: true,
                machineImage: true,
                specifications: true,
                includedItems: true,
                technicalContentBlocks: true,
                quantity: true,
                unit: true,
                unitPrice: true,
                amount: true,
              },
            },
          },
          orderBy: { id: "asc" },
        })
      : [],
  ]);
  if (
    clientMachines.length !== selection.clientMachineIds.length ||
    quotationItems.length !== selection.quotationItemIds.length
  ) {
    return { error: "A selected machine or estimate does not belong to this client." };
  }
  return {
    machines: [
      ...clientMachines.map((machine) => ({
        clientMachineId: machine.id,
        quotationItemId: null,
        quotationId: null,
        categoryName: machine.categoryName,
        machineName: machine.machineName,
        model: machine.model,
        quantity: machine.quantity,
        quotedAmount: machine.quotedPrice,
        requirements: null,
        machineNotes: machine.notes,
        additionalDetails: machine.details,
        attachments: null,
        quotationNumber: null,
        estimateDate: null,
      })),
      ...quotationItems.map((item) => ({
        clientMachineId: null,
        quotationItemId: item.id,
        quotationId: item.quotationId,
        categoryName: item.product.category?.name || "Uncategorized",
        machineName: item.productName || item.product.name,
        model: item.model || null,
        quantity: item.quantity,
        quotedAmount: item.amount,
        requirements: item.specifications || item.description || null,
        machineNotes: item.description || null,
        additionalDetails: item.includedItems || null,
        attachments: item.attachments.length ? JSON.stringify(item.attachments) : null,
        quotationNumber: item.quotation.quotationNumber,
        estimateDate: item.quotation.date,
      })),
    ],
  };
};

const applyMachineAttachmentSelection = (machines, rawSelection) => {
  if (rawSelection === undefined) return { machines };
  if (!rawSelection || typeof rawSelection !== "object" || Array.isArray(rawSelection)) {
    return { error: "Machine attachment selection is invalid." };
  }
  const allowedKeys = new Set(machines.filter((machine) => machine.quotationItemId).map((machine) => `qi-${machine.quotationItemId}`));
  for (const [key, ids] of Object.entries(rawSelection)) {
    if (!allowedKeys.has(key) || !Array.isArray(ids) || ids.length > 50) {
      return { error: "One or more selected machine attachments are invalid." };
    }
    const parsedIds = ids.map(Number);
    if (
      parsedIds.some((id) => !Number.isInteger(id) || id <= 0) ||
      new Set(parsedIds).size !== parsedIds.length
    ) {
      return { error: "One or more selected machine attachments are invalid." };
    }
  }
  const snapshots = machines.map((machine) => {
    if (!machine.quotationItemId) return { ...machine, attachments: null };
    let available = [];
    try {
      available = machine.attachments ? JSON.parse(machine.attachments) : [];
    } catch {
      return null;
    }
    const selectedIds = new Set((rawSelection[`qi-${machine.quotationItemId}`] || []).map(Number));
    const attachments = available.filter((attachment) => selectedIds.has(attachment.id));
    if (attachments.length !== selectedIds.size) return null;
    return {
      ...machine,
      attachments: attachments.length ? JSON.stringify(attachments) : null,
    };
  });
  if (snapshots.some((machine) => machine === null)) {
    return { error: "A selected machine attachment does not belong to the selected estimate." };
  }
  return { machines: snapshots };
};

const fetchExternalEstimateSnapshots = async (clientId, input) => {
  if (!Array.isArray(input) || input.length > 50) {
    return { error: "External estimate selection is invalid." };
  }
  const ids = input.map(Number);
  if (
    ids.some((id) => !Number.isInteger(id) || id <= 0) ||
    new Set(ids).size !== ids.length
  ) {
    return { error: "One or more selected external estimates are invalid." };
  }
  const estimates = ids.length
    ? await prisma.externalEstimate.findMany({
        where: { id: { in: ids }, customerId: clientId },
        select: {
          id: true,
          originalName: true,
          estimateNumber: true,
          estimateDate: true,
          notes: true,
        },
      })
    : [];
  if (estimates.length !== ids.length) {
    return { error: "An external estimate does not belong to this client." };
  }
  return {
    estimates: estimates.map((estimate) => ({
      externalEstimateId: estimate.id,
      originalName: estimate.originalName,
      estimateNumber: estimate.estimateNumber,
      estimateDate: estimate.estimateDate,
      notes: estimate.notes,
    })),
  };
};

const validateAssignmentInput = async (body, { current = null, actorId }) => {
  const clientId = Number(body.clientId ?? current?.clientId);
  const assignedToId = Number(body.assignedToId ?? current?.assignedToId);
  const reasonId = Number(body.reasonId ?? current?.reasonId);
  if (!Number.isInteger(clientId) || clientId <= 0) return { error: "Select a valid client." };
  if (!Number.isInteger(assignedToId) || assignedToId <= 0) return { error: "Select an active Member or Estimator." };
  if (!Number.isInteger(reasonId) || reasonId <= 0) return { error: "Select an assignment reason." };

  const [client, assignee, reason] = await Promise.all([
    prisma.customer.findUnique({ where: { id: clientId }, select: { id: true } }),
    prisma.user.findFirst({
      where: { id: assignedToId, role: { in: EMPLOYEE_ROLES }, status: "ACTIVE" },
      select: { id: true },
    }),
    current?.reasonId === reasonId
      ? prisma.assignmentReason.findUnique({ where: { id: reasonId }, select: { id: true, name: true } })
      : prisma.assignmentReason.findFirst({
          where: { id: reasonId, isActive: true },
          select: { id: true, name: true },
        }),
  ]);
  if (!client) return { error: "Client not found." };
  if (!assignee) return { error: "The selected employee is not active or eligible for assignments." };
  if (!reason) return { error: "Select an active assignment reason." };

  const instructions = optionalText(body.instructions);
  if (instructions?.length > 5000) return { error: "Instructions must be 5,000 characters or fewer." };
  const assignedDate = body.assignedDate === undefined && current
    ? current.assignedDate
    : validDate(body.assignedDate) || (!body.assignedDate && !current ? new Date() : null);
  const dueDate = body.dueDate === undefined && current
    ? current.dueDate
    : validDate(body.dueDate, { optional: true });
  if (!assignedDate) return { error: "Enter a valid assigned date." };
  if (body.dueDate && !dueDate) return { error: "Enter a valid due date." };

  let tasks;
  if (body.tasks === undefined && current) {
    tasks = current.tasks.map(({ taskType, description }) => ({ taskType, description }));
  } else {
    const taskResult = taskInput(body.tasks);
    if (taskResult.error) return taskResult;
    tasks = taskResult.tasks;
  }

  let machines;
  if (body.machines === undefined && current) {
    machines = current.machines.map((machine) => ({
      clientMachineId: machine.clientMachineId,
      quotationItemId: machine.quotationItemId,
      quotationId: machine.quotationId,
      categoryName: machine.categoryName,
      machineName: machine.machineName,
      model: machine.model,
      quantity: machine.quantity,
      quotedAmount: machine.quotedAmount,
      requirements: machine.requirements,
      machineNotes: machine.machineNotes,
      additionalDetails: machine.additionalDetails,
      attachments: machine.attachments,
      quotationNumber: machine.quotationNumber,
      estimateDate: machine.estimateDate,
    }));
  } else {
    const selection = parseSelectionKeys(body.machines);
    if (selection.error) return selection;
    const machineResult = await fetchMachineSnapshots(clientId, selection);
    if (machineResult.error) return machineResult;
    machines = machineResult.machines;
  }
  if (body.machineAttachments === undefined && current) {
    // Keep only the attachment snapshots already selected for this assignment.
  } else {
    const attachmentResult = applyMachineAttachmentSelection(machines, body.machineAttachments || {});
    if (attachmentResult.error) return attachmentResult;
    machines = attachmentResult.machines;
  }

  let estimates;
  if (body.externalEstimateIds === undefined && current) {
    estimates = current.estimates.map((estimate) => ({
      externalEstimateId: estimate.externalEstimateId,
      originalName: estimate.originalName,
      estimateNumber: estimate.estimateNumber,
      estimateDate: estimate.estimateDate,
      notes: estimate.notes,
    }));
  } else {
    const estimateResult = await fetchExternalEstimateSnapshots(
      clientId,
      body.externalEstimateIds || []
    );
    if (estimateResult.error) return estimateResult;
    estimates = estimateResult.estimates;
  }

  return {
    values: {
      clientId,
      assignedToId,
      reasonId,
      reasonName: reason.name,
      instructions,
      assignedDate,
      dueDate,
      tasks,
      machines,
      estimates,
      actorId,
    },
  };
};

const eventDetails = (assignment) => ({
  clientId: assignment.clientId,
  assignedToId: assignment.assignedToId,
  reasonId: assignment.reasonId,
  reasonName: assignment.reasonName,
  instructions: assignment.instructions,
  assignedDate: assignment.assignedDate,
  dueDate: assignment.dueDate,
  status: assignment.status,
  tasks: assignment.tasks.map((task) => ({ taskType: task.taskType, description: task.description })),
  machines: assignment.machines.map((machine) => ({
    clientMachineId: machine.clientMachineId,
    quotationItemId: machine.quotationItemId,
    machineName: machine.machineName,
    model: machine.model,
    attachmentIds: (() => {
      try {
        return machine.attachments ? JSON.parse(machine.attachments).map((attachment) => attachment.id) : [];
      } catch {
        return [];
      }
    })(),
  })),
  externalEstimateIds: assignment.estimates.map((estimate) => estimate.externalEstimateId).filter(Boolean),
});

const recordEvent = async (tx, assignmentId, user, eventType, details) => {
  await tx.clientAssignmentEvent.create({
    data: {
      assignmentId,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      eventType,
      details: JSON.stringify(details),
    },
  });
};

const persistSelections = async (tx, assignmentId, values) => {
  await tx.clientAssignmentMachine.createMany({
    data: values.machines.map((machine) => ({ assignmentId, ...machine })),
  });
  await tx.clientAssignmentTask.createMany({
    data: values.tasks.map((task) => ({ assignmentId, ...task })),
  });
  if (values.estimates.length) {
    await tx.clientAssignmentExternalEstimate.createMany({
      data: values.estimates.map((estimate) => ({ assignmentId, ...estimate })),
    });
  }
};

const addAndFilter = (where, clause) => {
  where.AND = [...(where.AND || []), clause];
};

const buildAssignmentWhere = async (req) => {
  const where = {};
  if (!isSuperAdmin(req.user)) where.assignedToId = req.user.id;

  if (isSuperAdmin(req.user) && req.query.employeeId) {
    const employeeId = Number(req.query.employeeId);
    if (!Number.isInteger(employeeId) || employeeId <= 0) return { error: "Invalid employee filter." };
    where.assignedToId = employeeId;
  }
  if (req.query.status) {
    const status = String(req.query.status).toUpperCase();
    if (!ASSIGNMENT_STATUSES.has(status)) return { error: "Invalid assignment status filter." };
    where.status = status;
  }
  if (req.query.clientId) {
    const clientId = Number(req.query.clientId);
    if (!Number.isInteger(clientId) || clientId <= 0) return { error: "Invalid client filter." };
    where.clientId = clientId;
  }
  if (req.query.taskType) {
    const taskType = String(req.query.taskType).toUpperCase();
    if (!TASK_TYPES.has(taskType)) return { error: "Invalid task type filter." };
    where.tasks = { some: { taskType } };
  }
  if (req.query.client) {
    addAndFilter(where, {
      client: {
        OR: [
          { name: { contains: String(req.query.client), mode: "insensitive" } },
          { company: { contains: String(req.query.client), mode: "insensitive" } },
        ],
      },
    });
  }
  if (req.query.category) {
    addAndFilter(where, {
      machines: { some: { categoryName: String(req.query.category) } },
    });
  }
  if (req.query.machineModel) {
    addAndFilter(where, {
      machines: { some: { model: { contains: String(req.query.machineModel), mode: "insensitive" } } },
    });
  }

  const assignedRange = dateRange(req.query.assignedFrom, req.query.assignedTo);
  if (assignedRange.error) return assignedRange;
  if (assignedRange.range) where.assignedDate = assignedRange.range;
  const dueRange = dateRange(req.query.dueFrom, req.query.dueTo);
  if (dueRange.error) return dueRange;
  if (dueRange.range) where.dueDate = dueRange.range;
  return { where };
};

const serializeAssignment = (assignment, { detailed = false, admin = false } = {}) => {
  const tasks = assignment.tasks.map((task) => ({
    id: task.id,
    taskType: task.taskType,
    label: TASK_TYPES.get(task.taskType) || task.taskType,
    description: task.description,
  }));
  const machines = assignment.machines.map((machine) => ({
    id: machine.id,
    clientMachineId: machine.clientMachineId,
    quotationItemId: machine.quotationItemId,
    quotationId: machine.quotationId,
    categoryName: machine.categoryName,
    machineName: machine.machineName,
    model: machine.model,
    quantity: machine.quantity,
    quotedAmount: machine.quotedAmount,
    requirements: machine.requirements,
    machineNotes: machine.machineNotes,
    additionalDetails: machine.additionalDetails,
    attachments: detailed ? (() => {
      try {
        return machine.attachments ? JSON.parse(machine.attachments) : [];
      } catch {
        return [];
      }
    })() : [],
    quotationNumber: machine.quotationNumber,
    estimateDate: machine.estimateDate,
  }));
  const assignmentData = {
    id: assignment.id,
    client: {
      id: assignment.client.id,
      name: assignment.client.name,
      company: assignment.client.company,
    },
    assignedTo: assignment.assignedTo
      ? {
          id: assignment.assignedTo.id,
          name: assignment.assignedTo.name,
          role: assignment.assignedTo.role,
          designation: assignment.assignedTo.designation,
        }
      : null,
    assignedBy: assignment.createdBy,
    reason: { id: assignment.reason.id, name: assignment.reasonName },
    instructions: assignment.instructions,
    assignedDate: assignment.assignedDate,
    dueDate: assignment.dueDate,
    status: assignment.status,
    tasks,
    machines,
    estimates: assignment.estimates.map((estimate) => ({
      id: estimate.externalEstimateId,
      selectionId: estimate.id,
      originalName: estimate.originalName,
      estimateNumber: estimate.estimateNumber,
      estimateDate: estimate.estimateDate,
      notes: estimate.notes,
      available: Boolean(estimate.externalEstimateId),
    })),
    createdAt: assignment.createdAt,
    updatedAt: assignment.updatedAt,
  };

  if (!detailed) {
    return assignmentData;
  }
  const showAddress = tasks.some((task) => task.taskType === "VISIT_CLIENT");
  assignmentData.client = {
    ...assignmentData.client,
    contactName: assignment.client.name,
    phone: assignment.client.phone,
    email: assignment.client.email,
    ...(showAddress
      ? {
          address: assignment.client.address,
          city: assignment.client.city,
        }
      : {}),
  };
  assignmentData.updates = assignment.updates.map((update) => ({
    id: update.id,
    employee: update.employee,
    statusAfter: update.statusAfter,
    whatDone: update.whatDone,
    clientResponse: update.clientResponse,
    paymentUpdate: update.paymentUpdate,
    nextAction: update.nextAction,
    nextFollowupDate: update.nextFollowupDate,
    createdAt: update.createdAt,
  }));
  if (admin) {
    assignmentData.events = assignment.events.map((event) => ({
      id: event.id,
      actor: event.actor || { name: event.actorName, role: event.actorRole },
      eventType: event.eventType,
      details: (() => {
        try {
          return event.details ? JSON.parse(event.details) : null;
        } catch {
          return event.details;
        }
      })(),
      createdAt: event.createdAt,
    }));
  }
  return assignmentData;
};

const getAssignmentForUser = (id, user) =>
  prisma.clientAssignment.findFirst({
    where: {
      id,
      ...(isSuperAdmin(user) ? {} : { assignedToId: user.id }),
    },
    include: assignmentInclude,
  });

const writeSelectionsAndEvent = async (tx, assignmentId, values, user, eventType, details) => {
  await persistSelections(tx, assignmentId, values);
  await recordEvent(tx, assignmentId, user, eventType, details);
};

export const listAssignmentReasons = async (_req, res) => {
  try {
    const reasons = await prisma.assignmentReason.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
    return res.json({ reasons });
  } catch (error) {
    console.error("List assignment reasons failed:", error);
    return res.status(500).json({ message: "Unable to load assignment reasons." });
  }
};

export const createAssignmentReason = async (req, res) => {
  const name = optionalText(req.body?.name);
  if (!name || name.length > 160) {
    return res.status(400).json({ message: "Reason name is required and must be 160 characters or fewer." });
  }
  try {
    const duplicate = await prisma.assignmentReason.findFirst({
      where: { name: { equals: name, mode: "insensitive" } },
      select: { id: true },
    });
    if (duplicate) return res.status(409).json({ message: "That assignment reason already exists." });
    const reason = await prisma.assignmentReason.create({
      data: { name, createdById: req.user.id },
      select: { id: true, name: true },
    });
    return res.status(201).json({ reason });
  } catch (error) {
    console.error("Create assignment reason failed:", error);
    return res.status(500).json({ message: "Unable to create assignment reason." });
  }
};

export const updateAssignmentReason = async (req, res) => {
  const id = Number(req.params.reasonId);
  const name = optionalText(req.body?.name);
  const isActive = req.body?.isActive;
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid reason ID." });
  if (name !== null && name !== undefined && (!name || name.length > 160)) {
    return res.status(400).json({ message: "Reason name must be between 1 and 160 characters." });
  }
  if (isActive !== undefined && typeof isActive !== "boolean") {
    return res.status(400).json({ message: "isActive must be true or false." });
  }
  try {
    const existing = await prisma.assignmentReason.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ message: "Assignment reason not found." });
    if (name && name.toLowerCase() !== existing.name.toLowerCase()) {
      const duplicate = await prisma.assignmentReason.findFirst({
        where: { id: { not: id }, name: { equals: name, mode: "insensitive" } },
        select: { id: true },
      });
      if (duplicate) return res.status(409).json({ message: "That assignment reason already exists." });
    }
    const reason = await prisma.assignmentReason.update({
      where: { id },
      data: { ...(name ? { name } : {}), ...(isActive === undefined ? {} : { isActive }) },
      select: { id: true, name: true, isActive: true },
    });
    return res.json({ reason });
  } catch (error) {
    console.error("Update assignment reason failed:", error);
    return res.status(500).json({ message: "Unable to update assignment reason." });
  }
};

export const listAssignmentEmployees = async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      where: {
        role: { in: EMPLOYEE_ROLES },
        ...(req.query.includeInactive === "1" ? {} : { status: "ACTIVE" }),
      },
      select: { id: true, name: true, email: true, role: true, designation: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    return res.json({ users });
  } catch (error) {
    console.error("List assignment employees failed:", error);
    return res.status(500).json({ message: "Unable to load active Members and Estimators." });
  }
};

export const listAssignmentClients = async (req, res) => {
  const search = optionalText(req.query.search);
  try {
    const clients = await prisma.customer.findMany({
      where: search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { company: { contains: search, mode: "insensitive" } },
            ],
          }
        : undefined,
      select: { id: true, name: true, company: true },
      orderBy: [{ company: "asc" }, { name: "asc" }],
      take: 300,
    });
    return res.json({ clients });
  } catch (error) {
    console.error("List assignment clients failed:", error);
    return res.status(500).json({ message: "Unable to load clients for assignment." });
  }
};

export const getAssignmentClientOptions = async (req, res) => {
  const clientId = Number(req.params.clientId);
  if (!Number.isInteger(clientId) || clientId <= 0) {
    return res.status(400).json({ message: "Invalid client ID." });
  }
  try {
    const client = await prisma.customer.findUnique({
      where: { id: clientId },
      select: {
        id: true,
        name: true,
        company: true,
        phone: true,
        email: true,
        address: true,
        city: true,
        machineEntries: {
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: {
            id: true,
            categoryName: true,
            machineName: true,
            model: true,
            quantity: true,
            quotedPrice: true,
            notes: true,
            details: true,
          },
        },
        quotations: {
          orderBy: [{ date: "desc" }, { id: "desc" }],
          select: {
            id: true,
            quotationNumber: true,
            date: true,
            items: {
              orderBy: { id: "asc" },
              select: {
                id: true,
                productName: true,
                model: true,
                quantity: true,
                amount: true,
                specifications: true,
                includedItems: true,
                description: true,
                attachments: {
                  orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
                  select: {
                    id: true,
                    productName: true,
                    model: true,
                    description: true,
                    specifications: true,
                    includedItems: true,
                  },
                },
                product: {
                  select: { name: true, category: { select: { name: true } } },
                },
              },
            },
          },
        },
        externalEstimates: {
          orderBy: [{ estimateDate: "desc" }, { id: "desc" }],
          select: {
            id: true,
            originalName: true,
            estimateNumber: true,
            estimateDate: true,
            notes: true,
          },
        },
      },
    });
    if (!client) return res.status(404).json({ message: "Client not found." });
    const machines = [
      ...client.machineEntries.map((machine) => ({
        key: `cm-${machine.id}`,
        clientMachineId: machine.id,
        categoryName: machine.categoryName,
        machineName: machine.machineName,
        model: machine.model,
        quantity: machine.quantity,
        quotedAmount: machine.quotedPrice,
        requirements: null,
        machineNotes: machine.notes,
        additionalDetails: machine.details,
        attachments: null,
        quotationNumber: null,
        estimateDate: null,
        estimateReferences: [],
      })),
      ...client.quotations.flatMap((quotation) =>
        quotation.items.map((item) => ({
          key: `qi-${item.id}`,
          quotationItemId: item.id,
          quotationId: quotation.id,
          categoryName: item.product.category?.name || "Uncategorized",
          machineName: item.productName || item.product.name,
          model: item.model || null,
          quantity: item.quantity,
          quotedAmount: item.amount,
          requirements: item.specifications || item.description || null,
          machineNotes: item.description || null,
          additionalDetails: item.includedItems || null,
          quotationNumber: quotation.quotationNumber,
          estimateDate: quotation.date,
          attachments: item.attachments,
          estimateReferences: [],
        }))
      ),
    ];
    for (const machine of machines) {
      machine.estimateReferences = client.quotations
        .filter((quotation) =>
          quotation.items.some((item) =>
            machine.quotationItemId === item.id ||
            (machine.machineName === (item.productName || item.product.name) &&
              machine.model === (item.model || null))
          )
        )
        .map((quotation) => ({
          id: quotation.id,
          quotationNumber: quotation.quotationNumber,
          date: quotation.date,
        }));
    }
    return res.json({
      client: {
        id: client.id,
        name: client.name,
        company: client.company,
        phone: client.phone,
        email: client.email,
        address: client.address,
        city: client.city,
      },
      machines,
      externalEstimates: client.externalEstimates,
    });
  } catch (error) {
    console.error("Get assignment client options failed:", error);
    return res.status(500).json({ message: "Unable to load client assignment options." });
  }
};

export const listAssignments = async (req, res) => {
  try {
    const filters = await buildAssignmentWhere(req);
    if (filters.error) return res.status(400).json({ message: filters.error });
    const assignments = await prisma.clientAssignment.findMany({
      where: filters.where,
      include: assignmentListInclude,
      orderBy: [{ dueDate: "asc" }, { assignedDate: "desc" }, { id: "desc" }],
    });
    const serialized = assignments.map((assignment) =>
      serializeAssignment(assignment, { admin: isSuperAdmin(req.user) })
    );
    const active = assignments.filter((assignment) =>
      ["ASSIGNED", "IN_PROGRESS"].includes(assignment.status)
    );
    const byEmployee = new Map();
    for (const assignment of active) {
      const employeeKey = assignment.assignedTo?.id || 0;
      const employee = byEmployee.get(employeeKey) || {
        id: assignment.assignedTo?.id || null,
        name: assignment.assignedTo?.name || "Unassigned",
        role: assignment.assignedTo?.role || null,
        count: 0,
      };
      employee.count += 1;
      byEmployee.set(employeeKey, employee);
    }
    return res.json({
      assignments: serialized,
      summary: {
        active: active.length,
        byEmployee: [...byEmployee.values()].sort((a, b) => b.count - a.count),
        pendingFollowUps: active.filter((assignment) =>
          assignment.tasks.some((task) => task.taskType === "FOLLOW_UP_ESTIMATE")
        ).length,
        pendingPayments: active.filter((assignment) =>
          assignment.tasks.some((task) => task.taskType === "COLLECT_PAYMENT")
        ).length,
        completed: assignments.filter((assignment) => assignment.status === "COMPLETED").length,
      },
    });
  } catch (error) {
    console.error("List assignments failed:", error);
    return res.status(500).json({ message: "Unable to load assignments." });
  }
};

export const createAssignment = async (req, res) => {
  const validation = await validateAssignmentInput(req.body, { actorId: req.user.id });
  if (validation.error) return res.status(400).json({ message: validation.error });
  const values = validation.values;
  try {
    const assignmentId = await prisma.$transaction(async (tx) => {
      const created = await tx.clientAssignment.create({
        data: {
          clientId: values.clientId,
          createdById: req.user.id,
          assignedToId: values.assignedToId,
          reasonId: values.reasonId,
          reasonName: values.reasonName,
          instructions: values.instructions,
          assignedDate: values.assignedDate,
          dueDate: values.dueDate,
          status: "ASSIGNED",
        },
        select: { id: true },
      });
      await writeSelectionsAndEvent(
        tx,
        created.id,
        values,
        req.user,
        "CREATED",
        { after: { ...eventDetails({ ...values, status: "ASSIGNED" }) } }
      );
      return created.id;
    }, { timeout: 15000 });
    const assignment = await prisma.clientAssignment.findUnique({
      where: { id: assignmentId },
      include: assignmentInclude,
    });
    return res.status(201).json({
      assignment: serializeAssignment(assignment, { detailed: true, admin: true }),
    });
  } catch (error) {
    console.error("Create assignment failed:", error);
    return res.status(500).json({ message: "Unable to create assignment." });
  }
};

export const getAssignment = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid assignment ID." });
  try {
    const assignment = await getAssignmentForUser(id, req.user);
    if (!assignment) return res.status(404).json({ message: "Assignment not found." });
    const data = serializeAssignment(assignment, {
      detailed: true,
      admin: isSuperAdmin(req.user),
    });
    const quotationIds = [...new Set(assignment.machines.map((machine) => machine.quotationId).filter(Boolean))];
    if (quotationIds.length) {
      const [itemCounts, selectedCounts] = await Promise.all([
        prisma.quotationItem.groupBy({
          by: ["quotationId"],
          where: { quotationId: { in: quotationIds } },
          _count: { _all: true },
        }),
        prisma.clientAssignmentMachine.groupBy({
          by: ["quotationId"],
          where: { assignmentId: id, quotationId: { in: quotationIds }, quotationItemId: { not: null } },
          _count: { _all: true },
        }),
      ]);
      const totalByQuotation = new Map(itemCounts.map((item) => [item.quotationId, item._count._all]));
      const selectedByQuotation = new Map(selectedCounts.map((item) => [item.quotationId, item._count._all]));
      data.machines = data.machines.map((machine) => ({
        ...machine,
        quotationPdfAvailable:
          Boolean(machine.quotationId) &&
          totalByQuotation.get(machine.quotationId) === selectedByQuotation.get(machine.quotationId),
      }));
    }
    return res.json({ assignment: data });
  } catch (error) {
    console.error("Get assignment failed:", error);
    return res.status(500).json({ message: "Unable to load assignment." });
  }
};

export const updateAssignment = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid assignment ID." });
  try {
    const current = await prisma.clientAssignment.findUnique({
      where: { id },
      include: assignmentInclude,
    });
    if (!current) return res.status(404).json({ message: "Assignment not found." });
    const validation = await validateAssignmentInput(req.body, {
      current,
      actorId: req.user.id,
    });
    if (validation.error) return res.status(400).json({ message: validation.error });
    const values = validation.values;
    const requestedStatus = String(req.body?.status || current.status).toUpperCase();
    if (!ASSIGNMENT_STATUSES.has(requestedStatus)) {
      return res.status(400).json({ message: "Invalid assignment status." });
    }
    if (requestedStatus !== current.status && requestedStatus !== "CANCELLED") {
      return res.status(400).json({ message: "Super Admin can only cancel an assignment from this form." });
    }
    if (current.status === "CANCELLED" && requestedStatus !== "CANCELLED") {
      return res.status(409).json({ message: "Cancelled assignments cannot be reopened." });
    }
    const oldSnapshot = eventDetails(current);
    const newSnapshot = {
      ...eventDetails({ ...values, status: requestedStatus }),
      status: requestedStatus,
    };
    const reassigned = current.assignedToId !== values.assignedToId;
    const statusChanged = current.status !== requestedStatus;
    await prisma.$transaction(async (tx) => {
      await tx.clientAssignment.update({
        where: { id },
        data: {
          clientId: values.clientId,
          assignedToId: values.assignedToId,
          reasonId: values.reasonId,
          reasonName: values.reasonName,
          instructions: values.instructions,
          assignedDate: values.assignedDate,
          dueDate: values.dueDate,
          status: requestedStatus,
        },
      });
      await tx.clientAssignmentMachine.deleteMany({ where: { assignmentId: id } });
      await tx.clientAssignmentTask.deleteMany({ where: { assignmentId: id } });
      await tx.clientAssignmentExternalEstimate.deleteMany({ where: { assignmentId: id } });
      await persistSelections(tx, id, values);
      if (reassigned) {
        await recordEvent(tx, id, req.user, "REASSIGNED", { before: oldSnapshot, after: newSnapshot });
      }
      if (statusChanged) {
        await recordEvent(tx, id, req.user, "CANCELLED", {
          beforeStatus: current.status,
          afterStatus: requestedStatus,
        });
      }
      if (!reassigned && !statusChanged) {
        await recordEvent(tx, id, req.user, "UPDATED", { before: oldSnapshot, after: newSnapshot });
      }
    });
    const assignment = await prisma.clientAssignment.findUnique({
      where: { id },
      include: assignmentInclude,
    });
    return res.json({ assignment: serializeAssignment(assignment, { detailed: true, admin: true }) });
  } catch (error) {
    console.error("Update assignment failed:", error);
    return res.status(500).json({ message: "Unable to update assignment." });
  }
};

export const updateAssignmentProgress = async (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || "").toUpperCase();
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: "Invalid assignment ID." });
  if (!["IN_PROGRESS", "COMPLETED", "UNABLE_TO_COMPLETE"].includes(status)) {
    return res.status(400).json({ message: "Choose In Progress, Completed, or Unable to Complete." });
  }
  const fields = {
    whatDone: optionalText(req.body?.whatDone),
    clientResponse: optionalText(req.body?.clientResponse),
    paymentUpdate: optionalText(req.body?.paymentUpdate),
    nextAction: optionalText(req.body?.nextAction),
  };
  for (const [field, value] of Object.entries(fields)) {
    const maximum = field === "whatDone" ? 3000 : 2000;
    if (value?.length > maximum) return res.status(400).json({ message: `${field} exceeds the maximum length.` });
  }
  if (status === "UNABLE_TO_COMPLETE" && !fields.whatDone && !fields.clientResponse) {
    return res.status(400).json({ message: "Explain why this assignment could not be completed." });
  }
  if (status === "COMPLETED" && !fields.whatDone) {
    return res.status(400).json({ message: "Describe what was done before completing the assignment." });
  }
  const nextFollowupInput = optionalText(req.body?.nextFollowupDate);
  const nextFollowupDate = nextFollowupInput ? validDate(nextFollowupInput) : null;
  if (nextFollowupInput && !nextFollowupDate) {
    return res.status(400).json({ message: "Next follow-up date must use YYYY-MM-DD." });
  }
  try {
    const current = await prisma.clientAssignment.findFirst({
      where: { id, assignedToId: req.user.id },
      select: { id: true, status: true },
    });
    if (!current) return res.status(404).json({ message: "Assignment not found." });
    if (["COMPLETED", "UNABLE_TO_COMPLETE", "CANCELLED"].includes(current.status)) {
      return res.status(409).json({ message: "This assignment is already closed." });
    }
    const update = await prisma.$transaction(async (tx) => {
      await tx.clientAssignment.update({ where: { id }, data: { status } });
      await tx.clientAssignmentUpdate.create({
        data: {
          assignmentId: id,
          employeeId: req.user.id,
          statusAfter: status,
          ...fields,
          nextFollowupDate,
        },
      });
      await recordEvent(tx, id, req.user, "PROGRESS_UPDATED", {
        statusAfter: status,
        ...fields,
        nextFollowupDate,
      });
      return tx.clientAssignment.findUnique({ where: { id }, include: assignmentInclude });
    });
    return res.json({
      assignment: serializeAssignment(update, { detailed: true, admin: false }),
    });
  } catch (error) {
    console.error("Update assignment progress failed:", error);
    return res.status(500).json({ message: "Unable to save assignment progress." });
  }
};

const findAccessibleAssignment = (id, user) =>
  prisma.clientAssignment.findFirst({
    where: { id, ...(isSuperAdmin(user) ? {} : { assignedToId: user.id }) },
    select: { id: true, assignedToId: true },
  });

export const viewAssignmentExternalEstimate = async (req, res) => {
  const assignmentId = Number(req.params.id);
  const estimateId = Number(req.params.estimateId);
  if (!Number.isInteger(assignmentId) || assignmentId <= 0 || !Number.isInteger(estimateId) || estimateId <= 0) {
    return res.status(400).json({ message: "Invalid assignment or estimate ID." });
  }
  try {
    const assignment = await findAccessibleAssignment(assignmentId, req.user);
    if (!assignment) return res.status(404).json({ message: "Assignment not found." });
    const selection = await prisma.clientAssignmentExternalEstimate.findFirst({
      where: { assignmentId, externalEstimateId: estimateId },
      include: { externalEstimate: true },
    });
    if (!selection?.externalEstimate) {
      return res.status(404).json({ message: "This estimate is not selected for the assignment." });
    }
    if (!fs.existsSync(selection.externalEstimate.filePath)) {
      return res.status(404).json({ message: "Estimate attachment is unavailable." });
    }
    res.setHeader("Content-Type", "application/pdf");
    const disposition = req.query.download === "1" ? "attachment" : "inline";
    res.setHeader(
      "Content-Disposition",
      `${disposition}; filename*=UTF-8''${encodeURIComponent(selection.originalName)}`
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    const file = fs.createReadStream(selection.externalEstimate.filePath);
    file.on("error", (error) => {
      console.error("Stream assignment estimate failed:", error);
      if (!res.headersSent) res.status(500).json({ message: "Unable to open the assignment estimate." });
      else res.destroy(error);
    });
    return file.pipe(res);
  } catch (error) {
    console.error("View assignment estimate failed:", error);
    return res.status(500).json({ message: "Unable to open the assignment estimate." });
  }
};

export const viewAssignmentQuotationPdf = async (req, res, next) => {
  const assignmentId = Number(req.params.id);
  const quotationId = Number(req.params.quotationId);
  if (!Number.isInteger(assignmentId) || assignmentId <= 0 || !Number.isInteger(quotationId) || quotationId <= 0) {
    return res.status(400).json({ message: "Invalid assignment or quotation ID." });
  }
  try {
    const assignment = await findAccessibleAssignment(assignmentId, req.user);
    if (!assignment) return res.status(404).json({ message: "Assignment not found." });
    const [quotation, itemCount, selectedItems] = await Promise.all([
      prisma.quotation.findFirst({
        where: { id: quotationId, assignmentMachineEntries: { some: { assignmentId } } },
        select: { id: true, customerId: true },
      }),
      prisma.quotationItem.count({ where: { quotationId } }),
      prisma.clientAssignmentMachine.count({ where: { assignmentId, quotationId } }),
    ]);
    if (!quotation || itemCount === 0 || itemCount !== selectedItems) {
      return res.status(404).json({ message: "This quotation is not fully selected for the assignment." });
    }
    req.assignmentQuotationId = quotationId;
    req.params.id = String(quotationId);
    return generateQuotationPdf(req, res, next);
  } catch (error) {
    console.error("View assignment quotation PDF failed:", error);
    return res.status(500).json({ message: "Unable to open the selected quotation PDF." });
  }
};

export const assignmentRoleGate = roleGate;
