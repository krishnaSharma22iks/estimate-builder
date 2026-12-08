import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import prisma from "../config/database.js";
import { UPLOAD_ATTACHMENTS_DIR } from "../middleware/upload.js";
import {
  calculateAttendanceDuration,
  AUTOMATIC_CLOCK_OUT_HOUR,
  OFFICE_END_HOUR,
  OFFICE_START_HOUR,
  OFFICE_TIME_ZONE,
  getOfficeDayBounds,
  getOfficeDateString,
  getOfficeCutoff,
  formatOfficeTime,
} from "../services/memberActivityTime.js";
import { closeDueAttendanceSessions } from "../services/autoClockOut.js";

const getTodayDateString = getOfficeDateString;

/**
 * Resolves physical file path from disk checking:
 * 1. Exact attachment.filePath
 * 2. UPLOAD_ATTACHMENTS_DIR + storedName
 * 3. UPLOAD_ATTACHMENTS_DIR + basename(filePath)
 */
const resolveExistingFilePath = (attachment) => {
  if (!attachment) return null;
  const candidates = [];
  if (attachment.filePath) {
    candidates.push(path.resolve(attachment.filePath));
    candidates.push(path.resolve(UPLOAD_ATTACHMENTS_DIR, path.basename(attachment.filePath)));
  }
  if (attachment.storedName) {
    candidates.push(path.resolve(UPLOAD_ATTACHMENTS_DIR, attachment.storedName));
  }

  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        return p;
      }
    } catch {
      // ignore
    }
  }
  return null;
};

/**
 * SVG fallback placeholder when an image attachment is missing from disk
 */
const MISSING_IMAGE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160" fill="none">
  <rect width="160" height="160" fill="#F8FAFC" rx="8" stroke="#E2E8F0" stroke-width="2"/>
  <rect x="30" y="30" width="100" height="80" rx="6" fill="#F1F5F9" stroke="#CBD5E1" stroke-width="2"/>
  <circle cx="56" cy="56" r="10" fill="#CBD5E1"/>
  <path d="M42 96L68 68L92 92L104 80L118 96" stroke="#94A3B8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="80" y="132" text-anchor="middle" fill="#64748B" font-family="system-ui, sans-serif" font-size="11" font-weight="600">Photo Unavailable</text>
