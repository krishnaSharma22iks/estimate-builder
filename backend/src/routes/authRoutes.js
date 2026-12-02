import express from "express";
import rateLimit from "express-rate-limit";
import {
  createEstimator,
  createMember,
  deleteUser,
  getCurrentUser,
  getUsers,
  login,
  logout,
  requestPasswordReset,
  resetPassword,
  setUserPassword,
  toggleUserStatus,
  updateUser,
  verifyPasswordResetOtp,
} from "../controllers/authController.js";
import { authenticate, requireSuperAdmin } from "../middleware/auth.js";

const router = express.Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many sign-in attempts. Try again later." },
});
const resetRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "If an account exists for that email, a password reset code will be sent." },
});
const otpVerificationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Invalid or expired verification code" },
});
const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Unable to reset password. Try again later." },
});

router.post("/login", loginLimiter, login);
router.post("/forgot-password", resetRequestLimiter, requestPasswordReset);
router.post("/verify-otp", otpVerificationLimiter, verifyPasswordResetOtp);
router.post("/reset-password", passwordResetLimiter, resetPassword);
router.get("/me", authenticate, getCurrentUser);
router.post("/logout", authenticate, logout);

// Super Admin User Management (Estimators & Members)
router.get("/users", authenticate, requireSuperAdmin, getUsers);
router.post("/users", authenticate, requireSuperAdmin, createEstimator);
router.post("/members", authenticate, requireSuperAdmin, createMember);
router.put("/users/:id", authenticate, requireSuperAdmin, updateUser);
router.patch("/users/:id/status", authenticate, requireSuperAdmin, toggleUserStatus);
router.patch("/users/:id/password", authenticate, requireSuperAdmin, setUserPassword);
router.delete("/users/:id", authenticate, requireSuperAdmin, deleteUser);

export default router;
