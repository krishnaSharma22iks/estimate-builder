import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import nodemailer from "nodemailer";
import prisma from "../config/database.js";

const scrypt = promisify(scryptCallback);
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const OTP_DURATION_MS = 10 * 60 * 1000;
const RESET_TOKEN_DURATION_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const genericResetMessage =
  "If an account exists for that email, a password reset code will be sent.";

const publicUser = ({ id, name, email, role, phone, designation, status }) => ({
  id,
  name,
  email,
  role,
  phone: phone || null,
  designation: designation || null,
  status: status || "ACTIVE",
});

const normalizeEmail = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";
const hashToken = (token) => createHash("sha256").update(token).digest("hex");
const otpDigest = (otp) =>
  createHmac("sha256", process.env.OTP_SECRET).update(otp).digest("hex");

const isPasswordValid = (password) =>
  typeof password === "string" && password.length >= 12 && password.length <= 128;

const hashPassword = async (password) => {
  const salt = randomBytes(16).toString("hex");
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt}$${key.toString("hex")}`;
};

const verifyPassword = async (password, storedHash) => {
  const [algorithm, salt, expectedHex] = String(storedHash).split("$");
  if (algorithm !== "scrypt" || !salt || !expectedHex) return false;

  const expected = Buffer.from(expectedHex, "hex");
  const actual = await scrypt(password, salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
};

const emailConfiguration = () => {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASSWORD || !SMTP_FROM) {
    return null;
  }

  return {
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: process.env.SMTP_SECURE === "true",
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
    from: SMTP_FROM,
  };
};

const createSession = async (userId) => {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
  await prisma.authSession.create({
    data: { userId, tokenHash: hashToken(token), expiresAt },
  });
  return { token, expiresAt };
};

export const login = async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;

  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (
      !user ||
      typeof password !== "string" ||
      !(await verifyPassword(password, user.passwordHash))
    ) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (user.status === "INACTIVE") {
      return res.status(403).json({ message: "Your account is deactivated. Please contact an administrator." });
    }

    const session = await createSession(user.id);
    return res.status(200).json({
      token: session.token,
      expiresAt: session.expiresAt,
      user: publicUser(user),
    });
  } catch (error) {
    console.error("Login failed:", error.message);
    return res.status(500).json({ message: "Unable to sign in" });
  }
};

export const getCurrentUser = (req, res) =>
  res.status(200).json({ user: req.user });

export const logout = async (req, res) => {
  try {
    await prisma.authSession.deleteMany({ where: { id: req.sessionId } });
    return res.status(204).end();
  } catch (error) {
    console.error("Logout failed:", error.message);
    return res.status(500).json({ message: "Unable to sign out" });
  }
};

export const requestPasswordReset = async (req, res) => {
  const emailConfig = emailConfiguration();
  if (!emailConfig || !process.env.OTP_SECRET) {
    return res.status(503).json({
      message: "Password reset email is not configured on this server.",
    });
  }

  const email = normalizeEmail(req.body?.email);
  if (!email || email.length > 254) {
    return res.status(202).json({ message: genericResetMessage });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, name: true },
    });
    if (!user) {
      return res.status(202).json({ message: genericResetMessage });
    }

    await prisma.passwordReset.deleteMany({ where: { userId: user.id } });
    const otp = String(randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + OTP_DURATION_MS);
    const reset = await prisma.passwordReset.create({
      data: { userId: user.id, otpHash: otpDigest(otp), expiresAt },
    });

    try {
      const transporter = nodemailer.createTransport({
        host: emailConfig.host,
        port: emailConfig.port,
        secure: emailConfig.secure,
        auth: { user: emailConfig.auth.user, pass: emailConfig.auth.pass },
      });

      await transporter.sendMail({
        from: emailConfig.from,
        to: user.email,
        subject: "Estimate Builder password reset code",
        text: `Hello ${user.name},\n\nYour password reset code is ${otp}. It expires in 10 minutes. If you did not request this, ignore this email.`,
      });
    } catch (error) {
      await prisma.passwordReset.delete({ where: { id: reset.id } });
      console.error("Password reset email delivery failed:", error.code || "SMTP_ERROR");
    }

    return res.status(202).json({ message: genericResetMessage });
  } catch (error) {
    console.error("Password reset request failed:", error.message);
    return res.status(500).json({ message: "Unable to process password reset" });
  }
};

export const verifyPasswordResetOtp = async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const otp = typeof req.body?.otp === "string" ? req.body.otp.trim() : "";

  try {
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    const reset = user
      ? await prisma.passwordReset.findFirst({
          where: {
            userId: user.id,
            consumedAt: null,
            expiresAt: { gt: new Date() },
            attempts: { lt: MAX_OTP_ATTEMPTS },
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        })
      : null;

    if (!reset) {
      return res.status(400).json({ message: "Invalid or expired verification code" });
    }

    if (!/^\d{6}$/.test(otp)) {
      await prisma.passwordReset.updateMany({
        where: {
          id: reset.id,
          consumedAt: null,
          attempts: { lt: MAX_OTP_ATTEMPTS },
        },
        data: { attempts: { increment: 1 } },
      });
      return res.status(400).json({ message: "Invalid or expired verification code" });
    }

    const expected = Buffer.from(reset.otpHash, "hex");
    const supplied = Buffer.from(otpDigest(otp), "hex");
    if (!timingSafeEqual(expected, supplied)) {
      await prisma.passwordReset.updateMany({
        where: {
          id: reset.id,
          consumedAt: null,
          attempts: { lt: MAX_OTP_ATTEMPTS },
        },
        data: { attempts: { increment: 1 } },
      });
      return res.status(400).json({ message: "Invalid or expired verification code" });
    }

    const resetToken = randomBytes(32).toString("base64url");
    const now = new Date();
    const updated = await prisma.passwordReset.updateMany({
      where: {
        id: reset.id,
        consumedAt: null,
        expiresAt: { gt: now },
        attempts: { lt: MAX_OTP_ATTEMPTS },
      },
      data: {
        consumedAt: now,
        resetTokenHash: hashToken(resetToken),
        resetTokenExpiresAt: new Date(now.getTime() + RESET_TOKEN_DURATION_MS),
      },
    });

    if (!updated.count) {
      return res.status(400).json({ message: "Invalid or expired verification code" });
    }

    return res.status(200).json({ resetToken });
  } catch (error) {
    console.error("Password reset verification failed:", error.message);
    return res.status(500).json({ message: "Unable to verify code" });
  }
};

export const resetPassword = async (req, res) => {
  const { resetToken, password } = req.body || {};
  if (typeof resetToken !== "string" || !isPasswordValid(password)) {
    return res.status(400).json({
      message: "Use a valid reset link and a password between 12 and 128 characters.",
    });
  }

  try {
    const reset = await prisma.passwordReset.findFirst({
      where: {
        resetTokenHash: hashToken(resetToken),
        consumedAt: { not: null },
        resetTokenExpiresAt: { gt: new Date() },
      },
      select: { id: true, userId: true },
    });

    if (!reset) {
      return res.status(400).json({ message: "Invalid or expired password reset" });
    }

    const passwordHash = await hashPassword(password);
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.passwordReset.updateMany({
        where: {
          id: reset.id,
          resetTokenHash: hashToken(resetToken),
          resetTokenExpiresAt: { gt: new Date() },
        },
        data: { resetTokenHash: null, resetTokenExpiresAt: null },
      });
      if (!claimed.count) {
        const error = new Error("Password reset token already used");
        error.code = "RESET_ALREADY_USED";
        throw error;
      }
      await tx.user.update({
        where: { id: reset.userId },
        data: { passwordHash },
      });
      await tx.authSession.deleteMany({ where: { userId: reset.userId } });
      await tx.passwordReset.deleteMany({ where: { userId: reset.userId } });
    });

    return res.status(200).json({ message: "Password reset successfully. Please sign in." });
  } catch (error) {
    if (error.code === "RESET_ALREADY_USED") {
      return res.status(400).json({ message: "Invalid or expired password reset" });
    }
    console.error("Password reset failed:", error.message);
    return res.status(500).json({ message: "Unable to reset password" });
  }
};

export const createEstimator = async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;
  const phone = typeof req.body?.phone === "string" ? req.body.phone.trim() : null;
  const designation = typeof req.body?.designation === "string" ? req.body.designation.trim() : null;
  const status = req.body?.status === "INACTIVE" ? "INACTIVE" : "ACTIVE";
  const role = req.body?.role === "MEMBER" ? "MEMBER" : "ESTIMATOR";

  if (!name || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ message: "Enter a valid name and email address" });
  }
  if (!isPasswordValid(password)) {
    return res.status(400).json({ message: "Password must be between 12 and 128 characters" });
  }

  try {
    const user = await prisma.user.create({
      data: {
        name,
        email,
        phone,
        designation,
        status,
        passwordHash: await hashPassword(password),
        role,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        designation: true,
        role: true,
        status: true,
        createdAt: true,
      },
    });
    return res.status(201).json({ user });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({ message: "An account with this email already exists" });
    }
    console.error("Account creation failed:", error.message);
    return res.status(500).json({ message: `Unable to create ${role.toLowerCase()} account` });
  }
};

export const createMember = async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;
  const phone = typeof req.body?.phone === "string" ? req.body.phone.trim() : null;
  const designation = typeof req.body?.designation === "string" ? req.body.designation.trim() : null;
  const status = req.body?.status === "INACTIVE" ? "INACTIVE" : "ACTIVE";

  if (!name || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ message: "Enter a valid name and email address" });
  }
  if (!isPasswordValid(password)) {
    return res.status(400).json({ message: "Password must be between 12 and 128 characters" });
  }

  try {
    const user = await prisma.user.create({
      data: {
        name,
        email,
        phone,
        designation,
        status,
        passwordHash: await hashPassword(password),
        role: "MEMBER",
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        designation: true,
        status: true,
        role: true,
        createdAt: true,
      },
    });
    return res.status(201).json({ user });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({ message: "An account with this email already exists" });
    }
    console.error("Member account creation failed:", error.message);
    return res.status(500).json({ message: "Unable to create member account" });
  }
};

export const getUsers = async (req, res) => {
  const { role, search } = req.query;
  const where = {};

  if (role) {
    where.role = String(role).toUpperCase();
  } else {
    where.role = { in: ["ESTIMATOR", "MEMBER"] };
  }

  if (search && typeof search === "string" && search.trim()) {
    const query = search.trim();
    where.OR = [
      { name: { contains: query } },
      { email: { contains: query } },
      { phone: { contains: query } },
      { designation: { contains: query } },
    ];
  }

  try {
    const users = await prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        designation: true,
        role: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            quotations: true,
            attendances: true,
            dailyWorkReports: true,
            customerVisitReports: true,
          },
        },
      },
    });

    return res.status(200).json({ users });
  } catch (error) {
    console.error("Fetch users failed:", error.message);
    return res.status(500).json({ message: "Unable to load users" });
  }
};

export const updateUser = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid user ID" });
  }

  const { name, email, phone, designation, status, password } = req.body || {};

  try {
    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ message: "User not found" });
    }

    if (existing.role === "SUPER_ADMIN" && req.user.id !== existing.id) {
      return res.status(403).json({ message: "Cannot edit another Super Admin" });
    }

    const data = {};
    if (name !== undefined) {
      const trimmedName = String(name).trim();
      if (!trimmedName || trimmedName.length > 120) {
        return res.status(400).json({ message: "Name must be between 1 and 120 characters" });
      }
      data.name = trimmedName;
    }

    if (email !== undefined) {
      const normalized = normalizeEmail(email);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
        return res.status(400).json({ message: "Enter a valid email address" });
      }
      data.email = normalized;
    }

    if (phone !== undefined) {
      data.phone = phone ? String(phone).trim() : null;
    }

    if (designation !== undefined) {
      data.designation = designation ? String(designation).trim() : null;
    }

    if (status !== undefined) {
      if (existing.role === "SUPER_ADMIN" && status === "INACTIVE") {
        return res.status(400).json({ message: "Super Admin account cannot be deactivated" });
      }
      data.status = status === "INACTIVE" ? "INACTIVE" : "ACTIVE";
    }

    if (password !== undefined && password !== "") {
      if (!isPasswordValid(password)) {
        return res.status(400).json({ message: "Password must be between 12 and 128 characters" });
      }
      data.passwordHash = await hashPassword(password);
      await prisma.authSession.deleteMany({ where: { userId: id } });
    }

    if (data.status === "INACTIVE") {
      await prisma.authSession.deleteMany({ where: { userId: id } });
    }

    const updated = await prisma.user.update({
      where: { id },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        designation: true,
        role: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return res.status(200).json({ user: updated, message: "User updated successfully" });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({ message: "An account with this email already exists" });
    }
    console.error("Update user failed:", error.message);
    return res.status(500).json({ message: "Unable to update user" });
  }
};

export const toggleUserStatus = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid user ID" });
  }

  try {
    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ message: "User not found" });
    }

    if (existing.role === "SUPER_ADMIN") {
      return res.status(400).json({ message: "Super Admin status cannot be changed" });
    }

    const nextStatus = existing.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    if (nextStatus === "INACTIVE") {
      await prisma.authSession.deleteMany({ where: { userId: id } });
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { status: nextStatus },
      select: { id: true, name: true, email: true, role: true, status: true },
    });

    return res.status(200).json({
      user: updated,
      message: `Account has been ${nextStatus === "ACTIVE" ? "activated" : "deactivated"}`,
    });
  } catch (error) {
    console.error("Toggle user status failed:", error.message);
    return res.status(500).json({ message: "Unable to update account status" });
  }
};

export const deleteUser = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid user ID" });
  }

  try {
    const existing = await prisma.user.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            quotations: true,
            attendances: true,
            dailyWorkReports: true,
            customerVisitReports: true,
          },
        },
      },
    });

    if (!existing) {
      return res.status(404).json({ message: "User not found" });
    }

    if (existing.role === "SUPER_ADMIN") {
      return res.status(403).json({ message: "Super Admin accounts cannot be deleted" });
    }

    if (req.user.id === id) {
      return res.status(400).json({ message: "You cannot delete your own account" });
    }

    // Historical records safety:
    // Quotation.createdByUserId is onDelete: SetNull, preserving historical quotations.
    // AuthSession and PasswordReset cascade delete.
    // Attendance and reports cascade delete.
    await prisma.user.delete({ where: { id } });

    return res.status(200).json({
      message: `${existing.role === "MEMBER" ? "Member" : "Estimator"} account deleted successfully. Historical estimates remain preserved.`,
    });
  } catch (error) {
    console.error("Delete user failed:", error.message);
    return res.status(500).json({ message: "Unable to delete user" });
  }
};

export const setUserPassword = async (req, res) => {
  const id = Number(req.params.id);
  const password = req.body?.password;

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid user ID" });
  }

  if (!isPasswordValid(password)) {
    return res.status(400).json({ message: "Password must be between 12 and 128 characters" });
  }

  try {
    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ message: "User not found" });
    }

    if (existing.role === "SUPER_ADMIN" && req.user.id !== existing.id) {
      return res.status(403).json({ message: "Cannot reset another Super Admin's password directly" });
    }

    const passwordHash = await hashPassword(password);
    await prisma.user.update({
      where: { id },
      data: { passwordHash },
    });

    await prisma.authSession.deleteMany({ where: { userId: id } });

    return res.status(200).json({ message: "Password updated successfully" });
  } catch (error) {
    console.error("Set password failed:", error.message);
    return res.status(500).json({ message: "Unable to update password" });
  }
};

export const bootstrapSuperAdmin = async () => {
  const count = await prisma.user.count();
  if (count) return;

  const name = process.env.BOOTSTRAP_ADMIN_NAME?.trim();
  const email = normalizeEmail(process.env.BOOTSTRAP_ADMIN_EMAIL);
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!name || !email || !isPasswordValid(password)) {
    throw new Error(
      "No users exist. Configure BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_EMAIL, and a BOOTSTRAP_ADMIN_PASSWORD of at least 12 characters."
    );
  }

  await prisma.user.create({
    data: { name, email, passwordHash: await hashPassword(password), role: "SUPER_ADMIN", status: "ACTIVE" },
  });
  console.info("Initial Super Admin account provisioned.");
};