</svg>`;

// =====================================================
// ATTENDANCE CONTROLLERS
// =====================================================

export const clockIn = async (req, res) => {
  try {
    const userId = req.user.id;
    const today = getTodayDateString();
    const {
      location,
      notes,
      latitude,
      longitude,
      accuracy,
    } = req.body || {};

    const coordinates = [latitude, longitude, accuracy].map(Number);
    if (
      [latitude, longitude, accuracy].some((value) => value === undefined || value === "") ||
      !coordinates.every(Number.isFinite) ||
      coordinates[0] < -90 ||
      coordinates[0] > 90 ||
      coordinates[1] < -180 ||
      coordinates[1] > 180 ||
      coordinates[2] < 0
    ) {
      return res.status(400).json({
        message: "Capture and confirm your device location before clocking in.",
      });
    }

    await closeDueAttendanceSessions();

    const activeRecord = await prisma.attendance.findFirst({
      where: {
        userId,
        status: "CLOCKED_IN",
      },
      orderBy: { id: "desc" },
    });

    if (activeRecord) {
      return res.status(400).json({
        message: "You are already clocked in for today.",
        attendance: activeRecord,
      });
    }

    const attendance = await prisma.attendance.create({
      data: {
        userId,
        date: today,
        clockIn: new Date(),
        clockInLocation: location ? String(location).trim() : null,
        clockInLatitude: coordinates[0],
        clockInLongitude: coordinates[1],
        clockInLocationAccuracy: coordinates[2],
        clockInNotes: notes ? String(notes).trim() : null,
        status: "CLOCKED_IN",
      },
    });

    // Handle optional photo attachment
    let photoAttachment = null;
    if (req.file) {
      photoAttachment = await prisma.activityAttachment.create({
        data: {
          originalName: req.file.originalname,
          storedName: req.file.filename,
          filePath: req.file.path,
          mimeType: req.file.mimetype,
          fileSize: req.file.size,
          uploadedById: userId,
          recordType: "ATTENDANCE_IN",
          recordId: attendance.id,
          attendanceId: attendance.id,
        },
      });
    }

    const fullAttendance = await prisma.attendance.findUnique({
      where: { id: attendance.id },
      include: { attachments: true },
    });

    return res.status(201).json({
      message: "Clocked in successfully.",
      attendance: fullAttendance,
    });
  } catch (error) {
    console.error("Clock-in failed:", error);
    return res.status(500).json({ message: "Failed to clock in.", error: error.message });
  }
};

export const clockOut = async (req, res) => {
  try {
    const userId = req.user.id;
    const { location, notes } = req.body || {};

    await closeDueAttendanceSessions();
    const activeRecord = await prisma.attendance.findFirst({
      where: {
        userId,
        status: "CLOCKED_IN",
        clockOut: null,
      },
      orderBy: { id: "desc" },
    });

    if (!activeRecord) {
      const autoClosedRecord = await prisma.attendance.findFirst({
        where: {
          userId,
          date: getTodayDateString(),
          status: "CLOCKED_OUT",
          clockOutSource: "AUTO",
        },
        orderBy: { id: "desc" },
        include: { attachments: true },
      });
      if (autoClosedRecord) {
        return res.status(200).json({
          message: "Your attendance was automatically closed at 7:00 PM.",
          attendance: autoClosedRecord,
        });
      }
      return res.status(400).json({
        message: "No active clock-in session found for today. Please clock in first.",
      });
    }

    const now = new Date();
    const automaticCutoff = getOfficeCutoff(activeRecord.date, AUTOMATIC_CLOCK_OUT_HOUR);
    const wasAutoClockedOut = now >= automaticCutoff;
    const clockOutTime = wasAutoClockedOut ? automaticCutoff : now;
    const { workingHours } = calculateAttendanceDuration(
      activeRecord.date,
      activeRecord.clockIn,
      clockOutTime
    );
    const updateResult = await prisma.attendance.updateMany({
      where: {
        id: activeRecord.id,
        status: "CLOCKED_IN",
        clockOut: null,
      },
      data: {
        clockOut: clockOutTime,
        clockOutSource: wasAutoClockedOut ? "AUTO" : "EMPLOYEE",
        clockOutLocation: wasAutoClockedOut || !location ? null : String(location).trim(),
        clockOutNotes: wasAutoClockedOut || !notes ? null : String(notes).trim(),
        workingHours,
        status: "CLOCKED_OUT",
      },
    });
    if (updateResult.count === 0) {
      return res.status(409).json({
        message: "This attendance session has already been closed.",
      });
    }

    // Handle optional photo attachment for clock out
    if (req.file && !wasAutoClockedOut) {
      await prisma.activityAttachment.create({
        data: {
          originalName: req.file.originalname,
          storedName: req.file.filename,
          filePath: req.file.path,
          mimeType: req.file.mimetype,
          fileSize: req.file.size,
          uploadedById: userId,
          recordType: "ATTENDANCE_OUT",
          recordId: activeRecord.id,
          attendanceId: activeRecord.id,
        },
      });
    }

    const fullAttendance = await prisma.attendance.findUnique({
      where: { id: activeRecord.id },
      include: { attachments: true },
    });

    return res.status(200).json({
      message: wasAutoClockedOut
        ? `Your attendance was automatically closed at 7:00 PM. Recorded working duration: ${workingHours} hrs.`
        : `Clocked out successfully. Total working hours: ${workingHours} hrs.`,
      attendance: fullAttendance,
    });
  } catch (error) {
    console.error("Clock-out failed:", error);
    return res.status(500).json({ message: "Failed to clock out.", error: error.message });
  }
};

export const getTodayAttendance = async (req, res) => {
  try {
    const userId = req.user.id;
    const today = getTodayDateString();
    await closeDueAttendanceSessions();

    const attendance = await prisma.attendance.findFirst({
      where: {
        userId,
        date: today,
      },
      orderBy: { id: "desc" },
      include: {
        attachments: true,
      },
    });

    return res.status(200).json({
      attendance: attendance ? addAttendanceCalculations(attendance) : null,
    });
  } catch (error) {
    console.error("Get today attendance failed:", error);
    return res.status(500).json({ message: "Failed to fetch attendance status." });
  }
};

export const getMyAttendanceHistory = async (req, res) => {
  try {
    const userId = req.user.id;
    const history = await prisma.attendance.findMany({
      where: { userId },
      orderBy: [{ date: "desc" }, { clockIn: "desc" }],
      include: {
        attachments: true,
      },
    });

    return res.status(200).json({
      history: history.map((attendance) => addAttendanceCalculations(attendance)),
    });
  } catch (error) {
    console.error("Get attendance history failed:", error);
    return res.status(500).json({ message: "Failed to fetch attendance history." });
  }
};

export const getAllAttendance = async (req, res) => {
  try {
    const { date, fromDate, toDate, userId, role } = req.query;
    const where = {};

    if (userId) {
      const parsedId = Number(userId);
      if (Number.isInteger(parsedId) && parsedId > 0) where.userId = parsedId;
    }

    if (date) {
      where.date = String(date);
    } else if (fromDate || toDate) {
      where.date = {};
      if (fromDate) where.date.gte = String(fromDate);
      if (toDate) where.date.lte = String(toDate);
    }

    if (role && role !== "ALL") {
      where.user = { role: String(role).toUpperCase() };
    }

    const attendances = await prisma.attendance.findMany({
      where,
      orderBy: [{ date: "desc" }, { clockIn: "desc" }],
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            designation: true,
            role: true,
          },
        },
        attachments: true,
      },
    });

    return res.status(200).json({ attendances });
  } catch (error) {
    console.error("Get all attendance failed:", error);
    return res.status(500).json({ message: "Failed to fetch attendance list." });
  }
};

// =====================================================
// DAILY WORK REPORT CONTROLLERS
// =====================================================

export const createDailyWorkReport = async (req, res) => {
  try {
    const userId = req.user.id;
    const { tasksCompleted, tasksPlanned, challenges, hoursWorked, date } = req.body || {};

    if (!tasksCompleted || !String(tasksCompleted).trim()) {
      return res.status(400).json({ message: "Completed tasks description is required." });
    }

    const reportDate = date ? String(date).trim() : getTodayDateString();

    const report = await prisma.dailyWorkReport.create({
      data: {
        userId,
        date: reportDate,
        tasksCompleted: String(tasksCompleted).trim(),
        tasksPlanned: tasksPlanned ? String(tasksPlanned).trim() : null,
        challenges: challenges ? String(challenges).trim() : null,
        hoursWorked: hoursWorked !== undefined && hoursWorked !== "" ? Number(hoursWorked) : null,
      },
    });

    // Handle multiple uploaded files
    if (req.files && Array.isArray(req.files) && req.files.length > 0) {
      for (const file of req.files) {
        await prisma.activityAttachment.create({
          data: {
            originalName: file.originalname,
            storedName: file.filename,
            filePath: file.path,
            mimeType: file.mimetype,
            fileSize: file.size,
            uploadedById: userId,
            recordType: "DAILY_REPORT",
            recordId: report.id,
            dailyReportId: report.id,
          },
        });
      }
    }

    const fullReport = await prisma.dailyWorkReport.findUnique({
      where: { id: report.id },
      include: { attachments: true },
    });

    return res.status(201).json({
      message: "Daily work report submitted successfully.",
      report: fullReport,
    });
  } catch (error) {
    console.error("Create daily report failed:", error);
    return res.status(500).json({ message: "Failed to submit daily work report." });
  }
};

export const updateDailyWorkReport = async (req, res) => {
  try {
    const reportId = Number(req.params.id);
    if (!Number.isInteger(reportId) || reportId <= 0) {
      return res.status(400).json({ message: "Invalid report ID." });
    }

    const existing = await prisma.dailyWorkReport.findUnique({
      where: { id: reportId },
    });

    if (!existing) {
      return res.status(404).json({ message: "Daily work report not found." });
    }

    if (req.user.role !== "SUPER_ADMIN") {
      if (existing.userId !== req.user.id) {
        return res.status(403).json({ message: "You are not authorized to edit this report." });
      }

      // 12-Hour Restriction: Reports can only be edited within 12 hours of original submission
      const createdAtTime = new Date(existing.createdAt).getTime();
      const hoursPassed = (Date.now() - createdAtTime) / (1000 * 60 * 60);
      if (hoursPassed > 12) {
        return res.status(403).json({
          message:
            "Editing time expired. Reports can only be edited within 12 hours of submission. Please contact Super Admin for corrections.",
        });
      }
    }

    const { tasksCompleted, tasksPlanned, challenges, hoursWorked, date } = req.body || {};

    const dataToUpdate = {};
    if (tasksCompleted !== undefined) dataToUpdate.tasksCompleted = String(tasksCompleted).trim();
    if (tasksPlanned !== undefined) dataToUpdate.tasksPlanned = tasksPlanned ? String(tasksPlanned).trim() : null;
    if (challenges !== undefined) dataToUpdate.challenges = challenges ? String(challenges).trim() : null;
    if (hoursWorked !== undefined && hoursWorked !== "") dataToUpdate.hoursWorked = Number(hoursWorked);
    if (date !== undefined) dataToUpdate.date = String(date).trim();

    await prisma.dailyWorkReport.update({
      where: { id: reportId },
      data: dataToUpdate,
    });

    // Handle newly uploaded files
    if (req.files && Array.isArray(req.files) && req.files.length > 0) {
      for (const file of req.files) {
        await prisma.activityAttachment.create({
          data: {
            originalName: file.originalname,
            storedName: file.filename,
            filePath: file.path,
            mimeType: file.mimetype,
            fileSize: file.size,
            uploadedById: existing.userId,
            recordType: "DAILY_REPORT",
            recordId: reportId,
            dailyReportId: reportId,
          },
        });
      }
    }

    const updated = await prisma.dailyWorkReport.findUnique({
      where: { id: reportId },
      include: { attachments: true },
    });

    return res.status(200).json({
      message: "Daily work report updated successfully.",
      report: updated,
    });
  } catch (error) {
    console.error("Update daily report failed:", error);
    return res.status(500).json({ message: "Failed to update daily work report." });
  }
};

export const getMyDailyWorkReports = async (req, res) => {
  try {
    const userId = req.user.id;
    const reports = await prisma.dailyWorkReport.findMany({
      where: { userId },
      orderBy: [{ date: "desc" }, { id: "desc" }],
      include: {
        attachments: true,
      },
    });

    return res.status(200).json({ reports });
  } catch (error) {
    console.error("Get daily reports failed:", error);
    return res.status(500).json({ message: "Failed to fetch daily work reports." });
  }
};

export const getAllDailyWorkReports = async (req, res) => {
  try {
    const { date, fromDate, toDate, userId, role } = req.query;
    const where = {};

    if (userId) {
      const parsedId = Number(userId);
      if (Number.isInteger(parsedId) && parsedId > 0) where.userId = parsedId;
    }

    if (date) {
      where.date = String(date);
    } else if (fromDate || toDate) {
      where.date = {};
      if (fromDate) where.date.gte = String(fromDate);
      if (toDate) where.date.lte = String(toDate);
    }

    if (role && role !== "ALL") {
      where.user = { role: String(role).toUpperCase() };
    }

    const reports = await prisma.dailyWorkReport.findMany({
      where,
      orderBy: [{ date: "desc" }, { id: "desc" }],
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            designation: true,
            role: true,
          },
        },
        attachments: true,
      },
    });

    return res.status(200).json({ reports });
  } catch (error) {
    console.error("Get all daily reports failed:", error);
    return res.status(500).json({ message: "Failed to fetch daily work reports." });
  }
};

// =====================================================
// CUSTOMER VISIT REPORT CONTROLLERS
// =====================================================

export const createCustomerVisitReport = async (req, res) => {
  try {
    const userId = req.user.id;
    const {
      customerName,
      companyName,
      contactPerson,
      contactDesignation,
      phone,
      email,
      visitDate,
      visitTime,
      location,
      purpose,
      productOfInterest,
      discussionSummary,
      outcome,
      nextFollowUpDate,
    } = req.body || {};

    if (!customerName || !String(customerName).trim()) {
      return res.status(400).json({ message: "Customer / Client name is required." });
    }
    if (!purpose || !String(purpose).trim()) {
      return res.status(400).json({ message: "Visit purpose / reason is required." });
    }
    if (!discussionSummary || !String(discussionSummary).trim()) {
      return res.status(400).json({ message: "Discussion summary is required." });
    }

    const report = await prisma.customerVisitReport.create({
      data: {
        userId,
        customerName: String(customerName).trim(),
        companyName: companyName ? String(companyName).trim() : null,
        contactPerson: contactPerson ? String(contactPerson).trim() : null,
        contactDesignation: contactDesignation ? String(contactDesignation).trim() : null,
        phone: phone ? String(phone).trim() : null,
        email: email ? String(email).trim() : null,
        visitDate: visitDate ? String(visitDate).trim() : getTodayDateString(),
        visitTime: visitTime ? String(visitTime).trim() : null,
        location: location ? String(location).trim() : null,
        purpose: String(purpose).trim(),
        productOfInterest: productOfInterest ? String(productOfInterest).trim() : null,
        discussionSummary: String(discussionSummary).trim(),
        outcome: outcome ? String(outcome).trim() : null,
        nextFollowUpDate: nextFollowUpDate ? String(nextFollowUpDate).trim() : null,
      },
    });

    // Handle multiple uploaded files
    if (req.files && Array.isArray(req.files) && req.files.length > 0) {
      for (const file of req.files) {
        await prisma.activityAttachment.create({
          data: {
            originalName: file.originalname,
            storedName: file.filename,
            filePath: file.path,
            mimeType: file.mimetype,
            fileSize: file.size,
            uploadedById: userId,
            recordType: "CUSTOMER_VISIT",
            recordId: report.id,
            visitReportId: report.id,
          },
        });
      }
    }

    const fullReport = await prisma.customerVisitReport.findUnique({
      where: { id: report.id },
      include: { attachments: true },
    });

    return res.status(201).json({
      message: "Customer visit report recorded successfully.",
      report: fullReport,
    });
  } catch (error) {
    console.error("Create visit report failed:", error);
    return res.status(500).json({ message: "Failed to record customer visit report." });
  }
};

export const updateCustomerVisitReport = async (req, res) => {
  try {
    const reportId = Number(req.params.id);
    if (!Number.isInteger(reportId) || reportId <= 0) {
      return res.status(400).json({ message: "Invalid visit report ID." });
    }

    const existing = await prisma.customerVisitReport.findUnique({
      where: { id: reportId },
    });

    if (!existing) {
      return res.status(404).json({ message: "Customer visit report not found." });
    }

    if (req.user.role !== "SUPER_ADMIN") {
      if (existing.userId !== req.user.id) {
        return res.status(403).json({ message: "You are not authorized to edit this visit report." });
      }

      // 12-Hour Restriction: Reports can only be edited within 12 hours of original submission
      const createdAtTime = new Date(existing.createdAt).getTime();
      const hoursPassed = (Date.now() - createdAtTime) / (1000 * 60 * 60);
      if (hoursPassed > 12) {
        return res.status(403).json({
          message:
            "Editing time expired. Reports can only be edited within 12 hours of submission. Please contact Super Admin for corrections.",
        });
      }
    }

    const {
      customerName,
      companyName,
      contactPerson,
      contactDesignation,
      phone,
      email,
      visitDate,
      visitTime,
      location,
      purpose,
      productOfInterest,
      discussionSummary,
      outcome,
      nextFollowUpDate,
    } = req.body || {};

    const dataToUpdate = {};
    if (customerName !== undefined) dataToUpdate.customerName = String(customerName).trim();
    if (companyName !== undefined) dataToUpdate.companyName = companyName ? String(companyName).trim() : null;
    if (contactPerson !== undefined) dataToUpdate.contactPerson = contactPerson ? String(contactPerson).trim() : null;
    if (contactDesignation !== undefined) dataToUpdate.contactDesignation = contactDesignation ? String(contactDesignation).trim() : null;
    if (phone !== undefined) dataToUpdate.phone = phone ? String(phone).trim() : null;
    if (email !== undefined) dataToUpdate.email = email ? String(email).trim() : null;
    if (visitDate !== undefined) dataToUpdate.visitDate = String(visitDate).trim();
    if (visitTime !== undefined) dataToUpdate.visitTime = visitTime ? String(visitTime).trim() : null;
    if (location !== undefined) dataToUpdate.location = location ? String(location).trim() : null;
    if (purpose !== undefined) dataToUpdate.purpose = String(purpose).trim();
    if (productOfInterest !== undefined) dataToUpdate.productOfInterest = productOfInterest ? String(productOfInterest).trim() : null;
    if (discussionSummary !== undefined) dataToUpdate.discussionSummary = String(discussionSummary).trim();
    if (outcome !== undefined) dataToUpdate.outcome = outcome ? String(outcome).trim() : null;
    if (nextFollowUpDate !== undefined) dataToUpdate.nextFollowUpDate = nextFollowUpDate ? String(nextFollowUpDate).trim() : null;

    await prisma.customerVisitReport.update({
      where: { id: reportId },
      data: dataToUpdate,
    });

    // Handle newly uploaded files
    if (req.files && Array.isArray(req.files) && req.files.length > 0) {
      for (const file of req.files) {
        await prisma.activityAttachment.create({
          data: {
            originalName: file.originalname,
            storedName: file.filename,
            filePath: file.path,
            mimeType: file.mimetype,
            fileSize: file.size,
            uploadedById: existing.userId,
            recordType: "CUSTOMER_VISIT",
            recordId: reportId,
            visitReportId: reportId,
          },
        });
      }
    }

    const updated = await prisma.customerVisitReport.findUnique({
      where: { id: reportId },
      include: { attachments: true },
    });

    return res.status(200).json({
      message: "Customer visit report updated successfully.",
      report: updated,
    });
  } catch (error) {
    console.error("Update visit report failed:", error);
    return res.status(500).json({ message: "Failed to update customer visit report." });
  }
};

export const getMyCustomerVisitReports = async (req, res) => {
  try {
    const userId = req.user.id;
    const reports = await prisma.customerVisitReport.findMany({
      where: { userId },
      orderBy: [{ visitDate: "desc" }, { id: "desc" }],
      include: {
        attachments: true,
      },
    });

    return res.status(200).json({ reports });
  } catch (error) {
    console.error("Get visit reports failed:", error);
    return res.status(500).json({ message: "Failed to fetch customer visit reports." });
  }
};

export const getAllCustomerVisitReports = async (req, res) => {
  try {
    const { date, fromDate, toDate, userId, role } = req.query;
    const where = {};

    if (userId) {
      const parsedId = Number(userId);
      if (Number.isInteger(parsedId) && parsedId > 0) where.userId = parsedId;
    }

    if (date) {
      where.visitDate = String(date);
    } else if (fromDate || toDate) {
      where.visitDate = {};
      if (fromDate) where.visitDate.gte = String(fromDate);
      if (toDate) where.visitDate.lte = String(toDate);
    }

    if (role && role !== "ALL") {
      where.user = { role: String(role).toUpperCase() };
    }

    const reports = await prisma.customerVisitReport.findMany({
      where,
      orderBy: [{ visitDate: "desc" }, { id: "desc" }],
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            designation: true,
            role: true,
          },
        },
        attachments: true,
      },
    });

    return res.status(200).json({ reports });
  } catch (error) {
    console.error("Get all visit reports failed:", error);
    return res.status(500).json({ message: "Failed to fetch customer visit reports." });
  }
};

const isValidActivityDate = (value) => {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(Date.parse(`${value}T00:00:00Z`))
  ) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10) === value;
};

const parseActivityFilters = (query) => {
  const filters = {};
  if (query.userId !== undefined && query.userId !== "") {
    const userId = Number(query.userId);
    if (!Number.isInteger(userId) || userId <= 0) {
      throw new Error("Employee filter must be a valid employee ID.");
    }
    filters.userId = userId;
  }
  if (query.role && query.role !== "ALL") {
    const role = String(query.role).toUpperCase();
    if (!["MEMBER", "ESTIMATOR"].includes(role)) {
      throw new Error("Role filter must be Member or Estimator.");
    }
    filters.role = role;
  }
  if (query.type && query.type !== "all") {
    const type = String(query.type).toUpperCase();
    if (!["ATTENDANCE", "DAILY", "VISIT"].includes(type)) {
      throw new Error("Activity type filter is not supported.");
    }
    filters.type = type;
  }
  if (query.fromDate && !isValidActivityDate(String(query.fromDate))) {
    throw new Error("Start date must be a valid date in YYYY-MM-DD format.");
  }
  if (query.toDate && !isValidActivityDate(String(query.toDate))) {
    throw new Error("End date must be a valid date in YYYY-MM-DD format.");
  }
  if (query.fromDate && query.toDate && query.fromDate > query.toDate) {
    throw new Error("Start date must be on or before end date.");
  }
  filters.fromDate = query.fromDate ? String(query.fromDate) : undefined;
  filters.toDate = query.toDate ? String(query.toDate) : undefined;
  return filters;
};

const makeActivityWhere = (filters, dateField) => {
  const where = {};
  if (filters.userId) where.userId = filters.userId;
  where.user = {
    is: {
      role: filters.role || { in: ["MEMBER", "ESTIMATOR"] },
    },
  };
  if (filters.fromDate || filters.toDate) {
    where[dateField] = {};
    if (filters.fromDate) where[dateField].gte = filters.fromDate;
    if (filters.toDate) where[dateField].lte = filters.toDate;
  }
  return where;
};

const userActivityFields = {
  id: true,
  name: true,
  email: true,
  designation: true,
  role: true,
};

const addAttendanceCalculations = (attendance, now = new Date()) => {
  const end = attendance.clockOut || now;
  const calculations = calculateAttendanceDuration(
    attendance.date,
    attendance.clockIn,
    end
  );
  return { ...attendance, ...calculations };
};

export const getTodayEmployeeActivity = async (req, res) => {
  try {
    const today = getTodayDateString();
    await closeDueAttendanceSessions();
    const { start: startOfDay, end: startOfNextDay } = getOfficeDayBounds(today);
    const [employees, attendances, dailyReports, visitReports] = await Promise.all([
      prisma.user.findMany({
        where: { role: { in: ["MEMBER", "ESTIMATOR"] }, status: "ACTIVE" },
        select: userActivityFields,
        orderBy: { name: "asc" },
      }),
      prisma.attendance.findMany({
        where: { date: today },
        include: { user: { select: userActivityFields }, attachments: true },
        orderBy: [{ clockIn: "desc" }, { id: "desc" }],
      }),
      prisma.dailyWorkReport.findMany({
        where: { createdAt: { gte: startOfDay, lt: startOfNextDay } },
        include: { user: { select: userActivityFields }, attachments: true },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
      prisma.customerVisitReport.findMany({
        where: { createdAt: { gte: startOfDay, lt: startOfNextDay } },
        include: { user: { select: userActivityFields }, attachments: true },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
    ]);

    const currentAttendanceByUser = new Map();
    for (const attendance of attendances) {
      const current = currentAttendanceByUser.get(attendance.userId);
      const attendanceIsActive =
        attendance.status === "CLOCKED_IN" && attendance.clockOut === null;
      const currentIsActive =
        current?.status === "CLOCKED_IN" && current.clockOut === null;
      if (
        !current ||
        (attendanceIsActive && !currentIsActive)
      ) {
        currentAttendanceByUser.set(attendance.userId, attendance);
      }
    }

    const employeeRows = employees.map((employee) => {
      const attendance = currentAttendanceByUser.get(employee.id) || null;
      const isClockedIn =
        attendance?.status === "CLOCKED_IN" && attendance.clockOut === null;
      return {
        ...employee,
        attendance: attendance ? addAttendanceCalculations(attendance) : null,
        currentStatus: isClockedIn
          ? "CLOCKED_IN"
          : attendance
            ? "CLOCKED_OUT"
            : "NOT_CLOCKED_IN",
      };
    });

    const clockedIn = employeeRows.filter((employee) => employee.currentStatus === "CLOCKED_IN").length;
    const clockedOut = employeeRows.filter((employee) => employee.currentStatus === "CLOCKED_OUT").length;
    return res.status(200).json({
      date: today,
      officeHours: {
        startHour: OFFICE_START_HOUR,
        endHour: OFFICE_END_HOUR,
        timeZone: OFFICE_TIME_ZONE,
      },
      summary: {
        clockedIn,
        notClockedIn: employeeRows.length - clockedIn - clockedOut,
        clockedOut,
        customerVisits: visitReports.length,
        dailyReports: dailyReports.length,
      },
      employees: employeeRows,
      attendances: attendances.map((attendance) => addAttendanceCalculations(attendance)),
      dailyReports,
      visitReports,
    });
  } catch (error) {
    console.error("Get today's employee activity failed:", error);
    return res.status(500).json({ message: "Failed to fetch today's employee activity." });
  }
};

export const getEmployeeActivityHistory = async (req, res) => {
  let filters;
  try {
    filters = parseActivityFilters(req.query);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }

  try {
    const [attendances, dailyReports, visitReports] = await Promise.all([
      filters.type && filters.type !== "ATTENDANCE"
        ? []
        : prisma.attendance.findMany({
            where: makeActivityWhere(filters, "date"),
            include: { user: { select: userActivityFields }, attachments: true },
            orderBy: [{ date: "desc" }, { clockIn: "desc" }],
          }),
      filters.type && filters.type !== "DAILY"
        ? []
        : prisma.dailyWorkReport.findMany({
            where: makeActivityWhere(filters, "date"),
            include: { user: { select: userActivityFields }, attachments: true },
            orderBy: [{ date: "desc" }, { createdAt: "desc" }],
          }),
      filters.type && filters.type !== "VISIT"
        ? []
        : prisma.customerVisitReport.findMany({
            where: makeActivityWhere(filters, "visitDate"),
            include: { user: { select: userActivityFields }, attachments: true },
            orderBy: [{ visitDate: "desc" }, { createdAt: "desc" }],
          }),
    ]);
    const records = [
      ...attendances.map((record) => ({
        activityType: "ATTENDANCE",
        activityDate: record.date,
        submittedAt: record.createdAt,
        record: addAttendanceCalculations(record),
        user: record.user,
      })),
      ...dailyReports.map((record) => ({
        activityType: "DAILY",
        activityDate: record.date,
        submittedAt: record.createdAt,
        record,
        user: record.user,
      })),
      ...visitReports.map((record) => ({
        activityType: "VISIT",
        activityDate: record.visitDate,
        submittedAt: record.createdAt,
        record,
        user: record.user,
      })),
    ].sort((a, b) => {
      const dateOrder = b.activityDate.localeCompare(a.activityDate);
      return dateOrder || new Date(b.submittedAt) - new Date(a.submittedAt);
    });

    return res.status(200).json({ records });
  } catch (error) {
    console.error("Get employee activity history failed:", error);
    return res.status(500).json({ message: "Failed to fetch employee activity history." });
  }
};

export const getEmployeeActivityDetails = async (req, res) => {
  const employeeId = Number(req.params.userId);
  if (!Number.isInteger(employeeId) || employeeId <= 0) {
    return res.status(400).json({ message: "Invalid employee ID." });
  }
  let filters;
  try {
    filters = parseActivityFilters(req.query);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }

  try {
    const employee = await prisma.user.findFirst({
      where: {
        id: employeeId,
        role: { in: ["MEMBER", "ESTIMATOR"] },
      },
      select: userActivityFields,
    });
    if (!employee) {
      return res.status(404).json({ message: "Employee not found." });
    }

    const detailFilters = { ...filters, userId: employeeId };
    const [attendances, dailyReports, visitReports] = await Promise.all([
      prisma.attendance.findMany({
        where: makeActivityWhere(detailFilters, "date"),
        include: { attachments: true },
        orderBy: [{ date: "desc" }, { clockIn: "desc" }],
      }),
      prisma.dailyWorkReport.findMany({
        where: makeActivityWhere(detailFilters, "date"),
        include: { attachments: true },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      }),
      prisma.customerVisitReport.findMany({
        where: makeActivityWhere(detailFilters, "visitDate"),
        include: { attachments: true },
        orderBy: [{ visitDate: "desc" }, { createdAt: "desc" }],
      }),
    ]);

    return res.status(200).json({
      employee,
      attendances: attendances.map((attendance) => addAttendanceCalculations(attendance)),
      dailyReports,
      visitReports,
    });
  } catch (error) {
    console.error("Get employee activity details failed:", error);
    return res.status(500).json({ message: "Failed to fetch employee activity details." });
  }
};

// =====================================================
// ATTACHMENT VIEW, DOWNLOAD & DELETE CONTROLLERS
// =====================================================

export const viewAttachment = async (req, res) => {
  try {
    const attachmentId = Number(req.params.id);
    if (!Number.isInteger(attachmentId) || attachmentId <= 0) {
      return res.status(400).json({ message: "Invalid attachment ID." });
    }

    const attachment = await prisma.activityAttachment.findUnique({
      where: { id: attachmentId },
    });

    if (!attachment) {
      return res.status(404).json({ message: "Attachment not found." });
    }

    // Role Permission Check: Must be Super Admin OR the owner who uploaded the attachment
    if (req.user.role !== "SUPER_ADMIN" && attachment.uploadedById !== req.user.id) {
      return res.status(403).json({ message: "Access forbidden: you do not have permission to view this attachment." });
    }

    const resolvedPath = resolveExistingFilePath(attachment);
    if (!resolvedPath) {
      // If it's an image, send SVG fallback placeholder so img tags render gracefully instead of broken icons
      if (attachment.mimeType?.startsWith("image/")) {
        res.setHeader("Content-Type", "image/svg+xml");
        return res.send(MISSING_IMAGE_SVG);
      }
      return res.status(404).json({ message: "Physical file not found on server." });
    }

    res.setHeader("Content-Type", attachment.mimeType);
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(attachment.originalName)}"`);
    return res.sendFile(resolvedPath);
  } catch (error) {
    console.error("View attachment error:", error);
    return res.status(500).json({ message: "Failed to view attachment." });
  }
};

