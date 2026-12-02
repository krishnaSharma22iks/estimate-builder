import prisma from "../config/database.js";

const normalizeText = (value) => {
  if (value === undefined || value === null) return null;
  return String(value).trim() || null;
};

const serializeCategory = (category) => ({
  ...category,
  productCount: category._count?.products ?? 0,
});

const hasDuplicateName = async (name, exceptId) => {
  const categories = await prisma.attachProductCategory.findMany({
    select: { id: true, name: true },
  });
  const normalizedName = name.toLocaleLowerCase();
  return categories.some(
    (category) =>
      category.id !== exceptId &&
      category.name.toLocaleLowerCase() === normalizedName
  );
};

export const getAttachProductCategories = async (req, res) => {
  try {
    const categories = await prisma.attachProductCategory.findMany({
      orderBy: [{ name: "asc" }, { id: "asc" }],
      include: { _count: { select: { products: true } } },
    });
    res.status(200).json(categories.map(serializeCategory));
  } catch (error) {
    console.error("Fetch Attach Product categories error:", error);
    res.status(500).json({ message: "Failed to fetch Attach Product categories" });
  }
};

export const getAttachProductCategory = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ message: "Invalid Attach Product Category ID" });
    }

    const category = await prisma.attachProductCategory.findUnique({
      where: { id },
      include: { _count: { select: { products: true } } },
    });
    if (!category) {
      return res.status(404).json({ message: "Attach Product Category not found" });
    }

    res.status(200).json(serializeCategory(category));
  } catch (error) {
    console.error("Fetch Attach Product Category error:", error);
    res.status(500).json({ message: "Failed to fetch Attach Product Category" });
  }
};

export const createAttachProductCategory = async (req, res) => {
  try {
    const name = normalizeText(req.body?.name);
    if (!name) {
      return res.status(400).json({ message: "Category Name is required" });
    }
    if (await hasDuplicateName(name)) {
      return res.status(409).json({ message: "An Attach Product Category with this name already exists" });
    }

    const category = await prisma.attachProductCategory.create({
      data: {
        name,
        modelNumber: normalizeText(req.body?.modelNumber),
        description: normalizeText(req.body?.description),
      },
    });
    res.status(201).json(category);
  } catch (error) {
    console.error("Create Attach Product Category error:", error);
    if (error.code === "P2002") {
      return res.status(409).json({ message: "An Attach Product Category with this name already exists" });
    }
    res.status(500).json({ message: "Failed to create Attach Product Category" });
  }
};

export const updateAttachProductCategory = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ message: "Invalid Attach Product Category ID" });
    }

    const name = normalizeText(req.body?.name);
    if (!name) {
      return res.status(400).json({ message: "Category Name is required" });
    }
    const existing = await prisma.attachProductCategory.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ message: "Attach Product Category not found" });
    }
    if (await hasDuplicateName(name, id)) {
      return res.status(409).json({ message: "An Attach Product Category with this name already exists" });
    }

    const category = await prisma.attachProductCategory.update({
      where: { id },
      data: {
        name,
        modelNumber: normalizeText(req.body?.modelNumber),
        description: normalizeText(req.body?.description),
      },
    });
    res.status(200).json(category);
  } catch (error) {
    console.error("Update Attach Product Category error:", error);
    if (error.code === "P2002") {
      return res.status(409).json({ message: "An Attach Product Category with this name already exists" });
    }
    if (error.code === "P2025") {
      return res.status(404).json({ message: "Attach Product Category not found" });
    }
    res.status(500).json({ message: "Failed to update Attach Product Category" });
  }
};

export const deleteAttachProductCategory = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ message: "Invalid Attach Product Category ID" });
    }

    const category = await prisma.attachProductCategory.findUnique({
      where: { id },
      include: { _count: { select: { products: true } } },
    });
    if (!category) {
      return res.status(404).json({ message: "Attach Product Category not found" });
    }
    if (category._count.products > 0) {
      return res.status(409).json({
        message: "This category is still assigned to Attach Products. Reassign or delete those products before deleting the category.",
        productCount: category._count.products,
      });
    }

    await prisma.attachProductCategory.delete({ where: { id } });
    res.status(200).json({ message: "Attach Product Category deleted successfully" });
  } catch (error) {
    console.error("Delete Attach Product Category error:", error);
    if (error.code === "P2003") {
      return res.status(409).json({
        message: "This category is still assigned to Attach Products. Reassign or delete those products before deleting the category.",
      });
    }
    if (error.code === "P2025") {
      return res.status(404).json({ message: "Attach Product Category not found" });
    }
    res.status(500).json({ message: "Failed to delete Attach Product Category" });
  }
};
