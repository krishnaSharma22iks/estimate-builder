import express from "express";
import rateLimit from "express-rate-limit";
import { replyToMimi } from "../controllers/mimiController.js";

const router = express.Router();
const mimiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Mimi is getting lots of questions. Please wait a moment." },
});

router.post("/", mimiLimiter, replyToMimi);

export default router;