export const downloadAttachment = async (req, res) => {
  try {
    const attachmentId = Number(req.params.id);
    if (!Number.isInteger(attachmentId) || attachmentId <= 0) {
      return res.status(400).json({ message: "Invalid attachment ID." });
    }

    const attachment = await prisma.activityAttachment.findUnique({
      where: { id: attachmentId },
    });

    if (!attachment) {
      return res.status(404).json({ message: "Attachment not found." });
    }

    // Role Permission Check: Must be Super Admin OR the owner who uploaded the attachment
    if (req.user.role !== "SUPER_ADMIN" && attachment.uploadedById !== req.user.id) {
      return res.status(403).json({ message: "Access forbidden: you do not have permission to download this attachment." });
    }

    const resolvedPath = resolveExistingFilePath(attachment);
    if (!resolvedPath) {
      return res.status(404).json({ message: "Physical file not found on server." });
    }

    return res.download(resolvedPath, attachment.originalName);
  } catch (error) {
    console.error("Download attachment error:", error);
    return res.status(500).json({ message: "Failed to download attachment." });
  }
};

export const deleteAttachment = async (req, res) => {
  try {
    const attachmentId = Number(req.params.id);
    if (!Number.isInteger(attachmentId) || attachmentId <= 0) {
      return res.status(400).json({ message: "Invalid attachment ID." });
    }

    const attachment = await prisma.activityAttachment.findUnique({
      where: { id: attachmentId },
    });

    if (!attachment) {
      return res.status(404).json({ message: "Attachment not found." });
    }

    // Role Permission Check: Must be Super Admin OR the owner who uploaded the attachment
    if (req.user.role !== "SUPER_ADMIN" && attachment.uploadedById !== req.user.id) {
      return res.status(403).json({ message: "Access forbidden: you do not have permission to delete this attachment." });
    }

    // 12-Hour Restriction on deleting attachments for employees
    if (req.user.role !== "SUPER_ADMIN") {
      let parentCreatedAt = null;
      if (attachment.dailyReportId) {
        const parent = await prisma.dailyWorkReport.findUnique({ where: { id: attachment.dailyReportId } });
        if (parent) parentCreatedAt = parent.createdAt;
      } else if (attachment.visitReportId) {
        const parent = await prisma.customerVisitReport.findUnique({ where: { id: attachment.visitReportId } });
        if (parent) parentCreatedAt = parent.createdAt;
      }

      if (parentCreatedAt) {
        const hoursPassed = (Date.now() - new Date(parentCreatedAt).getTime()) / (1000 * 60 * 60);
        if (hoursPassed > 12) {
          return res.status(403).json({
            message:
              "Editing time expired. Reports can only be edited within 12 hours of submission. Please contact Super Admin for corrections.",
          });
        }
      }
    }

    // Safely remove physical file from server storage
    const resolvedPath = resolveExistingFilePath(attachment);
    if (resolvedPath) {
      try {
        fs.unlinkSync(resolvedPath);
      } catch (err) {
        console.warn("Could not delete physical file:", err.message);
      }
    }

    // Delete record from database
    await prisma.activityAttachment.delete({
      where: { id: attachmentId },
    });

    return res.status(200).json({
      success: true,
      message: "Attachment removed successfully.",
    });
  } catch (error) {
    console.error("Delete attachment error:", error);
    return res.status(500).json({ message: "Failed to delete attachment." });
  }
};

