import app from "./app.js";
import { bootstrapSuperAdmin } from "./controllers/authController.js";
import prisma from "./config/database.js";

const PORT = 5000;

try {
  await bootstrapSuperAdmin();
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
} catch (error) {
  console.error("Server startup failed:", error.message);
  await prisma.$disconnect();
  process.exitCode = 1;
}