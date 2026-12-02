import prisma from "../config/database.js";
import ExcelJS from "exceljs";

const normalizeSalespersonInput = (body) => {
  const name = String(body?.name ?? "").trim();
  const mobile = String(body?.mobile ?? "").trim();
  const digits = mobile.replace(/\D/g, "");

  if (!name) {
    throw new Error("Salesperson name is required");
  }

  if (!/^\+?[0-9][0-9\s().-]*$/.test(mobile) || digits.length < 6 || digits.length > 15) {
    throw new Error("Enter a valid mobile number");
  }

  return { name, mobile };
};

const handleSalespersonError = (res, error, fallbackMessage) => {
  if (error.message === "Salesperson name is required" || error.message === "Enter a valid mobile number") {
    return res.status(400).json({ message: error.message });
  }

  if (error.code === "P2002") {
    return res.status(409).json({ message: "A salesperson with this mobile number already exists" });
  }

  console.error(fallbackMessage, error);
  return res.status(500).json({ message: fallbackMessage });
};

const parseDateParameter = (value, parameterName) => {
  if (value === undefined) return { date: null };

  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return {
      error: `${parameterName} must be a valid date in YYYY-MM-DD format`,
    };
  }

  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  const date = new Date(timestamp);
  if (
    !Number.isFinite(timestamp) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    return {
      error: `${parameterName} must be a valid date in YYYY-MM-DD format`,
    };
  }

  return { date };
};

export const getSalespeople = async (req, res) => {
  try {
    const salespeople = await prisma.salesperson.findMany({
      orderBy: [{ name: "asc" }, { id: "asc" }],
      include: {
        _count: {
          select: {
            quotations:
              req.user.role === "SUPER_ADMIN"
                ? true
                : { where: { createdByUserId: req.user.id } },
          },
        },
      },
    });

    return res.status(200).json(
      salespeople.map(({ _count, ...salesperson }) => ({
        ...salesperson,
        estimateCount: _count.quotations,
      }))
    );
  } catch (error) {
    return handleSalespersonError(res, error, "Failed to fetch sales team");
  }
};

export const getSalespersonQuotations = async (req, res) => {
  const fromDateResult = parseDateParameter(req.query.fromDate, "fromDate");
  const toDateResult = parseDateParameter(req.query.toDate, "toDate");

  if (fromDateResult.error || toDateResult.error) {
    return res.status(400).json({
      message: fromDateResult.error || toDateResult.error,
    });
  }

  const fromDate = fromDateResult.date;
  const toDate = toDateResult.date;
  if (fromDate && toDate && fromDate > toDate) {
    return res.status(400).json({
      message: "fromDate must be on or before toDate",
    });
  }

  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ message: "Invalid salesperson ID" });
    }

    const salesperson = await prisma.salesperson.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!salesperson) {
      return res.status(404).json({ message: "Salesperson not found" });
    }

    const dateFilter = {};
    if (fromDate) dateFilter.gte = fromDate;
    if (toDate) {
      dateFilter.lt = new Date(toDate.getTime() + 24 * 60 * 60 * 1000);
    }

    const quotations = await prisma.quotation.findMany({
      where: {
        salespersonId: id,
        ...(req.user.role === "SUPER_ADMIN"
          ? {}
          : { createdByUserId: req.user.id }),
        ...(Object.keys(dateFilter).length ? { date: dateFilter } : {}),
      },
      orderBy: [{ date: "desc" }, { id: "desc" }],
      select: {
        id: true,
        quotationNumber: true,
        date: true,
        grandTotal: true,
        salespersonId: true,
        salespersonName: true,
        salespersonMobile: true,
        customer: {
          select: {
            name: true,
            company: true,
          },
        },
      },
    });

    return res.status(200).json(quotations);
  } catch (error) {
    console.error("Failed to fetch salesperson quotations:", error);
    return res.status(500).json({
      message: "Failed to fetch salesperson estimates",
    });
  }
};