// =====================================================
// EXCEL EXPORT CONTROLLER (FOR SUPER ADMIN)
// =====================================================

export const exportActivitiesExcel = async (req, res) => {
  try {
    const { type = "all", role = "ALL", userId, fromDate, toDate, date } = req.query;

    const userFilter = {};
    if (userId) {
      const parsedId = Number(userId);
      if (Number.isInteger(parsedId) && parsedId > 0) userFilter.userId = parsedId;
    }
    if (role && role !== "ALL") {
      userFilter.user = { role: String(role).toUpperCase() };
    }

    // Build workbook
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Nijiko Estimate Builder SaaS";
    workbook.created = new Date();

    const headerStyle = {
      font: { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } },
      fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF8B1E1E" } }, // Nijiko Deep Red
      alignment: { vertical: "middle", horizontal: "center", wrapText: true },
      border: {
        top: { style: "thin", color: { argb: "FFB91C1C" } },
        left: { style: "thin", color: { argb: "FFB91C1C" } },
        bottom: { style: "thin", color: { argb: "FFB91C1C" } },
        right: { style: "thin", color: { argb: "FFB91C1C" } },
      },
    };

    const regularBorder = {
      top: { style: "thin", color: { argb: "FFE2E8F0" } },
      left: { style: "thin", color: { argb: "FFE2E8F0" } },
      bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
      right: { style: "thin", color: { argb: "FFE2E8F0" } },
    };

    // 1. ATTENDANCE SHEET
    if (type === "all" || type === "attendance") {
      const attWhere = { ...userFilter };
      if (date) {
        attWhere.date = String(date);
      } else if (fromDate || toDate) {
        attWhere.date = {};
        if (fromDate) attWhere.date.gte = String(fromDate);
        if (toDate) attWhere.date.lte = String(toDate);
      }

      const attendances = await prisma.attendance.findMany({
        where: attWhere,
        orderBy: [{ date: "desc" }, { clockIn: "desc" }],
        include: {
          user: {
            select: { id: true, name: true, email: true, phone: true, designation: true, role: true },
          },
          attachments: true,
        },
      });

      const sheet = workbook.addWorksheet("Attendance Records");
      sheet.views = [{ showGridLines: true }];

      sheet.columns = [
        { header: "ID", key: "id", width: 8 },
        { header: "Employee Name", key: "name", width: 22 },
        { header: "Email Address", key: "email", width: 26 },
        { header: "Role", key: "role", width: 14 },
        { header: "Designation", key: "designation", width: 20 },
        { header: "Date", key: "date", width: 14 },
        { header: "Clock In Time", key: "clockIn", width: 20 },
        { header: "Clock Out Time", key: "clockOut", width: 20 },
        { header: "Working Hours", key: "workingHours", width: 15 },
        { header: "Overtime Hours", key: "overtimeHours", width: 15 },
        { header: "Status", key: "status", width: 14 },
        { header: "Clock Out Source", key: "clockOutSource", width: 18 },
        { header: "Clock In Location", key: "clockInLocation", width: 24 },
        { header: "Clock In Latitude", key: "clockInLatitude", width: 18 },
        { header: "Clock In Longitude", key: "clockInLongitude", width: 18 },
        { header: "Location Accuracy (m)", key: "clockInLocationAccuracy", width: 20 },
        { header: "Clock Out Location", key: "clockOutLocation", width: 24 },
        { header: "Photos Attached", key: "photos", width: 18 },
        { header: "Notes", key: "notes", width: 30 },
      ];

      const headerRow = sheet.getRow(1);
      headerRow.height = 26;
      headerRow.eachCell((cell) => {
        cell.style = headerStyle;
      });

      attendances.forEach((att, idx) => {
        const photoCount = att.attachments?.length || 0;
        const row = sheet.addRow({
          id: att.id,
          name: att.user?.name || "-",
          email: att.user?.email || "-",
          role: att.user?.role || "-",
          designation: att.user?.designation || "-",
          date: att.date,
          clockIn: formatOfficeTime(att.clockIn),
          clockOut: formatOfficeTime(att.clockOut),
          workingHours: att.clockOut
            ? `${calculateAttendanceDuration(att.date, att.clockIn, att.clockOut).workingHours} hrs`
            : "-",
          overtimeHours: att.clockOut
            ? `${calculateAttendanceDuration(att.date, att.clockIn, att.clockOut).overtimeHours} hrs`
            : "-",
          status: att.status,
          clockOutSource: att.clockOutSource || "-",
          clockInLocation: att.clockInLocation || "-",
          clockInLatitude: att.clockInLatitude ?? "-",
          clockInLongitude: att.clockInLongitude ?? "-",
          clockInLocationAccuracy: att.clockInLocationAccuracy ?? "-",
          clockOutLocation: att.clockOutLocation || "-",
          photos: photoCount > 0 ? `${photoCount} Photo${photoCount > 1 ? "s" : ""}` : "None",
          notes: [att.clockInNotes, att.clockOutNotes].filter(Boolean).join(" | ") || "-",
        });
        row.height = 20;
        const isEven = idx % 2 === 0;
        row.eachCell((cell) => {
          cell.border = regularBorder;
          if (isEven) {
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
          }
        });
      });
    }

    // 2. DAILY WORK REPORTS SHEET
    if (type === "all" || type === "daily") {
      const dailyWhere = { ...userFilter };
      if (date) {
        dailyWhere.date = String(date);
      } else if (fromDate || toDate) {
        dailyWhere.date = {};
        if (fromDate) dailyWhere.date.gte = String(fromDate);
        if (toDate) dailyWhere.date.lte = String(toDate);
      }

      const dailyReports = await prisma.dailyWorkReport.findMany({
        where: dailyWhere,
        orderBy: [{ date: "desc" }, { id: "desc" }],
        include: {
          user: {
            select: { id: true, name: true, email: true, phone: true, designation: true, role: true },
          },
          attachments: true,
        },
      });

      const sheet = workbook.addWorksheet("Daily Work Reports");
      sheet.views = [{ showGridLines: true }];

      sheet.columns = [
        { header: "ID", key: "id", width: 8 },
        { header: "Employee Name", key: "name", width: 22 },
        { header: "Email Address", key: "email", width: 26 },
        { header: "Role", key: "role", width: 14 },
        { header: "Designation", key: "designation", width: 20 },
        { header: "Report Date", key: "date", width: 14 },
        { header: "Tasks Completed", key: "tasksCompleted", width: 36 },
        { header: "Tasks Planned", key: "tasksPlanned", width: 32 },
        { header: "Challenges", key: "challenges", width: 28 },
        { header: "Hours Worked", key: "hoursWorked", width: 15 },
        { header: "Attachments", key: "attachmentsCount", width: 16 },
        { header: "Submitted At", key: "createdAt", width: 20 },
      ];

      const headerRow = sheet.getRow(1);
      headerRow.height = 26;
      headerRow.eachCell((cell) => {
        cell.style = headerStyle;
      });

      dailyReports.forEach((rep, idx) => {
        const attCount = rep.attachments?.length || 0;
        const row = sheet.addRow({
          id: rep.id,
          name: rep.user?.name || "-",
          email: rep.user?.email || "-",
          role: rep.user?.role || "-",
          designation: rep.user?.designation || "-",
          date: rep.date,
          tasksCompleted: rep.tasksCompleted || "-",
          tasksPlanned: rep.tasksPlanned || "-",
          challenges: rep.challenges || "-",
          hoursWorked: rep.hoursWorked !== null ? `${rep.hoursWorked} hrs` : "-",
          attachmentsCount: attCount > 0 ? `${attCount} File${attCount > 1 ? "s" : ""}` : "None",
          createdAt: rep.createdAt ? new Date(rep.createdAt).toLocaleString() : "-",
        });
        row.height = 24;
        const isEven = idx % 2 === 0;
        row.eachCell((cell) => {
          cell.border = regularBorder;
          if (isEven) {
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
          }
        });
      });
    }

    // 3. CUSTOMER VISIT REPORTS SHEET
    if (type === "all" || type === "visit") {
      const visitWhere = { ...userFilter };
      if (date) {
        visitWhere.visitDate = String(date);
      } else if (fromDate || toDate) {
        visitWhere.visitDate = {};
        if (fromDate) visitWhere.visitDate.gte = String(fromDate);
        if (toDate) visitWhere.visitDate.lte = String(toDate);
      }

      const visits = await prisma.customerVisitReport.findMany({
        where: visitWhere,
        orderBy: [{ visitDate: "desc" }, { id: "desc" }],
        include: {
          user: {
            select: { id: true, name: true, email: true, phone: true, designation: true, role: true },
          },
          attachments: true,
        },
      });

      const sheet = workbook.addWorksheet("Customer Visit Reports");
      sheet.views = [{ showGridLines: true }];

      sheet.columns = [
        { header: "ID", key: "id", width: 8 },
        { header: "Employee Name", key: "name", width: 22 },
        { header: "Role", key: "role", width: 14 },
        { header: "Visit Date", key: "visitDate", width: 14 },
        { header: "Visit Time", key: "visitTime", width: 14 },
        { header: "Customer Name", key: "customerName", width: 22 },
        { header: "Company Name", key: "companyName", width: 26 },
        { header: "Contact Person", key: "contactPerson", width: 20 },
        { header: "Designation", key: "contactDesignation", width: 18 },
        { header: "Phone", key: "phone", width: 16 },
        { header: "Location", key: "location", width: 22 },
        { header: "Reason for Visit", key: "purpose", width: 26 },
        { header: "Product / Machine Interest", key: "productOfInterest", width: 26 },
        { header: "Discussion Summary", key: "discussionSummary", width: 34 },
        { header: "Outcome", key: "outcome", width: 22 },
        { header: "Next Follow-Up", key: "nextFollowUpDate", width: 18 },
        { header: "Attachments", key: "attachmentsCount", width: 16 },
      ];

      const headerRow = sheet.getRow(1);
      headerRow.height = 26;
      headerRow.eachCell((cell) => {
        cell.style = headerStyle;
      });

      visits.forEach((v, idx) => {
        const attCount = v.attachments?.length || 0;
        const row = sheet.addRow({
          id: v.id,
          name: v.user?.name || "-",
          role: v.user?.role || "-",
          visitDate: v.visitDate || "-",
          visitTime: v.visitTime || "-",
          customerName: v.customerName || "-",
          companyName: v.companyName || "-",
          contactPerson: v.contactPerson || "-",
          contactDesignation: v.contactDesignation || "-",
          phone: v.phone || "-",
          location: v.location || "-",
          purpose: v.purpose || "-",
          productOfInterest: v.productOfInterest || "-",
          discussionSummary: v.discussionSummary || "-",
          outcome: v.outcome || "-",
          nextFollowUpDate: v.nextFollowUpDate || "-",
          attachmentsCount: attCount > 0 ? `${attCount} File${attCount > 1 ? "s" : ""}` : "None",
        });
        row.height = 24;
        const isEven = idx % 2 === 0;
        row.eachCell((cell) => {
          cell.border = regularBorder;
          if (isEven) {
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
          }
        });
      });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = `Employee_Reports_${type}_${timestamp}.xlsx`;

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

    await workbook.xlsx.write(res);
    return res.end();
  } catch (error) {
    console.error("Export activities excel failed:", error);
    return res.status(500).json({ message: "Failed to export report to Excel." });
  }
};

