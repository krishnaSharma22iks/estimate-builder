import prisma from "../config/database.js";

export const getCustomers = async (req, res) => {
  try {
    const customers = await prisma.customer.findMany({
      where:
        req.user.role === "SUPER_ADMIN"
          ? undefined
          : { quotations: { some: { createdByUserId: req.user.id } } },
      orderBy: {
        createdAt: "desc",
      },
    });

    res.json(customers);
  } catch (error) {
    console.error("Get customers error:", error);

    res.status(500).json({
      message: "Failed to fetch customers",
    });
  }
};