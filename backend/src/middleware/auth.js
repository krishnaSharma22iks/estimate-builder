import { createHash } from "node:crypto";
import prisma from "../config/database.js";

export const authenticate = async (req, res, next) => {
  const authorization = req.get("authorization") || "";
  const match = authorization.match(/^Bearer ([\w-]+)$/);
  const rawToken = match ? match[1] : req.query.token;

  if (!rawToken || typeof rawToken !== "string") {
    return res.status(401).json({ message: "Authentication required" });
  }

  try {
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    const session = await prisma.authSession.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            status: true,
            phone: true,
            designation: true,
          },
        },
      },
    });

    if (!session || session.expiresAt <= new Date()) {
      if (session) {
        await prisma.authSession.delete({ where: { id: session.id } });
      }
      return res.status(401).json({ message: "Authentication required" });
    }

    if (session.user.status === "INACTIVE") {
      await prisma.authSession.delete({ where: { id: session.id } });
      return res.status(403).json({ message: "Account is inactive. Please contact an administrator." });
    }

    req.user = session.user;
    req.sessionId = session.id;
    return next();
  } catch (error) {
    console.error("Authentication lookup failed:", error.message);
    return res.status(500).json({ message: "Authentication failed" });
  }
};

export const requireSuperAdmin = (req, res, next) => {
  if (req.user?.role !== "SUPER_ADMIN") {
    return res.status(403).json({ message: "Super Admin access required" });
  }

  return next();
};

export const requireEstimatorOrAdmin = (req, res, next) => {
  if (req.user?.role !== "SUPER_ADMIN" && req.user?.role !== "ESTIMATOR") {
    return res.status(403).json({ message: "Estimator or Super Admin access required" });
  }

  return next();
};

export const requireMemberOrAdmin = (req, res, next) => {
  if (req.user?.role !== "SUPER_ADMIN" && req.user?.role !== "MEMBER") {
    return res.status(403).json({ message: "Member or Super Admin access required" });
  }

  return next();
};

export const requireMemberOrEstimator = (req, res, next) => {
  if (req.user?.role !== "MEMBER" && req.user?.role !== "ESTIMATOR") {
    return res.status(403).json({ message: "Member or Estimator access required" });
  }

  return next();
};