// =====================================================
// SUPER ADMIN REPORT MANAGEMENT (EDIT & DELETE)
// =====================================================

/**
 * Super Admin updates attendance record (dates, times, working hours, notes, locations)
 */
export const updateAttendance = async (req, res) => {
  try {
    const attendanceId = Number(req.params.id);
    if (!Number.isInteger(attendanceId) || attendanceId <= 0) {
      return res.status(400).json({ message: "Invalid attendance ID." });
    }

    const existing = await prisma.attendance.findUnique({
      where: { id: attendanceId },
      include: { attachments: true },
    });

    if (!existing) {
      return res.status(404).json({ message: "Attendance record not found." });
    }

    const {
      date,
      clockIn,
      clockOut,
      status,
      clockInLocation,
      clockOutLocation,
      clockInNotes,
      clockOutNotes,
    } = req.body || {};

    const dataToUpdate = {};
    if (date !== undefined) {
      const attendanceDate = String(date).trim();
      if (!isValidActivityDate(attendanceDate)) {
        return res.status(400).json({ message: "Attendance date must use YYYY-MM-DD format." });
      }
      dataToUpdate.date = attendanceDate;
    }
    if (clockIn !== undefined) {
      dataToUpdate.clockIn = clockIn ? new Date(clockIn) : existing.clockIn;
    }
    if (clockOut !== undefined) {
      dataToUpdate.clockOut = clockOut ? new Date(clockOut) : null;
    }
    if (status !== undefined) {
      dataToUpdate.status = String(status).trim();
    }
    if (clockInLocation !== undefined) {
      dataToUpdate.clockInLocation = clockInLocation ? String(clockInLocation).trim() : null;
    }
    if (clockOutLocation !== undefined) {
      dataToUpdate.clockOutLocation = clockOutLocation ? String(clockOutLocation).trim() : null;
    }
    if (clockInNotes !== undefined) {
      dataToUpdate.clockInNotes = clockInNotes ? String(clockInNotes).trim() : null;
    }
    if (clockOutNotes !== undefined) {
      dataToUpdate.clockOutNotes = clockOutNotes ? String(clockOutNotes).trim() : null;
    }

    // Determine working hours
    const finalClockIn = dataToUpdate.clockIn || existing.clockIn;
    const finalClockOut = dataToUpdate.clockOut !== undefined ? dataToUpdate.clockOut : existing.clockOut;

    dataToUpdate.workingHours = finalClockIn && finalClockOut
      ? calculateAttendanceDuration(
          dataToUpdate.date || existing.date,
          finalClockIn,
          finalClockOut
        ).workingHours
      : null;
    if (dataToUpdate.clockOut === null) dataToUpdate.clockOutSource = null;

    const updated = await prisma.attendance.update({
      where: { id: attendanceId },
      data: dataToUpdate,
      include: {
        user: {
          select: { id: true, name: true, email: true, phone: true, designation: true, role: true },
        },
        attachments: true,
      },
    });

    return res.status(200).json({
      message: "Attendance record updated successfully.",
      attendance: updated,
    });
  } catch (error) {
    console.error("Update attendance failed:", error);
    return res.status(500).json({ message: "Failed to update attendance record.", error: error.message });
  }
};