export const exportSalespersonQuotations = async (req, res) => {
  const fromDateResult = parseDateParameter(req.query.fromDate, "fromDate");
  const toDateResult = parseDateParameter(req.query.toDate, "toDate");
  if (fromDateResult.error || toDateResult.error) {
    return res.status(400).json({
      message: fromDateResult.error || toDateResult.error,
    });
  }

  const fromDate = fromDateResult.date;
  const toDate = toDateResult.date;
  if (fromDate && toDate && fromDate > toDate) {
    return res.status(400).json({
      message: "fromDate must be on or before toDate",
    });
  }

  if (req.query.search !== undefined && typeof req.query.search !== "string") {
    return res.status(400).json({ message: "search must be a string" });
  }

  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ message: "Invalid salesperson ID" });
    }

    const salesperson = await prisma.salesperson.findUnique({
      where: { id },
      select: { id: true, name: true, mobile: true },
    });
    if (!salesperson) {
      return res.status(404).json({ message: "Salesperson not found" });
    }

    const dateFilter = {};
    if (fromDate) dateFilter.gte = fromDate;
    if (toDate) {
      dateFilter.lt = new Date(toDate.getTime() + 24 * 60 * 60 * 1000);
    }

    const quotations = await prisma.quotation.findMany({
      where: {
        salespersonId: id,
        ...(req.user.role === "SUPER_ADMIN"
          ? {}
          : { createdByUserId: req.user.id }),
        ...(Object.keys(dateFilter).length ? { date: dateFilter } : {}),
      },
      orderBy: [{ date: "desc" }, { id: "desc" }],
      include: {
        customer: true,
        salesperson: {
          select: { name: true, mobile: true },
        },
        items: {
          include: {
            product: {
              select: { name: true, model: true, unit: true },
            },
          },
        },
        additionalItems: true,
      },
    });

    const search = (req.query.search || "").trim().toLowerCase();
    const matchingQuotations = search
      ? quotations.filter((quotation) =>
          [
            quotation.quotationNumber,
            quotation.customer?.name,
            quotation.customer?.company,
          ]
            .filter(Boolean)
            .some((value) => String(value).toLowerCase().includes(search))
        )
      : quotations;

    if (!matchingQuotations.length) {
      return res.status(404).json({
        message: "No estimates match the selected filters and search.",
      });
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Nijiko Estimate Builder";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Sales Estimates", {
      views: [{ state: "frozen", ySplit: 1 }],
    });
    sheet.columns = [
      { header: "Sr. No.", key: "serialNumber", width: 10 },
      { header: "Estimate Date", key: "date", width: 18, style: { numFmt: "dd mmm yyyy" } },
      { header: "Company", key: "company", width: 28 },
      { header: "Client Name", key: "clientName", width: 25 },
      { header: "Phone Number", key: "phone", width: 20 },
      { header: "Email", key: "email", width: 30 },
      { header: "Customer Address", key: "address", width: 40 },
      { header: "Machine / Product Summary", key: "machineSummary", width: 60 },
      { header: "Additional Items", key: "additionalItems", width: 45 },
      { header: "Estimate Value Without GST", key: "beforeGst", width: 26, style: { numFmt: "#,##0.00" } },
      { header: "Salesperson Name", key: "salespersonName", width: 24 },
    ];

    const excelDate = (value) => {
      if (!value) return null;
      return new Date(
        Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate())
      );
    };
    matchingQuotations.forEach((quotation, index) => {
      const salespersonName =
        quotation.salesperson?.name || quotation.salespersonName || salesperson.name;
      const machineSummary = quotation.items.map((item) =>
        [
          item.productName || item.product?.name
            ? `Machine: ${item.productName || item.product.name}`
            : "",
          item.model || item.product?.model
            ? `Model: ${item.model || item.product.model}`
            : "",
          `Quantity: ${item.quantity}${item.product?.unit ? ` ${item.product.unit}` : ""}`,
        ]
          .filter(Boolean)
          .join(" | ")
      );
      const additionalItems = quotation.additionalItems.map((item) =>
        [
          item.name,
          item.isAttachment && item.description
            ? `Model / Details: ${item.description}`
            : "",
          `Quantity: ${item.quantity}${item.unit ? ` ${item.unit}` : ""}`,
        ]
          .filter(Boolean)
          .join(" | ")
      );
      const beforeGst = Math.max(
        Number(quotation.subtotal || 0) - Number(quotation.discount || 0),
        0
      );

      sheet.addRow({
        serialNumber: index + 1,
        date: excelDate(quotation.date),
        company: quotation.customer?.company || "",
        clientName: quotation.customer?.name || "",
        phone: quotation.customer?.phone || "",
        email: quotation.customer?.email || "",
        address: quotation.customer?.address || "",
        machineSummary: machineSummary.join("\n"),
        additionalItems: additionalItems.join("\n"),
        beforeGst,
        salespersonName,
      });
    });

    const header = sheet.getRow(1);
    header.height = 32;
    header.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFC61D3B" },
      };
      cell.alignment = { vertical: "middle", wrapText: true };
    });
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: sheet.rowCount, column: sheet.columnCount },
    };
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      row.eachCell((cell) => {
        cell.alignment = { vertical: "top", wrapText: true };
      });
    });

    const period = fromDate && toDate
      ? `${fromDate.toISOString().slice(0, 10)}_to_${toDate.toISOString().slice(0, 10)}`
      : fromDate
        ? `From_${fromDate.toISOString().slice(0, 10)}`
        : toDate
          ? `Through_${toDate.toISOString().slice(0, 10)}`
          : "All_Dates";
    const safeName = salesperson.name
      .normalize("NFKD")
      .replace(/[^\w.-]+/g, "_")
      .replace(/^_+|_+$/g, "") || `Salesperson_${id}`;
    const filename = `Sales_Estimates_${safeName}_${period}.xlsx`;
    const buffer = await workbook.xlsx.writeBuffer();

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename}"`
    );
    return res.status(200).send(Buffer.from(buffer));
  } catch (error) {
    console.error("Failed to export salesperson quotations:", error);
    return res.status(500).json({
      message: "Failed to export salesperson estimates",
    });
  }
};

