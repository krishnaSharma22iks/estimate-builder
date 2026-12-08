import app from "./app.js";
import { bootstrapSuperAdmin } from "./controllers/authController.js";
import prisma from "./config/database.js";
import {
  closeDueAttendanceSessions,
  startAutoClockOutScheduler,
} from "./services/autoClockOut.js";

const PORT = Number(process.env.PORT || 5000);

try {
  await bootstrapSuperAdmin();
  await closeDueAttendanceSessions();
  startAutoClockOutScheduler({ runOnStart: false });
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
} catch (error) {
  console.error("Server startup failed:", error);
  await prisma.$disconnect();
  process.exitCode = 1;
}