/**
 * Super Admin deletes attendance record and associated physical attachments
 */
export const deleteAttendance = async (req, res) => {
  try {
    const attendanceId = Number(req.params.id);
    if (!Number.isInteger(attendanceId) || attendanceId <= 0) {
      return res.status(400).json({ message: "Invalid attendance ID." });
    }

    const existing = await prisma.attendance.findUnique({
      where: { id: attendanceId },
      include: { attachments: true },
    });

    if (!existing) {
      return res.status(404).json({ message: "Attendance record not found." });
    }

    // Delete associated physical attachments from disk
    if (existing.attachments && existing.attachments.length > 0) {
      for (const att of existing.attachments) {
        const resolvedPath = resolveExistingFilePath(att);
        if (resolvedPath) {
          try {
            fs.unlinkSync(resolvedPath);
          } catch (e) {
            console.warn("Could not remove attachment file:", e.message);
          }
        }
      }
      await prisma.activityAttachment.deleteMany({
        where: { attendanceId },
      });
    }

    await prisma.attendance.delete({
      where: { id: attendanceId },
    });

    return res.status(200).json({
      success: true,
      message: "Attendance record and associated proofs deleted successfully.",
    });
  } catch (error) {
    console.error("Delete attendance failed:", error);
    return res.status(500).json({ message: "Failed to delete attendance record.", error: error.message });
  }
};