export const createSalesperson = async (req, res) => {
  try {
    const data = normalizeSalespersonInput(req.body);
    const salesperson = await prisma.salesperson.create({ data });

    return res.status(201).json(salesperson);
  } catch (error) {
    return handleSalespersonError(res, error, "Failed to create salesperson");
  }
};

export const updateSalesperson = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ message: "Invalid salesperson ID" });
    }

    const data = normalizeSalespersonInput(req.body);
    const result = await prisma.salesperson.updateMany({ where: { id }, data });
    if (result.count === 0) {
      return res.status(404).json({ message: "Salesperson not found" });
    }

    const salesperson = await prisma.salesperson.findUnique({ where: { id } });
    return res.status(200).json(salesperson);
  } catch (error) {
    return handleSalespersonError(res, error, "Failed to update salesperson");
  }
};

export const deleteSalesperson = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ message: "Invalid salesperson ID" });
    }

    const deleted = await prisma.$transaction(async (tx) => {
      const salesperson = await tx.salesperson.findUnique({ where: { id } });
      if (!salesperson) return false;

      await tx.quotation.updateMany({
        where: { salespersonId: id },
        data: { salespersonId: null },
      });
      await tx.salesperson.delete({ where: { id } });
      return true;
    });

    if (!deleted) {
      return res.status(404).json({ message: "Salesperson not found" });
    }

    return res.status(200).json({ message: "Salesperson deleted successfully" });
  } catch (error) {
    return handleSalespersonError(res, error, "Failed to delete salesperson");
  }
};