/**
 * Super Admin deletes daily work report and associated physical attachments
 */
export const deleteDailyWorkReport = async (req, res) => {
  try {
    const reportId = Number(req.params.id);
    if (!Number.isInteger(reportId) || reportId <= 0) {
      return res.status(400).json({ message: "Invalid report ID." });
    }

    const existing = await prisma.dailyWorkReport.findUnique({
      where: { id: reportId },
      include: { attachments: true },
    });

    if (!existing) {
      return res.status(404).json({ message: "Daily work report not found." });
    }

    // Delete associated physical files
    if (existing.attachments && existing.attachments.length > 0) {
      for (const att of existing.attachments) {
        const resolvedPath = resolveExistingFilePath(att);
        if (resolvedPath) {
          try {
            fs.unlinkSync(resolvedPath);
          } catch (e) {
            console.warn("Could not remove attachment file:", e.message);
          }
        }
      }
      await prisma.activityAttachment.deleteMany({
        where: { dailyReportId: reportId },
      });
    }

    await prisma.dailyWorkReport.delete({
      where: { id: reportId },
    });

    return res.status(200).json({
      success: true,
      message: "Daily work report and attachments deleted successfully.",
    });
  } catch (error) {
    console.error("Delete daily report failed:", error);
    return res.status(500).json({ message: "Failed to delete daily work report.", error: error.message });
  }
};

/**
 * Super Admin deletes customer visit report and associated physical attachments
 */
export const deleteCustomerVisitReport = async (req, res) => {
  try {
    const reportId = Number(req.params.id);
    if (!Number.isInteger(reportId) || reportId <= 0) {
      return res.status(400).json({ message: "Invalid visit report ID." });
    }

    const existing = await prisma.customerVisitReport.findUnique({
      where: { id: reportId },
      include: { attachments: true },
    });

    if (!existing) {
      return res.status(404).json({ message: "Customer visit report not found." });
    }

    // Delete associated physical files
    if (existing.attachments && existing.attachments.length > 0) {
      for (const att of existing.attachments) {
        const resolvedPath = resolveExistingFilePath(att);
        if (resolvedPath) {
          try {
            fs.unlinkSync(resolvedPath);
          } catch (e) {
            console.warn("Could not remove attachment file:", e.message);
          }
        }
      }
      await prisma.activityAttachment.deleteMany({
        where: { visitReportId: reportId },
      });
    }

    await prisma.customerVisitReport.delete({
      where: { id: reportId },
    });

    return res.status(200).json({
      success: true,
      message: "Customer visit report and attachments deleted successfully.",
    });
  } catch (error) {
    console.error("Delete visit report failed:", error);
    return res.status(500).json({ message: "Failed to delete customer visit report.", error: error.message });
  }
};
