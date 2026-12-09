import PDFDocument from "pdfkit";
import sharp from "sharp";
import prisma from "../config/database.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";


const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/* =========================================================
   NIJIKO COMPANY DETAILS
========================================================= */

const LOGO_PATH = path.join(
  __dirname,
  "../assets/company-logo.png"
);

const SERVICE_BANNER_PATH = path.join(
  __dirname,
  "../assets/nijikoBanner.png"
);

const DISTRIBUTION_MAP_PATH = path.join(
  __dirname,
  "../assets/map.png"
);

const RUPEE_FONT = path.join(
  process.cwd(),
  "src",
  "assets",
  "DejaVuSans.ttf"
);

console.log(
  "Rupee Font:",
  RUPEE_FONT,
  fs.existsSync(RUPEE_FONT)
);


console.log("LOGO PATH:", LOGO_PATH);
console.log(
  "LOGO EXISTS:",
  fs.existsSync(LOGO_PATH)
);



const COMPANY = {
  name: "NIJIKO SOLUTIONS PVT. LTD.",

  address:
    "Shop No. 01, Property No. 44G/9, Kishangarh, Vasant Kunj, New Delhi -110070",

  gstin: "07AAGCN2914D1ZS",

  cin: "U74999DK2018PTC341985",

  phone: "+91 96252 11358",

  email: "sales@nijikosolutions.com",

  website: "www.nijikosolutions.com",

  bank: {
    name: "Axis Bank",
    account: "918020045954230",
    ifsc: "UTIB0000119",
    branch: "Axis Bank, VASANT KUNJ NEW DELHI",
  },
};

const DEFAULT_SALESPERSON_NAME = "AJAY SURYA";
const DEFAULT_SALESPERSON_MOBILE = "+91 96252 11358";
/* =========================================================
   COLORS
========================================================= */

const RED = "#b40000";
const DARK_RED = "#a80000";
const BLACK = "#111111";
const GRAY = "#666666";
const BORDER = "#bfc0c2";
const WHITE = "#ffffff";
const LIGHT_RED = "#faeeee";
const LIGHT_GRAY = "#f6f6f6";

/* =========================================================
   BASIC HELPERS
========================================================= */

function safeText(value) {
  if (value === null || value === undefined) return "";
  return String(value);
}

function hasValue(value) {
  return (
    value !== null &&
    value !== undefined &&
    String(value).trim() !== ""
  );
}

function formatINR(value) {
  const number = Number(value || 0);

  return number.toLocaleString("en-IN", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });
}

function formatDate(date) {
  if (!date) return "-";

  const d = new Date(date);

  if (Number.isNaN(d.getTime())) return "-";

  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function parseJsonValue(value, fallback = []) {
  if (Array.isArray(value)) return value;

  if (typeof value !== "string" || !value.trim()) {
    return fallback;
  }

  try {
    const parsed = JSON.parse(value);

    return Array.isArray(parsed)
      ? parsed
      : fallback;
  } catch {
    return fallback;
  }
}

/* =========================================================
   IMAGE HELPERS
========================================================= */

function isDataImage(value) {
  return (
    typeof value === "string" &&
    /^data:image\//i.test(value)
  );
}

function dataUriToBuffer(dataUri) {
  try {
    const match = dataUri.match(
      /^data:image\/[a-zA-Z0-9.+-]+;base64,(.+)$/
    );

    return match
      ? Buffer.from(match[1], "base64")
      : null;
  } catch (error) {
    console.error(
      "Data image conversion error:",
      error.message
    );

    return null;
  }
}

function getPossibleLocalImagePaths(imageValue) {
  if (
    !imageValue ||
    typeof imageValue !== "string"
  ) {
    return [];
  }

  let cleanValue = imageValue.trim();

  if (!cleanValue) return [];

  try {
    cleanValue = decodeURIComponent(cleanValue);
  } catch {
    // Keep original value.
  }

  cleanValue = cleanValue
    .split("?")[0]
    .split("#")[0];

  const relative = cleanValue.replace(
    /^[/\\]+/,
    ""
  );

  const possiblePaths = [];

  if (path.isAbsolute(cleanValue)) {
    possiblePaths.push(cleanValue);
  }

  possiblePaths.push(
    path.resolve(process.cwd(), cleanValue)
  );

  possiblePaths.push(
    path.resolve(process.cwd(), relative)
  );

  possiblePaths.push(
    path.resolve(
      process.cwd(),
      "public",
      relative
    )
  );

  possiblePaths.push(
    path.resolve(
      process.cwd(),
      "uploads",
      relative
    )
  );

  possiblePaths.push(
    path.resolve(
      process.cwd(),
      "src",
      relative
    )
  );

  if (relative.startsWith("uploads/")) {
    possiblePaths.push(
      path.resolve(
        process.cwd(),
        relative
      )
    );
  }

  return [
    ...new Set(possiblePaths),
  ];
}

async function getImageBuffer(imageValue) {
  try {
    if (!imageValue) return null;

    if (Buffer.isBuffer(imageValue)) {
      return imageValue;
    }

    const value = String(imageValue).trim();

    if (!value) return null;

    /* BASE64 IMAGE */
    if (isDataImage(value)) {
      return dataUriToBuffer(value);
    }

    /* REMOTE IMAGE */
    if (
      value.startsWith("http://") ||
      value.startsWith("https://")
    ) {
      try {
        const response = await fetch(value);

        if (!response.ok) {
          console.error(
            "Image fetch failed:",
            response.status,
            value
          );

          return null;
        }

        const arrayBuffer =
          await response.arrayBuffer();

        return Buffer.from(arrayBuffer);
      } catch (error) {
        console.error(
          "Remote image fetch error:",
          error.message
        );

        return null;
      }
    }

    /* LOCAL IMAGE */
    const possiblePaths =
      getPossibleLocalImagePaths(value);

    for (const imagePath of possiblePaths) {
      try {
        if (fs.existsSync(imagePath)) {
          return fs.readFileSync(imagePath);
        }
      } catch {
        // Continue to next path.
      }
    }

    console.error(
      "Machine image file not found:",
      value
    );

    return null;
  } catch (error) {
    console.error(
      "Get image buffer error:",
      error.message
    );

    return null;
  }
}

/* =========================================================
   DRAW HELPERS
========================================================= */

function drawTopRedLine(doc, pageWidth) {
  doc
    .rect(0, 0, pageWidth, 4)
    .fillColor(RED)
    .fill();
}

function drawBottomRedLine(
  doc,
  pageWidth,
  pageHeight
) {
  doc
    .rect(
      0,
      pageHeight - 4,
      pageWidth,
      4
    )
    .fillColor(RED)
    .fill();
}

function drawRoundedBox(
  doc,
  x,
  y,
  width,
  height,
  radius = 5
) {
  doc
    .roundedRect(
      x,
      y,
      width,
      height,
      radius
    )
    .lineWidth(0.7)
    .strokeColor(BORDER)
    .stroke();
}

function drawSectionHeader(
  doc,
  title,
  x,
  y,
  width,
  height = 19
) {
  doc
    .roundedRect(
      x,
      y,
      width,
      height,
      4
    )
    .fillColor(RED)
    .fill();

  doc
    .font("Helvetica-Bold")
    .fontSize(14)
    .fillColor(WHITE)
    .text(
      title,
      x + 9,
      y + 5,
      {
        width: width - 18,
      }
    );
}

function drawLabelValue(
  doc,
  label,
  value,
  x,
  y,
  width,
  labelWidth = 65
) {
  doc
    .font("Helvetica-Bold")
    .fontSize(10)
    .fillColor(BLACK)
    .text(label, x, y, {
      width: labelWidth,
    });

  doc
    .font("Helvetica")
    .fontSize(10)
    .fillColor(BLACK)
    .text(
      safeText(value),
      x + labelWidth,
      y,
      {
        width:
          width - labelWidth,
      }
    );
}

function drawTableHeader(
  doc,
  x,
  y,
  widths,
  headers,
  height = 20
) {
  const totalWidth =
    widths.reduce(
      (a, b) => a + b,
      0
    );

  doc
    .rect(
      x,
      y,
      totalWidth,
      height
    )
    .fillColor(RED)
    .fill();

  let cellX = x;

  headers.forEach(
    (header, index) => {
      const width = widths[index];

      doc
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor(WHITE)
        .text(
          header.title,
          cellX + 4,
          y + 6,
          {
            width: width - 8,
            align:
              header.align ||
              "left",
          }
        );

      if (
        index <
        headers.length - 1
      ) {
        doc
          .moveTo(
            cellX + width,
            y
          )
          .lineTo(
            cellX + width,
            y + height
          )
          .lineWidth(0.5)
          .strokeColor(WHITE)
          .stroke();
      }

      cellX += width;
    });
}

function getAdditionalItemAmount(item) {
    if (!hasValue(item?.amount)) return null;

    const amount = Number(item.amount);
    return Number.isFinite(amount) && amount !== 0
      ? amount
      : null;
}

function drawAdditionalItemsTable(
    doc,
    additionalItems,
    x,
    y,
    contentWidth,
    pageWidth,
    pageHeight,
    sectionFontSize = 12,
    sectionSpacing = 25
) {
    const items = Array.isArray(additionalItems)
      ? additionalItems.filter(Boolean)
      : [];
    if (!items.length) return y;

    const itemAmounts = items.map(getAdditionalItemAmount);
    const showAmount = itemAmounts.some((amount) => amount !== null);
    const serialWidth = 28;
    const quantityWidth = 42;
    const unitWidth = 46;
    let amountWidth = 0;
    if (showAmount) {
      doc.font(RUPEE_FONT).fontSize(9);
      const widestAmount = Math.max(
        ...itemAmounts
          .filter((amount) => amount !== null)
          .map((amount) =>
            doc.widthOfString(`₹ ${formatINR(amount)}`)
          )
      );
      const maxAmountWidth =
        contentWidth -
        serialWidth -
        quantityWidth -
        unitWidth -
        100 -
        120;
      amountWidth = Math.min(
        maxAmountWidth,
        Math.max(80, Math.ceil(widestAmount + 12))
      );
    }
    const remainingWidth =
      contentWidth -
      serialWidth -
      quantityWidth -
      unitWidth -
      amountWidth;
    const itemWidth = Math.floor(remainingWidth * 0.42);
    const widths = [
      serialWidth,
      itemWidth,
      remainingWidth - itemWidth,
      quantityWidth,
      unitWidth,
      ...(showAmount ? [amountWidth] : []),
    ];

    const headers = [
      { title: "S.NO.", align: "center" },
      { title: "ITEM" },
      { title: "DESCRIPTION" },
      { title: "QTY", align: "center" },
      { title: "UNIT", align: "center" },
      ...(showAmount ? [{ title: "AMOUNT", align: "right" }] : []),
    ];
    const pageBottom = pageHeight - 30;
    const drawSectionHeader = () => {
      doc
        .roundedRect(x, y, contentWidth, 20, 3)
        .fillColor(LIGHT_RED)
        .fill();
      doc
        .font("Helvetica-Bold")
        .fontSize(sectionFontSize)
        .fillColor(RED)
        .text("ADDITIONAL ITEMS", x + 8, y + 6);
      y += sectionSpacing;
      drawTableHeader(doc, x, y, widths, headers, 18);
      y += 18;
    };
    const startContinuationPage = () => {
      drawBottomRedLine(doc, pageWidth, pageHeight);
      doc.addPage({ size: "A4", margin: 0 });
      drawTopRedLine(doc, pageWidth);
      y = 30;
      drawSectionHeader();
    };

    if (y + sectionSpacing + 18 + 24 > pageBottom) {
      startContinuationPage();
    } else {
      drawSectionHeader();
    }

    let total = 0;
    items.forEach((item, index) => {
      const amount = itemAmounts[index];
      if (amount !== null) total += amount;

      const values = [
        { value: index + 1, align: "center" },
        { value: item?.name || "", align: "left" },
        { value: item?.description || "", align: "left" },
        { value: item?.quantity || 0, align: "center" },
        { value: item?.unit || "", align: "center" },
        ...(showAmount
          ? [{
              value: amount === null ? "" : `₹ ${formatINR(amount)}`,
              align: "right",
              money: true,
            }]
          : []),
      ];
      const rowHeight = 22;
      if (y + rowHeight > pageBottom) {
        startContinuationPage();
      }

      doc
        .rect(x, y, contentWidth, rowHeight)
        .fillColor(WHITE)
        .fill()
        .lineWidth(0.4)
        .strokeColor(BORDER)
        .stroke();

      let cellX = x;
      values.forEach((cell, cellIndex) => {
        const width = widths[cellIndex];
        doc
          .font(cell.money ? RUPEE_FONT : "Helvetica")
          .fontSize(sectionFontSize === 9 ? 5.2 : 10)
          .fillColor(BLACK)
          .text(safeText(cell.value), cellX + 3, y + 6, {
            width: width - 8,
            align: cell.align,
            height: rowHeight - 6,
            ellipsis: true,
          });

        if (cellIndex < values.length - 1) {
          doc
            .moveTo(cellX + width, y)
            .lineTo(cellX + width, y + rowHeight)
            .lineWidth(0.35)
            .strokeColor(BORDER)
            .stroke();
        }
        cellX += width;
      });

      y += rowHeight;
    });

    if (total > 0) {
      if (y + 24 > pageBottom) {
        startContinuationPage();
      }
      y += sectionFontSize === 9 ? 10 : 6;
      doc
        .font("Helvetica-Bold")
        .fontSize(sectionFontSize === 9 ? 8 : 10)
        .fillColor(BLACK)
        .text("Additional Items Total:", x, y);
      doc
        .font(RUPEE_FONT)
        .fontSize(sectionFontSize === 9 ? 9 : 10)
        .fillColor(RED)
        .text(`₹ ${formatINR(total)}`, x, y, {
          width: contentWidth,
          align: "right",
        });
      y += 15;
    }

    return y;
}

/* =========================================================
     SNAPSHOT HELPERS
========================================================= */

function getMachineName(item) {
  return item?.productName || "Machine / Product";
}

function getMachineModel(item) {
  return item?.model || "";
}

/*
 IMPORTANT:
 quotation snapshot image has priority.
 This means changing product master image later
 will NOT replace old quotation image.
*/
function getMachineImage(item) {
  return item?.machineImage || item?.image || item?.imageUrl || item?.productImage || "";
}
function getSnapshotSpecifications(item) {
  const snapshot =
    parseJsonValue(
      item?.specifications,
      []
    );

  if (snapshot.length > 0) {
    return snapshot.filter(
      (spec) =>
        hasValue(
          spec?.label ||
            spec?.name
        ) ||
        hasValue(spec?.value)
    ).map((spec) => {
      const label = spec?.label || spec?.name || "";
      const normalizedLabel = String(label).trim().toLowerCase();
      return {
        ...spec,
        label:
          normalizedLabel === "plate thickness"
            ? "Full Width"
            : normalizedLabel === "melting point"
              ? "Full Length"
              : label,
      };
    });
  }
  return [];
}

function getSnapshotIncludedItems(item) {
  const snapshot =
    parseJsonValue(
      item?.includedItems,
      []
    );

  if (snapshot.length > 0) {
    return snapshot;
  }
  return [];
}

/* =========================================================
   COMPANY HEADER
========================================================= */

function drawCompanyHeader(
  doc,
  pageWidth,
  left,
  right
) {
  let y = 20;

  const contentWidth =
    pageWidth - left - right;

  drawTopRedLine(
    doc,
    pageWidth
  );

  doc
    .font("Helvetica-Bold")
    .fontSize(18)
    .fillColor(RED)
    .text(
      COMPANY.name,
      left,
      y,
      {
        width:
          contentWidth,
        align: "right",
      }
    );

  y += 20;

  doc
    .font("Helvetica")
    .fontSize(8)
    .fillColor(BLACK)
    .text(
      COMPANY.address,
      left + 250,
      y,
      {
        width:
          contentWidth - 250,
        align: "right",
      }
    );

  y += 12;

  doc.text(
    `GST No. ${COMPANY.gstin}`,
    left + 250,
    y,
    {
      width:
        contentWidth - 250,
      align: "right",
    }
  );

  y += 12;

  doc.text(
    `CIN: ${COMPANY.cin}`,
    left + 250,
    y,
    {
      width:
        contentWidth - 250,
      align: "right",
    }
  );

  y += 25;

  doc
    .font("Helvetica")
    .fontSize(10)
    .fillColor(BLACK)
    .text(
      `Phone: ${COMPANY.phone}`,
      left ,
      y 
    );

  doc.text(
    `Email: ${COMPANY.email}`,
    left + 140,
    y
  );

  doc.text(
    `Website: ${COMPANY.website}`,
    left + 320,
    y
  );

  y += 14;

  doc
    .moveTo(left, y)
    .lineTo(
      pageWidth - right,
      y
    )
    .lineWidth(0.8)
    .strokeColor(RED)
    .stroke();

  return y;
}

/* =========================================================
   PAGE 1
========================================================= */

async function drawFirstPage(
  doc,
  quotation,
  pageWidth,
  pageHeight
) {
  const LEFT = 28;
  const RIGHT = 28;

  const CONTENT_WIDTH =
    pageWidth - LEFT - RIGHT;

  const quotationHeading =
    typeof quotation.quotationHeading === "string" &&
    quotation.quotationHeading.trim()
      ? quotation.quotationHeading.trim()
      : "ESTIMATE";

  let y =
    drawCompanyHeader(
      doc,
      pageWidth,
      LEFT,
      RIGHT
    );

  /* ESTIMATE TITLE */

  y += 20;

  doc
    .font("Helvetica-Bold")
    .fontSize(18)
    .fillColor(BLACK);

  const headingWidth = doc.widthOfString(quotationHeading);
  const headingFontSize = Math.min(
    18,
    (18 * CONTENT_WIDTH) / Math.max(headingWidth, 1)
  );

  doc
    .fontSize(headingFontSize)
    .text(
      quotationHeading,
      LEFT,
      y,
      {
        width:
          CONTENT_WIDTH,
        align: "center",
        lineBreak: false,
      }
    );

  /* ESTIMATE META */

/* =======================================================
   ESTIMATE META - SIMPLE COMPACT
======================================================= */

y += 30;

const metaWidth = 180;
const metaX = LEFT;

const META_GAP = 12;


/* =======================================================
   ESTIMATE NO.
======================================================= */

doc
  .font("Helvetica-Bold")
  .fontSize(11)
  .fillColor(RED)
  .text(
    "Estimate No.:",
    metaX,
    y
  );

doc
  .font("Helvetica-Bold")
  .fontSize(11)
  .fillColor(BLACK)
  .text(
    safeText(
      quotation.quotationNumber
    ),
    metaX + 78,
    y,
    {
      width: metaWidth - 68,
      align: "left",
    }
  );

y += META_GAP;


/* =======================================================
   DATE
======================================================= */

doc
  .font("Helvetica-Bold")
  .fontSize(11)
  .fillColor(RED)
  .text(
    "Date:",
    metaX,
    y
  );

doc
  .font("Helvetica-Bold")
  .fontSize(11)
  .fillColor(BLACK)
  .text(
    formatDate(
      quotation.date
    ),
    metaX + 78,
    y,
    {
      width: metaWidth - 78,
      align: "left",
    }
  );

y += META_GAP;


/* =======================================================
   VALID UNTIL
======================================================= */

doc
  .font("Helvetica-Bold")
  .fontSize(11)
  .fillColor(RED)
  .text(
    "Valid Until:",
    metaX,
    y
  );

doc
  .font("Helvetica-Bold")
  .fontSize(11)
  .fillColor(BLACK)
  .text(
    formatDate(
      quotation.validUntil
    ),
    metaX + 78,
    y,
    {
      width: metaWidth - 68,
      align: "left",
    }
  );

y += 8;

  /* BILL TO / FROM */

  y += 23;

  const GAP = 10;

  const BOX_WIDTH =
    (CONTENT_WIDTH - GAP) /
    2;

  const LEFT_BOX = LEFT;

  const RIGHT_BOX =
    LEFT +
    BOX_WIDTH +
    GAP;

  const BOX_Y = y;

  const customerWidth = BOX_WIDTH - 16;
  const customer = quotation.customer || {};
  const companyName = hasValue(customer.company)
    ? safeText(customer.company).trim()
    : "";
  const clientName = hasValue(customer.name)
    ? safeText(customer.name).trim()
    : "";
  const sameCompanyAndClientName =
    companyName &&
    clientName &&
    companyName.replace(/\s+/g, " ").toLowerCase() ===
      clientName.replace(/\s+/g, " ").toLowerCase();
  const customerRows = [];

  if (companyName) {
    customerRows.push({
      text: companyName,
      font: "Helvetica-Bold",
      size: 12,
      minimumHeight: 16,
    });
  } else if (clientName) {
    customerRows.push({
      text: clientName,
      font: "Helvetica-Bold",
      size: 12,
      minimumHeight: 16,
    });
  }
  if (hasValue(customer.address)) {
    customerRows.push({
      text: safeText(customer.address).trim(),
      font: "Helvetica",
      size: 11,
      minimumHeight: 22,
    });
  }
  if (hasValue(customer.gstin)) {
    customerRows.push({
      text: `GSTIN: ${safeText(customer.gstin).trim()}`,
      font: "Helvetica",
      size: 11,
      minimumHeight: 15,
    });
  }
  if (companyName && clientName && !sameCompanyAndClientName) {
    customerRows.push({
      text: clientName,
      font: "Helvetica-Bold",
      size: 12,
      minimumHeight: 16,
    });
  }
  if (hasValue(customer.phone)) {
    customerRows.push({
      text: `Phone: ${safeText(customer.phone).trim()}`,
      font: "Helvetica",
      size: 11,
      minimumHeight: 15,
    });
  }
  if (hasValue(customer.email)) {
    customerRows.push({
      text: `Email: ${safeText(customer.email).trim()}`,
      font: "Helvetica",
      size: 11,
      minimumHeight: 15,
    });
  }
  const fromRows = [
    { text: COMPANY.name, font: "Helvetica-Bold", size: 12, color: RED, minimumHeight: 13 },
    { text: "(Authorized Distributor)", font: "Helvetica", size: 11, color: BLACK, minimumHeight: 20 },
    { text: COMPANY.address, font: "Helvetica", size: 11, color: BLACK, minimumHeight: 30 },
    { text: `Phone: ${COMPANY.phone}`, font: "Helvetica", size: 11, color: BLACK, minimumHeight: 15 },
    { text: `Email: ${COMPANY.email}`, font: "Helvetica", size: 11, color: BLACK, minimumHeight: 15 },
  ];
  const measureRows = (rows) => rows.map((row) => {
    doc.font(row.font).fontSize(row.size);
    return Math.max(
      row.minimumHeight,
      doc.heightOfString(row.text, { width: customerWidth })
    );
  });
  const customerRowHeights = measureRows(customerRows);
  const fromRowHeights = measureRows(fromRows);
  const BOX_HEIGHT = Math.max(
    135,
    29 + customerRowHeights.reduce((sum, height) => sum + height, 0) + 8,
    29 + fromRowHeights.reduce((sum, height) => sum + height, 0) + 8
  );

  drawRoundedBox(doc, LEFT_BOX, BOX_Y, BOX_WIDTH, BOX_HEIGHT);
  drawRoundedBox(doc, RIGHT_BOX, BOX_Y, BOX_WIDTH, BOX_HEIGHT);
  drawSectionHeader(doc, "BILL TO", LEFT_BOX, BOX_Y, BOX_WIDTH);
  drawSectionHeader(doc, "FROM", RIGHT_BOX, BOX_Y, BOX_WIDTH);

  const drawWrappedRows = (rows, heights, x) => {
    let rowY = BOX_Y + 29;
    rows.forEach((row, index) => {
      doc
        .font(row.font)
        .fontSize(row.size)
        .fillColor(row.color || BLACK)
        .text(row.text, x, rowY, {
          width: customerWidth,
        });
      rowY += heights[index];
    });
  };
  drawWrappedRows(customerRows, customerRowHeights, LEFT_BOX + 8);
  drawWrappedRows(fromRows, fromRowHeights, RIGHT_BOX + 8);

  /* INTRO */

  y += BOX_HEIGHT + 15;

  doc
    .font("Helvetica-Bold")
    .fontSize(11)
    .fillColor(BLACK)
    .text(
      "Dear Sir,",
      LEFT,
      y
    );

  y += 10;

  doc.text
  (
    "In reply to your valued inquiry, we are pleased to submit our estimate.",
    LEFT,
    y,
    {
      width:
        CONTENT_WIDTH,
    }
  );
/* ================================
   MACHINE ITEM TABLE
================================ */

y += 25;

const firstItem =
  quotation.items?.[0];

const machineName =
  getMachineName(firstItem);


/* ================================
   SHORT DESCRIPTION ONLY
================================ */

const machineDescription =
  firstItem?.description ||
  firstItem?.product?.description ||
  "";

const shortDescription =
  safeText(machineDescription)
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split(/\bSPECIFICATIONS\b/i)[0]
    .split(/\bINCLUDED\s+WITH\s+MACHINE\b/i)[0]
    .split(/\bADDITIONAL\s+ITEMS\b/i)[0]
    .replace(/\n+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();


/* ================================
   TABLE SETTINGS
================================ */

const TABLE_X =
  LEFT;

const TABLE_WIDTH =
  CONTENT_WIDTH;

const HEADER_HEIGHT =
  24;

const ROW_MIN_HEIGHT =
  48;


/* ================================
   COLUMN WIDTHS
   S.NO. & ITEM REDUCED
================================ */

const SNO_WIDTH =
  45;

const ITEM_WIDTH =
  125;

const TOTAL_WIDTH =
  115;

const DESCRIPTION_WIDTH =
  TABLE_WIDTH -
  SNO_WIDTH -
  ITEM_WIDTH -
  TOTAL_WIDTH;


/* ================================
   DYNAMIC ROW HEIGHT
================================ */

doc
  .font("Helvetica")
  .fontSize(10);

const descriptionTextHeight =
  shortDescription
    ? doc.heightOfString(
        shortDescription,
        {
          width:
            DESCRIPTION_WIDTH - 14,
          lineGap: 1,
        }
      )
    : 20;

const itemNameTextHeight =
  doc.heightOfString(
    safeText(machineName) || " ",
    {
      width: ITEM_WIDTH - 14,
      lineGap: 1,
    }
  );

const ROW_HEIGHT =
  Math.max(
    ROW_MIN_HEIGHT,
    Math.max(descriptionTextHeight, itemNameTextHeight) + 18
  );


/* ================================
   TOTAL ITEM AMOUNT
================================ */

const itemAmount =
  Number(
    firstItem?.amount ??
      (
        Number(
          firstItem?.quantity || 0
        ) *
        Number(
          firstItem?.unitPrice || 0
        )
      )
  );


/* ================================
   PDF INR FORMAT
   Example:
   ₹ 29,00,000.00
================================ */

const formattedItemAmount =
  Number(
    itemAmount || 0
  ).toLocaleString(
    "en-IN",
    {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }
  );


/* ================================
   TABLE HEADER BACKGROUND
================================ */

doc
  .rect(
    TABLE_X,
    y,
    TABLE_WIDTH,
    HEADER_HEIGHT
  )
  .fillColor(RED)
  .fill();


/* ================================
   HEADER - S.NO.
================================ */

doc
  .font("Helvetica-Bold")
  .fontSize(9)
  .fillColor(WHITE)
  .text(
    "S.NO.",
    TABLE_X,
    y + 7,
    {
      width:
        SNO_WIDTH,
      align:
        "center",
    }
  );


/* ================================
   HEADER - ITEM
================================ */

doc
  .font("Helvetica-Bold")
  .fontSize(9)
  .fillColor(WHITE)
  .text(
    "ITEM",
    TABLE_X +
      SNO_WIDTH +
      6,
    y + 7,
    {
      width:
        ITEM_WIDTH - 12,
      align:
        "left",
    }
  );


/* ================================
   HEADER - DESCRIPTION
================================ */

doc
  .font("Helvetica-Bold")
  .fontSize(9)
  .fillColor(WHITE)
  .text(
    "DESCRIPTION",
    TABLE_X +
      SNO_WIDTH +
      ITEM_WIDTH +
      6,
    y + 7,
    {
      width:
        DESCRIPTION_WIDTH - 12,
      align:
        "left",
    }
  );


/* ================================
   HEADER - TOTAL AMOUNT
================================ */

doc
  .font("Helvetica-Bold")
  .fontSize(9)
  .fillColor(WHITE)
  .text(
    "TOTAL AMOUNT",
    TABLE_X +
      SNO_WIDTH +
      ITEM_WIDTH +
      DESCRIPTION_WIDTH,
    y + 7,
    {
      width:
        TOTAL_WIDTH,
      align:
        "center",
    }
  );


/* ================================
   TABLE BODY
================================ */

doc
  .rect(
    TABLE_X,
    y + HEADER_HEIGHT,
    TABLE_WIDTH,
    ROW_HEIGHT
  )
  .fillColor(WHITE)
  .fill();


/* ================================
   OUTER BORDER
================================ */

doc
  .rect(
    TABLE_X,
    y,
    TABLE_WIDTH,
    HEADER_HEIGHT +
      ROW_HEIGHT
  )
  .lineWidth(0.7)
  .strokeColor("#D0D0D0")
  .stroke();


/* ================================
   COLUMN 1 LINE
================================ */

const COL1_X =
  TABLE_X +
  SNO_WIDTH;

doc
  .moveTo(
    COL1_X,
    y
  )
  .lineTo(
    COL1_X,
    y +
      HEADER_HEIGHT +
      ROW_HEIGHT
  )
  .lineWidth(0.7)
  .strokeColor("#D0D0D0")
  .stroke();


/* ================================
   COLUMN 2 LINE
================================ */

const COL2_X =
  TABLE_X +
  SNO_WIDTH +
  ITEM_WIDTH;

doc
  .moveTo(
    COL2_X,
    y
  )
  .lineTo(
    COL2_X,
    y +
      HEADER_HEIGHT +
      ROW_HEIGHT
  )
  .lineWidth(0.7)
  .strokeColor("#D0D0D0")
  .stroke();


/* ================================
   COLUMN 3 LINE
================================ */

const COL3_X =
  TABLE_X +
  SNO_WIDTH +
  ITEM_WIDTH +
  DESCRIPTION_WIDTH;

doc
  .moveTo(
    COL3_X,
    y
  )
  .lineTo(
    COL3_X,
    y +
      HEADER_HEIGHT +
      ROW_HEIGHT
  )
  .lineWidth(0.7)
  .strokeColor("#D0D0D0")
  .stroke();


/* ================================
   HEADER / BODY LINE
================================ */

doc
  .moveTo(
    TABLE_X,
    y + HEADER_HEIGHT
  )
  .lineTo(
    TABLE_X + TABLE_WIDTH,
    y + HEADER_HEIGHT
  )
  .lineWidth(0.7)
  .strokeColor("#D0D0D0")
  .stroke();


/* ================================
   S.NO. VALUE
================================ */

doc
  .font("Helvetica")
  .fontSize(9)
  .fillColor(BLACK)
  .text(
    "1",
    TABLE_X,
    y +
      HEADER_HEIGHT +
      17,
    {
      width:
        SNO_WIDTH,
      align:
        "center",
    }
  );


/* ================================
   ITEM VALUE
================================ */

doc
  .font("Helvetica")
  .fontSize(10)
  .fillColor(BLACK)
  .text(
    safeText(machineName),
    COL1_X + 7,
    y +
      HEADER_HEIGHT +
      14,
    {
      width:
        ITEM_WIDTH - 14,
      lineGap: 1,
    }
  );


/* ================================
   DESCRIPTION VALUE
================================ */

doc
  .font("Helvetica")
  .fontSize(10)
  .fillColor(BLACK)
  .text(
    shortDescription,
    COL2_X + 7,
    y +
      HEADER_HEIGHT +
      14,
    {
      width:
        DESCRIPTION_WIDTH - 14,
      lineGap: 1,
    }
  );


/* ================================
   TOTAL AMOUNT VALUE
================================ */

doc
  .font(RUPEE_FONT)
  .fontSize(12)
  .fillColor(RED)
  .text(
    `₹ ${formattedItemAmount}`,
    COL3_X + 5,
    y +
      HEADER_HEIGHT +
      17,
    {
      width:
        TOTAL_WIDTH - 10,
      align:
        "right",
      ellipsis:
        true,
    }
  );


/* ================================
   MOVE BELOW TABLE
================================ */

y +=
  HEADER_HEIGHT +
  ROW_HEIGHT +
  15;

  /* REMARK */

  y += 0;

  const REMARK_HEIGHT = 28;

  doc
    .roundedRect(
      LEFT,
      y,
      CONTENT_WIDTH,
      REMARK_HEIGHT,
      4
    )
    .fillColor(LIGHT_RED)
    .fill();

  doc
    .font("Helvetica-Bold")
    .fontSize(12)
    .fillColor(BLACK)
    .text(
      "Remark: Order to be placed on ",
      LEFT + 10,
      y + 9,
      {
        continued: true,
      }
    );

  doc
    .font("Helvetica-Bold")
    .fontSize(12)
    .fillColor(RED)
    .text(COMPANY.name);

 /* FOUR INFORMATION BOXES */

y += 45;

const FOOTER_GAP = 15;

const FOOTER_WIDTH =
  (CONTENT_WIDTH -
    FOOTER_GAP * 3) /
  4;

const footerData = [
  {
    title:
      "TIME OF SHIPMENT",
    text: safeText(quotation.timeOfShipment),
  },
  {
    title:
      "TERMS OF PAYMENT",
    text: safeText(quotation.termsOfPayment),
  },
  {
    title:
      "PACKING CHARGE",
    text:
      "Include (Standard Packing as per Industry practice).",
  },
  {
    title:
      "ESTIMATE EXPIRY",
    text:
      "15 Days from the date of this estimate",
  },
];

const FOOTER_HEIGHT = Math.max(
  60,
  ...footerData.map((info) => {
    doc.font("Helvetica").fontSize(8);
    return 26 + doc.heightOfString(info.text || " ", {
      width: FOOTER_WIDTH - 12,
    });
  })
);

footerData.forEach(
  (info, index) => {
    const fx =
      LEFT +
      index *
        (FOOTER_WIDTH +
          FOOTER_GAP);

    doc
      .roundedRect(
        fx,
        y,
        FOOTER_WIDTH,
        FOOTER_HEIGHT,
        4
      )
      .lineWidth(1)
      .strokeColor(RED)
      .stroke();

    doc
      .font("Helvetica-Bold")
      .fontSize(10)
      .fillColor(RED)
      .text(
        info.title,
        fx + 5,
        y + 8,
        {
          width:
            FOOTER_WIDTH - 10,
          align: "center",
        }
      );

    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(BLACK)
      .text(
        info.text,
        fx + 6,
        y + 21,
        {
          width:
            FOOTER_WIDTH - 12,
          height:
            FOOTER_HEIGHT - 24,
          align: "center",
        }
      );
  }
);

  /* FAITHFULLY + NOTE */

  /* FAITHFULLY + NOTE */

y += FOOTER_HEIGHT + 20;

const footerStartY = y;

/* =========================
   YOUR FAITHFULLY
========================= */

doc
  .font("Helvetica")
  .fontSize(12)
  .fillColor(BLACK)
  .text(
    "Your Faithfully,",
    LEFT,
    y
  );

y += 15;

doc
  .font("Helvetica-Bold")
  .fontSize(12)
  .fillColor(RED)
  .text(
    COMPANY.name,
    LEFT,
    y
  );

y += 15;

doc
  .font("Helvetica-Bold")
  .fontSize(12)
  .fillColor(BLACK)
  .text(
    quotation.salespersonName ?? DEFAULT_SALESPERSON_NAME,
    LEFT,
    y
  );

y += 15;

doc
  .font("Helvetica")
  .fontSize(12)
  .fillColor(BLACK)
  .text(
    `Mob: ${quotation.salespersonMobile ?? DEFAULT_SALESPERSON_MOBILE}`,
    LEFT,
    y
  );

y += 15;

doc
  .font("Helvetica")
  .fontSize(12)
  .fillColor(BLACK)
  .text(
    `Email: ${COMPANY.email}`,
    LEFT,
    y
  );

y += 15;

doc
  .font("Helvetica")
  .fontSize(12)
  .fillColor(BLACK)
  .text(
    `Website: ${COMPANY.website}`,
    LEFT,
    y
  );


/* =========================
   NOTE
========================= */

const NOTE_X = LEFT + 300;

doc
  .font("Helvetica-Bold")
  .fontSize(12)
  .fillColor(RED)
  .text(
    "NOTE",
    NOTE_X,
    footerStartY
  );

doc
  .font("Helvetica")
  .fontSize(11)
  .fillColor(BLACK)
  .text(
    "Taxes are as applicable.",
    NOTE_X,
    footerStartY + 14,
    {
      width: 210,
    }
  );

doc
  .font("Helvetica-Bold")
  .fontSize(11)
  .fillColor(BLACK)
  .text(
    "Presently: Extra GST 18% is applicable\nFreight & Insurance Extra",
    NOTE_X,
    footerStartY + 29,
    {
      width: 210,
    }
  );


// Bank details 

/*
 * Calculate where the upper section ends
 */
const bankContentEnd = Math.max(
  footerStartY + 55,
  y + 2
);


/* =========================
   BANK BOX SETTINGS
========================= */

const BANK_GAP = 28;

const BANK_HEIGHT = 66;

const BANK_LABEL_WIDTH = 82;


/* =========================
   BANK POSITION
========================= */

const bankY = Math.min(
  bankContentEnd + BANK_GAP,
  pageHeight -
    BANK_HEIGHT -
    18
);


/* =========================
   OUTER BANK BOX
========================= */

/*
 * White background with
 * rounded outer corners
 */
doc
  .roundedRect(
    LEFT,
    bankY,
    CONTENT_WIDTH,
    BANK_HEIGHT,
    5
  )
  .fillColor(WHITE)
  .fill();


/* =========================
   RED BANK LABEL
========================= */

/*
 * Rounded red block
 */
doc
  .roundedRect(
    LEFT,
    bankY,
    BANK_LABEL_WIDTH,
    BANK_HEIGHT,
    5
  )
  .fillColor(RED)
  .fill();


/*
 * Make right side of red block
 * completely straight.
 *
 * This removes the unwanted
 * right-side rounded corner.
 */
doc
  .rect(
    LEFT +
      BANK_LABEL_WIDTH -
      5,
    bankY,
    5,
    BANK_HEIGHT
  )
  .fillColor(RED)
  .fill();


/* =========================
   FINAL OUTER BORDER
========================= */

doc
  .roundedRect(
    LEFT,
    bankY,
    CONTENT_WIDTH,
    BANK_HEIGHT,
    5
  )
  .lineWidth(0.8)
  .strokeColor(RED)
  .stroke();


/* =========================
   BANK LABEL TEXT
========================= */

doc
  .font("Helvetica-Bold")
  .fontSize(12)
  .fillColor(WHITE)
  .text(
    "BANK\nDETAILS",
    LEFT + 8,
    bankY + 20,
    {
      width:
        BANK_LABEL_WIDTH - 16,

      align:
        "center",

      lineGap: 2,
    }
  );


/* =========================
   BANK CONTENT POSITION
========================= */

const BANK_X =
  LEFT +
  BANK_LABEL_WIDTH +
  18;

const BANK_CONTENT_WIDTH =
  CONTENT_WIDTH -
  BANK_LABEL_WIDTH -
  28;


/* =========================
   OUR BANK DETAILS
========================= */

doc
  .font("Helvetica-Bold")
  .fontSize(12)
  .fillColor(RED)
  .text(
    "OUR BANK DETAILS",
    BANK_X,
    bankY + 8,
    {
      width:
        BANK_CONTENT_WIDTH,
    }
  );


/* =========================
   ACCOUNT DETAILS
========================= */

doc
  .font("Helvetica")
  .fontSize(11)
  .fillColor(BLACK)
  .text(
    `${COMPANY.bank.name} | Account No. - ${COMPANY.bank.account}`,
    BANK_X,
    bankY + 25,
    {
      width:
        BANK_CONTENT_WIDTH,

      lineGap: 1,
    }
  );


/* =========================
   IFSC CODE
========================= */

doc
  .font("Helvetica")
  .fontSize(11)
  .fillColor(BLACK)
  .text(
    `IFSC Code - ${COMPANY.bank.ifsc}`,
    BANK_X,
    bankY + 39,
    {
      width:
        BANK_CONTENT_WIDTH,
    }
  );


/* =========================
   BRANCH
========================= */

doc
  .font("Helvetica")
  .fontSize(11)
  .fillColor(BLACK)
  .text(
    `Branch - ${COMPANY.bank.branch}`,
    BANK_X,
    bankY + 51,
    {
      width:
        BANK_CONTENT_WIDTH,
    }
  );

  /* =========================
   BARCODE IMAGE - RIGHT SIDE
========================= */

const barcodeImagePath = path.resolve(
  process.cwd(),
  "src",
  "assets",
  "barcode.jpeg"
);

if (fs.existsSync(barcodeImagePath)) {
  try {
    const BARCODE_WIDTH = 125;
    const BARCODE_HEIGHT = 60;

    const BARCODE_X =
      LEFT +
      CONTENT_WIDTH -
      BARCODE_WIDTH -
      12;

    const BARCODE_Y =
      bankY +
      (BANK_HEIGHT - BARCODE_HEIGHT) / 2;

    doc.image(
      barcodeImagePath,
      BARCODE_X,
      BARCODE_Y,
      {
        fit: [
          BARCODE_WIDTH,
          BARCODE_HEIGHT,
        ],
        align: "center",
        valign: "center",
      }
    );
  } catch (error) {
    console.error(
      "Barcode image render error:",
      error.message
    );
  }
}

/* =========================
   BOTTOM RED LINE
========================= */

drawBottomRedLine(
  doc,
  pageWidth,
  pageHeight
);
/* =========================
   BOTTOM RED LINE
========================= */

drawBottomRedLine(
  doc,
  pageWidth,
  pageHeight
);
}

/* =========================================================
   PRODUCT DETAILS PAGE
========================================================= */

async function drawProductDetailsPage(
  doc,
  item,
  pageWidth,
  pageHeight,
  additionalItems = []
) {
  const LEFT = 32;
  const RIGHT = 32;

  const CONTENT_WIDTH =
    pageWidth - LEFT - RIGHT;

  const PAGE_BOTTOM =
    pageHeight - 30;

  /* =========================================================
     PAGE 2
     PRODUCT DETAILS
  ========================================================= */

  doc.addPage({
    size: "A4",
    margin: 0,
  });

  drawTopRedLine(
    doc,
    pageWidth
  );

  let y = 22;

  const productName =
    getMachineName(item);

  const model =
    getMachineModel(item);


  /* =========================================================
     INTERNAL HELPERS - TECHNICAL CONTENT
  ========================================================= */

  const parseTechnicalContent = (
    content
  ) => {

    if (
      content === null ||
      content === undefined
    ) {
      return {};
    }

    if (
      typeof content === "object"
    ) {
      return content;
    }

    if (
      typeof content === "string"
    ) {
      try {
        return JSON.parse(
          content
        );
      } catch {
        return {
          html: content,
        };
      }
    }

    return {};
  };


  /* =========================================================
     HTML ENTITY DECODER
  ========================================================= */

  const decodeHtmlEntities = (
    value
  ) => {

    if (
      value === null ||
      value === undefined
    ) {
      return "";
    }

    return String(value)
      .replace(
        /&nbsp;/gi,
        " "
      )
      .replace(
        /&amp;/gi,
        "&"
      )
      .replace(
        /&lt;/gi,
        "<"
      )
      .replace(
        /&gt;/gi,
        ">"
      )
      .replace(
        /&quot;/gi,
        '"'
      )
      .replace(
        /&#39;/gi,
        "'"
      )
      .replace(
        /&#x27;/gi,
        "'"
      )
      .replace(
        /&#x2F;/gi,
        "/"
      );
  };


  /* =========================================================
     HTML -> PLAIN TEXT
     
     KEEPING THIS ONLY FOR:
     - headings
     - table cells
     - fallback text
  ========================================================= */

  const htmlToPlainText = (
    html
  ) => {

    if (
      html === null ||
      html === undefined
    ) {
      return "";
    }

    let text =
      String(html);


    text = text
      .replace(
        /<br\s*\/?>/gi,
        "\n"
      )
      .replace(
        /<\/p>/gi,
        "\n\n"
      )
      .replace(
        /<\/div>/gi,
        "\n"
      )
      .replace(
        /<\/h[1-6]>/gi,
        "\n"
      );


    text = text.replace(
      /<li[^>]*>/gi,
      "• "
    );

    text = text.replace(
      /<\/li>/gi,
      "\n"
    );


    text = text.replace(
      /<\/td>\s*<td[^>]*>/gi,
      "    "
    );

    text = text.replace(
      /<\/th>\s*<th[^>]*>/gi,
      "    "
    );

    text = text.replace(
      /<\/tr>/gi,
      "\n"
    );


    text = text.replace(
      /<[^>]+>/g,
      ""
    );


    text =
      decodeHtmlEntities(
        text
      );


    return text
      .replace(
        /\n{3,}/g,
        "\n\n"
      )
      .trim();
  };


  /* =========================================================
     RICH TEXT HTML PARSER
     
     SUPPORTED:
     - <strong>
     - <b>
     - <em>
     - <i>
     - <u>
     - <p>
     - <div>
     - <br>
     - <ul>
     - <ol>
     - <li>
     - <h1> ... <h6>
     - <span style="">
  ========================================================= */

  const normalizeColorForPdf = (input) => {
    if (!input) return null;
    const str = String(input).trim().toLowerCase();
    if (!str || str === "initial" || str === "inherit") return null;

    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(str)) {
      return str;
    }

    const rgbMatch = str.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (rgbMatch) {
      const r = Math.min(255, parseInt(rgbMatch[1], 10));
      const g = Math.min(255, parseInt(rgbMatch[2], 10));
      const b = Math.min(255, parseInt(rgbMatch[3], 10));
      return [r, g, b];
    }

    const namedColors = {
      black: "#000000",
      white: "#ffffff",
      gray: "#6b7280",
      grey: "#6b7280",
      red: "#dc2626",
      blue: "#2563eb",
      green: "#16a34a",
      yellow: "#ca8a04",
      orange: "#ea580c",
      purple: "#9333ea",
      navy: "#1e3a8a",
      teal: "#0d9488",
      brown: "#78350f",
    };
    if (namedColors[str]) {
      return namedColors[str];
    }

    if (/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(str)) {
      return `#${str}`;
    }

    return null;
  };

  const normalizeFontFamilyForPdf = (input) => {
    if (!input) return null;
    const str = String(input).trim().toLowerCase();
    if (str.includes("courier") || str.includes("mono")) {
      return "Courier";
    }
    if (str.includes("helvetica") || str.includes("arial") || str.includes("sans")) {
      return "Helvetica";
    }
    if (str.includes("times") || str.includes("serif")) {
      return "Times-Roman";
    }
    return null;
  };

  const htmlToRichRuns = (
    html
  ) => {

    if (
      html === null ||
      html === undefined
    ) {
      return [];
    }


    const source = String(html).replace(
      /<p\b[^>]*>(?:\s|&nbsp;|&#160;|<br\b[^>]*\/?>)*<\/p\s*>/gi,
      ""
    );


    const runs = [];


    let state = {
      bold: false,
      italic: false,
      underline: false,
      headingSize: 0,
      listIndent: 0,
      listItemId: null,
      color: null,
      fontFamily: null,
    };


    const stateStack = [];


    let listDepth = 0;
    const listTypes = [];
    let listItemSequence = 0;
    let pendingListItemPrefix = false;


    const addRun = (
      text,
      customState = null
    ) => {

      if (
        text === null ||
        text === undefined
      ) {
        return;
      }


      const decoded =
        decodeHtmlEntities(
          text
        );


      if (
        decoded === ""
      ) {
        return;
      }


      runs.push({
        text: decoded,
        bold:
          customState?.bold ??
          state.bold,

        italic:
          customState?.italic ??
          state.italic,

        underline:
          customState?.underline ??
          state.underline,

        headingSize:
          customState?.headingSize ??
          state.headingSize ??
          0,

        listIndent:
          customState?.listIndent ??
          state.listIndent ??
          0,
        listItemId:
          customState?.listItemId ??
          state.listItemId ??
          null,
        listMarker:
          customState?.listMarker ??
          false,
        color:
          customState?.color ??
          state.color ??
          null,
        fontFamily:
          customState?.fontFamily ??
          state.fontFamily ??
          null,
      });
    };


    const addNewLine = (
      count = 1
    ) => {

      runs.push({
        text:
          "\n".repeat(
            count
          ),

        bold:
          state.bold,

        italic:
          state.italic,

        underline:
          state.underline,

        headingSize:
          state.headingSize,

        listIndent:
          state.listIndent,
        listItemId:
          state.listItemId,
        color:
          state.color,
        fontFamily:
          state.fontFamily,
      });
    };

    const endBlock = () => {
      const lastRun = runs[runs.length - 1];

      if (
        lastRun &&
        !lastRun.text.endsWith("\n")
      ) {
        addNewLine(1);
      }
    };


    const tokens =
      source.split(
        /(<[^>]+>|[^<]+)/g
      );


    for (
      let index = 0;
      index < tokens.length;
      index++
    ) {

      const token =
        tokens[index];


      if (
        !token
      ) {
        continue;
      }


      /* =====================================================
         TEXT
      ===================================================== */

      if (
        !token.startsWith("<")
      ) {

        let text = token;
        if (pendingListItemPrefix && text.trim()) {
          text = text.replace(
            /^\s*(?:(?:\d+|[a-zA-Z])[.)]|[•●▪‣*-])\s+/,
            ""
          );
          pendingListItemPrefix = false;
        }

        addRun(text);

        continue;
      }


      const tagMatch =
        token.match(
          /^<\s*(\/?)\s*([a-zA-Z0-9]+)([^>]*)>/i
        );


      if (
        !tagMatch
      ) {
        continue;
      }


      const isClosing =
        !!tagMatch[1];


      const tagName =
        String(
          tagMatch[2]
        )
          .toLowerCase();


      const attributes =
        tagMatch[3] ||
        "";


      /* =====================================================
         SELF CLOSING / BR
      ===================================================== */

      if (
        tagName === "br"
      ) {

        addNewLine(1);

        continue;
      }


      /* =====================================================
         CLOSING TAG
      ===================================================== */

      if (
        isClosing
      ) {

        if (
          tagName === "p"
        ) {

          endBlock();

        } else if (
          tagName === "div"
        ) {

          endBlock();

        } else if (
          /^h[1-6]$/.test(
            tagName
          )
        ) {

          endBlock();

        } else if (
          tagName === "li"
        ) {

          endBlock();

        } else if (
          tagName === "ol"
        ) {
          listTypes.pop();
          listDepth = Math.max(0, listDepth - 1);
        } else if (
          tagName === "ul"
        ) {
          listTypes.pop();
          listDepth = Math.max(0, listDepth - 1);
        }


        const previousState =
          stateStack.pop();


        if (
          previousState
        ) {
          state =
            previousState;
        }


        continue;
      }


      /* =====================================================
         BLOCK TAGS
      ===================================================== */

      if (
        tagName === "p" ||
        tagName === "div"
      ) {

        /*
         * Avoid unwanted blank line
         * at very beginning.
         */

        if (
          runs.length > 0
        ) {

          const lastRun =
            runs[
              runs.length - 1
            ];

          if (
            !pendingListItemPrefix &&
            lastRun &&
            !lastRun.text.endsWith(
              "\n"
            )
          ) {
            addNewLine(1);
          }
        }


        stateStack.push({
          ...state,
        });

        const styleMatch =
          attributes.match(
            /style\s*=\s*["']([^"']*)["']/i
          );

        if (styleMatch) {
          const style = styleMatch[1].toLowerCase();
          const colorMatch = style.match(/\bcolor\s*:\s*([^;]+)/i);
          if (colorMatch) {
            const parsedColor = normalizeColorForPdf(colorMatch[1]);
            if (parsedColor) {
              state.color = parsedColor;
            }
          }
          const fontMatch = style.match(/\bfont-family\s*:\s*([^;]+)/i);
          if (fontMatch) {
            const parsedFont = normalizeFontFamilyForPdf(fontMatch[1]);
            if (parsedFont) {
              state.fontFamily = parsedFont;
            }
          }
        }

        continue;
      }


      /* =====================================================
         HEADINGS
      ===================================================== */

      if (
        /^h[1-6]$/.test(
          tagName
        )
      ) {

        if (
          runs.length > 0
        ) {

          const lastRun =
            runs[
              runs.length - 1
            ];

          if (
            lastRun &&
            !lastRun.text.endsWith(
              "\n"
            )
          ) {
            addNewLine(1);
          }
        }


        stateStack.push({
          ...state,
        });


        state = {
          ...state,
          bold: true,
          headingSize:
            tagName === "h1"
              ? 11.5
              : tagName === "h2"
                ? 11
                : tagName === "h3"
                  ? 10.5
                  : 9.5,
        };


        continue;
      }


      /* =====================================================
         LIST
      ===================================================== */

      if (
        tagName === "ul"
      ) {

        listDepth++;
        listTypes.push({
          type: "ul",
        });

        stateStack.push({
          ...state,
        });

        continue;
      }


      if (
        tagName === "ol"
      ) {

        listDepth++;
        const startMatch = attributes.match(
          /\bstart\s*=\s*["']?(-?\d+)/i
        );
        listTypes.push({
          type: "ol",
          counter: startMatch ? Number(startMatch[1]) - 1 : 0,
        });


        stateStack.push({
          ...state,
        });

        continue;
      }


      /* =====================================================
         LIST ITEM
      ===================================================== */

      if (
        tagName === "li"
      ) {

        stateStack.push({
          ...state,
        });

        listItemSequence++;
        const list = listTypes[listTypes.length - 1];
        const valueMatch = attributes.match(
          /\bvalue\s*=\s*["']?(-?\d+)/i
        );
        let markerText = "• ";
        if (list?.type === "ol") {
          list.counter = valueMatch
            ? Number(valueMatch[1])
            : list.counter + 1;
          markerText = `${list.counter}. `;
        }

        state = {
          ...state,
          listIndent: Math.max(1, listDepth),
          listItemId: listItemSequence,
        };

        pendingListItemPrefix = true;
        addRun(markerText, {
          ...state,
          listMarker: true,
        });


        continue;
      }


      /* =====================================================
         BOLD
      ===================================================== */

      if (
        tagName === "strong" ||
        tagName === "b"
      ) {

        stateStack.push({
          ...state,
        });


        state = {
          ...state,
          bold: true,
        };


        continue;
      }


      /* =====================================================
         ITALIC
      ===================================================== */

      if (
        tagName === "em" ||
        tagName === "i"
      ) {

        stateStack.push({
          ...state,
        });


        state = {
          ...state,
          italic: true,
        };


        continue;
      }


      /* =====================================================
         UNDERLINE
      ===================================================== */

      if (
        tagName === "u"
      ) {

        stateStack.push({
          ...state,
        });


        state = {
          ...state,
          underline: true,
        };


        continue;
      }


      /* =====================================================
         SPAN STYLE
      ===================================================== */

      if (
        tagName === "span"
      ) {

        stateStack.push({
          ...state,
        });


        const styleMatch =
          attributes.match(
            /style\s*=\s*["']([^"']*)["']/i
          );


        if (
          styleMatch
        ) {

          const style =
            styleMatch[1]
              .toLowerCase();


          if (
            /font-weight\s*:\s*(bold|[6-9]00)/i.test(
              style
            )
          ) {

            state.bold = true;
          }


          if (
            /font-style\s*:\s*italic/i.test(
              style
            )
          ) {

            state.italic = true;
          }


          if (
            /text-decoration\s*:\s*[^;]*underline/i.test(
              style
            )
          ) {

            state.underline = true;
          }

          const colorMatch = style.match(/\bcolor\s*:\s*([^;]+)/i);
          if (colorMatch) {
            const parsedColor = normalizeColorForPdf(colorMatch[1]);
            if (parsedColor) {
              state.color = parsedColor;
            }
          }

          const fontMatch = style.match(/\bfont-family\s*:\s*([^;]+)/i);
          if (fontMatch) {
            const parsedFont = normalizeFontFamilyForPdf(fontMatch[1]);
            if (parsedFont) {
              state.fontFamily = parsedFont;
            }
          }
        }


        continue;
      }


      /* =====================================================
         FONT TAG
      ===================================================== */

      if (
        tagName === "font"
      ) {

        stateStack.push({
          ...state,
        });

        const colorAttr = attributes.match(/\bcolor\s*=\s*["']?([^"'\s>]+)/i);
        if (colorAttr) {
          const parsedColor = normalizeColorForPdf(colorAttr[1]);
          if (parsedColor) {
            state.color = parsedColor;
          }
        }

        const faceAttr = attributes.match(/\bface\s*=\s*["']?([^"'>]+)/i);
        if (faceAttr) {
          const parsedFont = normalizeFontFamilyForPdf(faceAttr[1]);
          if (parsedFont) {
            state.fontFamily = parsedFont;
          }
        }

        const styleMatch =
          attributes.match(
            /style\s*=\s*["']([^"']*)["']/i
          );

        if (styleMatch) {
          const style = styleMatch[1].toLowerCase();
          const colorMatch = style.match(/\bcolor\s*:\s*([^;]+)/i);
          if (colorMatch) {
            const parsedColor = normalizeColorForPdf(colorMatch[1]);
            if (parsedColor) {
              state.color = parsedColor;
            }
          }
          const fontMatch = style.match(/\bfont-family\s*:\s*([^;]+)/i);
          if (fontMatch) {
            const parsedFont = normalizeFontFamilyForPdf(fontMatch[1]);
            if (parsedFont) {
              state.fontFamily = parsedFont;
            }
          }
        }

        continue;
      }


      /* =====================================================
         UNKNOWN INLINE TAG
      ===================================================== */

      stateStack.push({
        ...state,
      });
    }


    /*
     * Merge adjacent runs having
     * exactly the same formatting.
     */

    const mergedRuns = [];


    for (
      const run of runs
    ) {

      if (
        !run ||
        run.text === ""
      ) {
        continue;
      }


      const previous =
        mergedRuns[
          mergedRuns.length - 1
        ];


      if (
        previous &&
        previous.bold ===
          run.bold &&
        previous.italic ===
          run.italic &&
        previous.underline ===
          run.underline &&
        previous.headingSize ===
          run.headingSize &&
        previous.listIndent ===
          run.listIndent &&
        previous.listItemId ===
          run.listItemId &&
        previous.listMarker ===
          run.listMarker &&
        previous.color ===
          run.color &&
        previous.fontFamily ===
          run.fontFamily
      ) {

        previous.text +=
          run.text;

      } else {

        mergedRuns.push({
          ...run,
        });
      }
    }


    return mergedRuns;
  };


  /* =========================================================
     RICH TEXT FONT
  ========================================================= */

  const getRichFont = (
    run
  ) => {

    const bold =
      !!run?.bold;

    const italic =
      !!run?.italic;

    const family = run?.fontFamily || "Helvetica";

    if (family === "Courier") {
      if (bold && italic) return "Courier-BoldOblique";
      if (bold) return "Courier-Bold";
      if (italic) return "Courier-Oblique";
      return "Courier";
    }

    if (family === "Times-Roman") {
      if (bold && italic) return "Times-BoldItalic";
      if (bold) return "Times-Bold";
      if (italic) return "Times-Italic";
      return "Times-Roman";
    }

    if (
      bold &&
      italic
    ) {
      return "Helvetica-BoldOblique";
    }


    if (
      bold
    ) {
      return "Helvetica-Bold";
    }


    if (
      italic
    ) {
      return "Helvetica-Oblique";
    }


    return "Helvetica";
  };


  /* =========================================================
     RICH TEXT LINE WIDTH
  ========================================================= */

  const getRichLineWidth = (
    doc,
    line,
    fontSize
  ) => {

    let width = 0;


    for (
      const run of line
    ) {

      if (
        !run?.text
      ) {
        continue;
      }


      doc
        .font(
          getRichFont(
            run
          )
        )
        .fontSize(
          run.headingSize || fontSize
        );


      width +=
        doc.widthOfString(
          run.text
        );
    }


    return width;
  };


  /* =========================================================
     WRAP RICH TEXT
  ========================================================= */

  const wrapRichRuns = (
  doc,
  runs,
  width,
  fontSize
) => {

    const lines = [];

    let currentLine = [];
  const listMarkerWidths = new Map();

  const getLineIndent = (run) => {
    const itemId =
      currentLine.find((lineRun) => lineRun.listItemId)?.listItemId ||
      run?.listItemId;
    const baseIndent =
      (currentLine[0]?.listIndent ??
        run?.listIndent ??
        0) * 12;
    const markerWidth =
      itemId === null || itemId === undefined
        ? 0
        : listMarkerWidths.get(itemId) || 0;
    const hasMarker = currentLine.some(
      (lineRun) => lineRun.listMarker
    );

    return baseIndent + (markerWidth && !hasMarker ? markerWidth : 0);
  };


  const pushLine = () => {
    const itemRun = currentLine.find(
      (run) => run.listItemId !== null && run.listItemId !== undefined
    );
    const markerRun = currentLine.find(
      (run) => run.listMarker
    );

    if (markerRun && itemRun) {
      listMarkerWidths.set(
        itemRun.listItemId,
        getRichLineWidth(doc, [markerRun], fontSize)
      );
    }
    currentLine.indent = getLineIndent(itemRun);

    lines.push(
      currentLine
      );

      currentLine = [];
    };


    const addWord = (
      word,
      run
    ) => {

      if (
        !word
      ) {
        return;
      }


      const testLine = [
        ...currentLine,
        {
          ...run,
          text:
            word,
        },
      ];


      const testWidth =
        getRichLineWidth(
          doc,
          testLine,
          fontSize
        );
      const indent = getLineIndent(run);


      /*
       * If word fits, add it.
       */

      if (testWidth + indent <= width) {

        currentLine.push({
          ...run,
          text:
            word,
        });

        return;
      }


      /*
       * Word doesn't fit.
       * Start next line.
       */

      if (currentLine.length > 0) {
        pushLine();
      }


      /*
       * If even a single word is
       * larger than the content width,
       * break it character by character.
       */

      const singleWordWidth =
        getRichLineWidth(
          doc,
          [
            {
              ...run,
              text:
                word,
            },
          ],
          fontSize
        );

      const nextLineIndent = getLineIndent(run);
      if (singleWordWidth + nextLineIndent <= width) {

        currentLine.push({
          ...run,
          text:
            word,
        });

        return;
      }


      let partial = "";


      for (
        const character of
          word
      ) {

        const candidate =
          partial +
          character;


        const candidateWidth =
          getRichLineWidth(
            doc,
            [
              {
                ...run,
                text:
                  candidate,
              },
            ],
            fontSize
          );
        const candidateIndent =
            getLineIndent(run);


        if (
          partial &&
          candidateWidth + candidateIndent >
            width
        ) {

          currentLine.push({
            ...run,
            text:
              partial,
          });


          pushLine();


          partial =
            character;

        } else {

          partial =
            candidate;
        }
      }


      if (
        partial
      ) {

        currentLine.push({
          ...run,
          text:
            partial,
        });
      }
    };


    for (
      const run of runs
    ) {

      if (
        !run ||
        !run.text
      ) {
        continue;
      }


      /*
       * Normalize CRLF.
       */

      const normalizedText =
        run.text
          .replace(
            /\r\n/g,
            "\n"
          )
          .replace(
            /\r/g,
            "\n"
          );


      /*
       * Split while preserving
       * whitespace and new lines.
       */

      const parts =
        normalizedText.split(
          /(\n|\s+)/g
        );


      for (
        const part of parts
      ) {

        if (
          part === ""
        ) {
          continue;
        }


        /*
         * Explicit line break.
         */

        if (
          part === "\n"
        ) {

          pushLine();

          continue;
        }


        /*
         * Spaces.
         */

        if (
          /^\s+$/.test(
            part
          )
        ) {

          /*
           * Don't start a line with
           * unnecessary spaces.
           */

          if (
            currentLine.length === 0
          ) {
            continue;
          }


          /*
           * Keep a single normal space.
           */

          const last =
            currentLine[
              currentLine.length - 1
            ];


          if (
            last &&
            !last.text.endsWith(
              " "
            )
          ) {

            last.text +=
              " ";
          }


          continue;
        }


        addWord(
          part,
          run
        );
      }
    }


    if (
      currentLine.length > 0
    ) {

      pushLine();
    }


    /*
     * Remove useless empty lines
     * at very beginning/end.
     */

    while (
      lines.length > 0 &&
      lines[0].length === 0
    ) {

      lines.shift();
    }


    while (
      lines.length > 0 &&
      lines[
        lines.length - 1
      ].length === 0
    ) {

      lines.pop();
    }


    return lines;
  };


  /* =========================================================
     TECHNICAL BLOCKS
  ========================================================= */

  const getTechnicalBlocks =
    () => {

      let blocks =
        item?.technicalContentBlocks;


      if (
        !Array.isArray(
          blocks
        )
      ) {
        return [];
      }


      return blocks
        .filter(Boolean)
        .sort(
          (a, b) =>
            Number(
              a?.sortOrder ?? 0
            ) -
            Number(
              b?.sortOrder ?? 0
            )
        );
    };


  const technicalBlocks =
    getTechnicalBlocks();

  const TECHNICAL_BLOCK_GAP = 12;


  /* =========================================================
     TECHNICAL PAGE SPACE CHECK
  ========================================================= */

  const startTechnicalContinuationPage =
    () => {
      doc.addPage({
        size: "A4",
        margin: 0,
      });

      drawTopRedLine(
        doc,
        pageWidth
      );

      y = 28;

      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor(RED)
        .text(
          "",
          LEFT,
          y,
          {
            width: CONTENT_WIDTH,
            align: "center",
          }
        );

      y += 22;
    };

  const ensureTechnicalSpace =
    (
      requiredHeight = 80
    ) => {

      if (
        y +
          requiredHeight >
        PAGE_BOTTOM
      ) {
        startTechnicalContinuationPage();
        return true;
      }

      return false;
    };


  /* =========================================================
     TECHNICAL BLOCK HEADING
  ========================================================= */

  const drawTechnicalTitle =
    (
      title,
      color = RED
    ) => {

      if (
        !hasValue(title)
      ) {
        return;
      }


      ensureTechnicalSpace(65);


      doc
        .font(
          "Helvetica-Bold"
        )
        .fontSize(11)
        .fillColor(color)
        .text(
          safeText(title),
          LEFT,
          y,
          {
            width:
              CONTENT_WIDTH,
          }
        );


      y += 16;
    };


  /* =========================================================
     TECHNICAL RICH TEXT BLOCK
     
     THIS IS THE MAIN FIX
  ========================================================= */

  const drawTechnicalText =
    (
      text,
      options = {}
    ) => {

      if (
        text === null ||
        text === undefined
      ) {
        return;
      }


      const source =
        String(text);


      if (
        !hasValue(
          htmlToPlainText(
            source
          )
        )
      ) {
        return;
      }


      const fontSize =
        options.fontSize ||
        9.5;


      const lineGap =
        options.lineGap ??
        1.5;


      const padding =
        options.padding ??
        4;


      const availableWidth =
        CONTENT_WIDTH -
        padding * 2;


      /*
       * IMPORTANT:
       * Parse HTML into formatted runs.
       */

      let runs =
        htmlToRichRuns(
          source
        );


      /*
       * If no HTML formatting exists,
       * create normal text run.
       */

      if (
        !Array.isArray(runs) ||
        runs.length === 0
      ) {
        runs = [
          {
            text:
              htmlToPlainText(
                source
              ),

            bold:
              !!options.bold,

            italic:
              false,

            underline:
              false,
          },
        ];
      }


      /*
       * options.bold should only apply
       * when explicitly requested.
       */

      if (
        options.bold
      ) {

        runs =
          runs.map(
            (run) => ({
              ...run,
              bold:
                true,
            })
          );
      }


      /*
       * Wrap formatted text.
       */

      const lines =
  wrapRichRuns(
    doc,
    runs,
    availableWidth,
    fontSize
  );


      if (
        lines.length === 0
      ) {
        return;
      }


      const lineHeight =
        fontSize +
        lineGap +
        2;


      let firstLine = 0;

      while (firstLine < lines.length) {
        const availableHeight =
          PAGE_BOTTOM - y;

        const maxLines = Math.floor(
          (availableHeight - padding * 2) /
            lineHeight
        );

        if (
          maxLines < 1 ||
          lineHeight + padding * 2 > availableHeight
        ) {
          startTechnicalContinuationPage();
          continue;
        }

        const lineCount = Math.min(
          maxLines,
          lines.length - firstLine
        );

        const segmentHeight =
          lineCount * lineHeight + padding * 2;

        doc
          .roundedRect(
            LEFT,
            y,
            CONTENT_WIDTH,
            segmentHeight,
            5
          )
          .fillColor(WHITE)
          .fill();

        doc
          .roundedRect(
            LEFT,
            y,
            CONTENT_WIDTH,
            segmentHeight,
            5
          )
          .lineWidth(0.55)
          .strokeColor(BORDER)
          .stroke();

        let textY = y + padding;

        for (
          const line of lines.slice(
            firstLine,
            firstLine + lineCount
          )
        ) {
          let textX =
            LEFT +
            padding +
            (line?.indent ??
              (line?.[0]?.listIndent || 0) * 12);

          for (const run of line || []) {
            if (!run?.text) {
              continue;
            }

            const runColor = run.color || BLACK;

            doc
              .font(getRichFont(run))
              .fontSize(run.headingSize || fontSize)
              .fillColor(runColor);

            const runWidth =
              doc.widthOfString(run.text);

            doc.text(
              run.text,
              textX,
              textY,
              {
                lineBreak: false,
              }
            );

            if (run.underline) {
              doc
                .moveTo(
                  textX,
                  textY + (run.headingSize || fontSize) + 1
                )
                .lineTo(
                  textX + runWidth,
                  textY + (run.headingSize || fontSize) + 1
                )
                .lineWidth(0.5)
                .strokeColor(runColor)
                .stroke();
            }

            textX += runWidth;
          }

          textY += lineHeight;
        }

        firstLine += lineCount;
        y += segmentHeight + TECHNICAL_BLOCK_GAP;

        if (firstLine < lines.length) {
          startTechnicalContinuationPage();
        }
      }
    };


  /* =========================================================
     TECHNICAL TABLE BLOCK
  ========================================================= */

  const drawTechnicalTable =
    (
      rows,
      title
    ) => {

      if (
        !Array.isArray(
          rows
        ) ||
        rows.length === 0
      ) {
        return;
      }


      if (
        hasValue(title)
      ) {

        drawTechnicalTitle(
          title
        );
      }


      const cleanRows =
        rows
          .filter(
            (row) =>
              Array.isArray(
                row
              )
          )
          .map(
            (row) =>
              row.map(
                (cell) =>
                  safeText(
                    cell
                  )
              )
          );


      if (
        cleanRows.length === 0
      ) {
        return;
      }


      const columnCount =
        Math.max(
          ...cleanRows.map(
            (row) =>
              row.length
          )
        );


      if (
        columnCount <= 0
      ) {
        return;
      }


      const columnWidth =
        CONTENT_WIDTH / columnCount;
      const CELL_PADDING = 6;
      const FONT_SIZE = 8.5;
      const LINE_GAP = 1.2;

      const wrapCell = (value, fontName) => {
        const text = safeText(value)
          .replace(/\r\n/g, "\n")
          .replace(/\r/g, "\n");
        const lines = [];
        let currentLine = "";

        doc.font(fontName).fontSize(FONT_SIZE);

        const pushLine = () => {
          lines.push(currentLine);
          currentLine = "";
        };

        const addWord = (word) => {
          const maxWidth =
            columnWidth - CELL_PADDING * 2;
          const candidate = currentLine
            ? `${currentLine} ${word}`
            : word;

          if (
            currentLine &&
            doc.widthOfString(candidate) > maxWidth
          ) {
            pushLine();
          } else if (
            doc.widthOfString(candidate) <= maxWidth
          ) {
            currentLine = candidate;
            return;
          }

          if (doc.widthOfString(word) <= maxWidth) {
            currentLine = word;
            return;
          }

          let fragment = "";
          for (const character of word) {
            if (
              fragment &&
              doc.widthOfString(fragment + character) > maxWidth
            ) {
              currentLine = fragment;
              pushLine();
              fragment = character;
            } else {
              fragment += character;
            }
          }

          currentLine = fragment;
        };

        for (const paragraph of text.split("\n")) {
          const words = paragraph.match(/\S+/g) || [];
          for (const word of words) {
            addWord(word);
          }
          pushLine();
        }

        if (lines.length === 0) {
          lines.push("");
        }

        return lines;
      };

      const rowLayouts = cleanRows.map(
        (row, rowIndex) => {
          const isHeader = rowIndex === 0;
          const fontName = isHeader
            ? "Helvetica-Bold"
            : "Helvetica";
          const cells = Array.from(
            { length: columnCount },
            (_, columnIndex) =>
              wrapCell(row[columnIndex] ?? "", fontName)
          );

          return {
            cells,
            lineCount: Math.max(
              1,
              ...cells.map((cellLines) => cellLines.length)
            ),
            fontName,
            isHeader,
          };
        }
      );

      doc
        .font("Helvetica")
        .fontSize(FONT_SIZE);
      const lineHeight =
        doc.heightOfString("Ag", {
          lineGap: LINE_GAP,
        });

      const getRowHeight = (lineCount) =>
        Math.max(
          1,
          lineCount * lineHeight + CELL_PADDING * 2
        );

      const drawRowSegment = (
        rowLayout,
        firstLine,
        lineCount
      ) => {
        const rowHeight = getRowHeight(lineCount);
        let cellX = LEFT;

        for (
          let columnIndex = 0;
          columnIndex < columnCount;
          columnIndex++
        ) {
          doc
            .rect(
              cellX,
              y,
              columnWidth,
              rowHeight
            )
            .fillColor(
              rowLayout.isHeader ? LIGHT_RED : WHITE
            )
            .fill();

          doc
            .rect(
              cellX,
              y,
              columnWidth,
              rowHeight
            )
            .lineWidth(0.45)
            .strokeColor(BORDER)
            .stroke();

          doc
            .font(rowLayout.fontName)
            .fontSize(FONT_SIZE)
            .fillColor(BLACK);

          const cellLines = rowLayout.cells[columnIndex]
            .slice(firstLine, firstLine + lineCount);
          let textY = y + CELL_PADDING;

          for (const line of cellLines) {
            if (line) {
              doc.text(
                line,
                cellX + CELL_PADDING,
                textY,
                {
                  width: columnWidth - CELL_PADDING * 2,
                  lineBreak: false,
                }
              );
            }
            textY += lineHeight;
          }

          cellX += columnWidth;
        }

        y += rowHeight;
      };

      const headerLayout = rowLayouts[0];
      const headerHeight = getRowHeight(
        headerLayout.lineCount
      );
      const repeatHeaderOnContinuation =
        50 + headerHeight + getRowHeight(1) <=
        PAGE_BOTTOM;

      if (y + headerHeight > PAGE_BOTTOM) {
        startTechnicalContinuationPage();
      }

      drawRowSegment(
        headerLayout,
        0,
        headerLayout.lineCount
      );

      const startTableContinuationPage = () => {
        startTechnicalContinuationPage();

        if (repeatHeaderOnContinuation) {
          drawRowSegment(
            headerLayout,
            0,
            headerLayout.lineCount
          );
        }
      };

      for (
        let rowIndex = 1;
        rowIndex < rowLayouts.length;
        rowIndex++
      ) {
        const rowLayout = rowLayouts[rowIndex];
        let firstLine = 0;

        while (firstLine < rowLayout.lineCount) {
          const remainingLines =
            rowLayout.lineCount - firstLine;
          const availableHeight = PAGE_BOTTOM - y;
          const fullHeight = getRowHeight(remainingLines);
          const freshPageHeight =
            PAGE_BOTTOM -
            (50 + (repeatHeaderOnContinuation ? headerHeight : 0));

          if (fullHeight <= availableHeight) {
            drawRowSegment(
              rowLayout,
              firstLine,
              remainingLines
            );
            firstLine += remainingLines;
            continue;
          }

          if (
            firstLine === 0 &&
            fullHeight <= freshPageHeight
          ) {
            startTableContinuationPage();
            continue;
          }

          const linesThatFit = Math.floor(
            (availableHeight - CELL_PADDING * 2) /
              lineHeight
          );

          if (linesThatFit < 1) {
            startTableContinuationPage();
            continue;
          }

          const segmentLines = Math.min(
            remainingLines,
            linesThatFit
          );

          drawRowSegment(
            rowLayout,
            firstLine,
            segmentLines
          );
          firstLine += segmentLines;

          if (firstLine < rowLayout.lineCount) {
            startTableContinuationPage();
          }
        }
      }

      y += TECHNICAL_BLOCK_GAP;
    };


  /* =========================================================
     TECHNICAL IMAGE BLOCK
  ========================================================= */

  const drawTechnicalImage =
    async (
      content
    ) => {

      const imageUrl =
        content?.imageUrl ||
        content?.url ||
        content?.image ||
        null;


      if (
        !hasValue(
          imageUrl
        )
      ) {
        return;
      }


      /* IMAGE TITLE */

      if (
        hasValue(
          content?.title
        )
      ) {

        drawTechnicalTitle(
          content.title
        );
      }


      /* LOAD IMAGE */

      let imageBuffer =
        null;


      try {

        imageBuffer =
          await getImageBuffer(
            imageUrl
          );

      } catch (
        error
      ) {

        console.error(
          "❌ Technical image loading error:",
          error.message
        );

        return;
      }


      if (
        !imageBuffer
      ) {
        return;
      }


      if (
        imageBuffer.toString("ascii", 0, 4) === "RIFF" &&
        imageBuffer.toString("ascii", 8, 12) === "WEBP"
      ) {
        try {
          imageBuffer = await sharp(imageBuffer)
            .jpeg()
            .toBuffer();
        } catch (error) {
          console.error(
            "Technical WebP conversion error:",
            error.message
          );

          return;
        }
      }


      const IMAGE_WIDTH =
        CONTENT_WIDTH;

      const IMAGE_HEIGHT =
        250;


      ensureTechnicalSpace(
        IMAGE_HEIGHT +
          25
      );


      /* IMAGE BOX */

      doc
        .roundedRect(
          LEFT,
          y,
          IMAGE_WIDTH,
          IMAGE_HEIGHT,
          5
        )
        .fillColor(
          WHITE
        )
        .fill();


      doc
        .roundedRect(
          LEFT,
          y,
          IMAGE_WIDTH,
          IMAGE_HEIGHT,
          5
        )
        .lineWidth(
          0.6
        )
        .strokeColor(
          BORDER
        )
        .stroke();


      /* IMAGE */

      try {

        doc.image(
          imageBuffer,
          LEFT + 10,
          y + 10,
          {
            fit: [
              IMAGE_WIDTH - 20,
              IMAGE_HEIGHT - 20,
            ],

            align:
              "center",

            valign:
              "center",
          }
        );

      } catch (
        error
      ) {

        console.error(
          "❌ Technical image render error:",
          error.message
        );
      }


      y +=
        IMAGE_HEIGHT +
        (hasValue(content?.description)
          ? 12
          : TECHNICAL_BLOCK_GAP);


      /* IMAGE DESCRIPTION */

      if (
        hasValue(
          content?.description
        )
      ) {

        drawTechnicalText(
          content.description,
          {
            fontSize:
              8.8,

            padding:
              8,
          }
        );
      }
    };


  /* =========================================================
     SINGLE TECHNICAL BLOCK RENDERER
  ========================================================= */

  const renderTechnicalBlock =
    async (
      block
    ) => {

      if (
        !block
      ) {
        return;
      }


      const type =
        String(
          block?.type ||
          ""
        )
          .trim()
          .toLowerCase();


      const content =
        parseTechnicalContent(
          block?.content
        );


      console.log(
        "📄 PDF TECHNICAL BLOCK:",
        {
          type,
          content,
        }
      );


      /* =====================================================
         TEXT / RICH PARAGRAPH
      ===================================================== */

      if (
        type === "text" ||
        type === "rich_paragraph" ||
        type === "paragraph"
      ) {

        if (
          hasValue(
            content?.title
          )
        ) {

          drawTechnicalTitle(
            content.title
          );
        }


        drawTechnicalText(
          content?.html ||
          content?.text ||
          content?.content ||
          ""
        );


        return;
      }


      /* =====================================================
         HEADING
      ===================================================== */

      if (
        type === "heading"
      ) {

        const heading =
          content?.html ||
          content?.text ||
          content?.title ||
          "";


        const plainHeading =
          htmlToPlainText(
            heading
          );


        if (
          hasValue(
            plainHeading
          )
        ) {

          ensureTechnicalSpace(
            38
          );


          doc
            .font(
              "Helvetica-Bold"
            )
            .fontSize(
              13
            )
            .fillColor(
              BLACK
            )
            .text(
              plainHeading,
              LEFT,
              y,
              {
                width:
                  CONTENT_WIDTH,
              }
            );


          y += 18;


          doc
            .roundedRect(
              LEFT,
              y,
              55,
              2,
              1
            )
            .fillColor(
              RED
            )
            .fill();


          y += 12;
        }


        return;
      }


      /* =====================================================
         SPECIFICATION
      ===================================================== */

      if (
        type ===
        "specification"
      ) {

        if (
          hasValue(
            content?.title
          )
        ) {

          drawTechnicalTitle(
            content.title
          );
        }


        if (
          Array.isArray(
            content?.rows
          )
        ) {

          drawTechnicalTable(
            content.rows
          );

          return;
        }


        drawTechnicalText(
          content?.html ||
          content?.text ||
          content?.value ||
          ""
        );


        return;
      }


      /* =====================================================
         TABLE
      ===================================================== */

      if (
        type === "table"
      ) {

        drawTechnicalTable(
          content?.rows ||
          content?.data ||
          [],
          content?.title
        );

        return;
      }


      /* =====================================================
         IMAGE
      ===================================================== */

      if (
        type === "image" ||
        type ===
        "image_machine_part"
      ) {

        await drawTechnicalImage(
          content
        );

        return;
      }


      /* =====================================================
         BULLET LIST
         
         IMPORTANT:
         Do NOT convert bullets to plain text.
         Send their HTML directly to rich renderer.
      ===================================================== */

      if (
        type ===
        "bullet_list"
      ) {

        if (
          hasValue(
            content?.title
          )
        ) {

          drawTechnicalTitle(
            content.title
          );
        }


        let bullets =
          content?.items ||
          content?.bullets ||
          content?.list ||
          [];


        if (
          typeof bullets ===
          "string"
        ) {

          bullets =
            bullets
              .split("\n")
              .filter(
                Boolean
              );
        }


        if (
          !Array.isArray(
            bullets
          ) ||
          bullets.length === 0
        ) {
          return;
        }


        /*
         * Preserve HTML inside each
         * bullet item.
         */

        const bulletHtml =
          `<ul>${bullets
            .map(
              (bullet) =>
                `<li>${
                  typeof bullet ===
                  "object"
                    ? safeText(
                        bullet?.text ||
                        bullet?.html ||
                        bullet?.content ||
                        ""
                      )
                    : String(
                        bullet ?? ""
                      )
                }</li>`
            )
            .join("")}</ul>`;


        drawTechnicalText(
          bulletHtml,
          {
            fontSize:
              11,

            padding:
              4,
          }
        );


        return;
      }


      /* =====================================================
         MIXED
      ===================================================== */

      if (
        type === "mixed"
      ) {

        const children =
          content?.blocks ||
          content?.items ||
          content?.elements ||
          [];


        if (
          Array.isArray(
            children
          )
        ) {

          for (
            const child of
              children
          ) {

            await renderTechnicalBlock(
              child
            );
          }


          return;
        }


        if (
          hasValue(
            content?.title
          )
        ) {

          drawTechnicalTitle(
            content.title
          );
        }


        if (
          hasValue(
            content?.html
          )
        ) {

          drawTechnicalText(
            content.html
          );
        }


        if (
          Array.isArray(
            content?.rows
          )
        ) {

          drawTechnicalTable(
            content.rows
          );
        }


        if (
          hasValue(
            content?.imageUrl
          )
        ) {

          await drawTechnicalImage(
            content
          );
        }


        return;
      }


      /* =====================================================
         UNKNOWN TYPE FALLBACK
      ===================================================== */

      if (
        hasValue(
          content?.title
        )
      ) {

        drawTechnicalTitle(
          content.title
        );
      }


      if (
        hasValue(
          content?.html
        )
      ) {

        drawTechnicalText(
          content.html
        );

      } else if (
        hasValue(
          content?.text
        )
      ) {

        drawTechnicalText(
          content.text
        );
      }


      if (
        Array.isArray(
          content?.rows
        )
      ) {

        drawTechnicalTable(
          content.rows
        );
      }


      if (
        hasValue(
          content?.imageUrl
        )
      ) {

        await drawTechnicalImage(
          content
        );
      }
    };


  /* =========================================================
     PRODUCT HEADER
  ========================================================= */

  const PRODUCT_HEADER_Y =
    y;

  const PRODUCT_NAME_TEXT =
    safeText(productName).toUpperCase();
  const PRODUCT_NAME_WIDTH =
    CONTENT_WIDTH;
  const PRODUCT_NAME_LINE_GAP =
    1;

  /* PRODUCT NAME */

  doc
    .font(
      "Helvetica-Bold"
    )
    .fontSize(
      14
    )
    .fillColor(
      BLACK
    )
    .text(
      PRODUCT_NAME_TEXT,
      LEFT,
      PRODUCT_HEADER_Y,
      {
        width: PRODUCT_NAME_WIDTH,

        align:
          "center",

        lineGap: PRODUCT_NAME_LINE_GAP,
      }
    );

  doc
    .font("Helvetica-Bold")
    .fontSize(14);
  const PRODUCT_NAME_HEIGHT = doc.heightOfString(
    PRODUCT_NAME_TEXT,
    {
      width: PRODUCT_NAME_WIDTH,
      lineGap: PRODUCT_NAME_LINE_GAP,
    }
  );


  /* RED ACCENT */

  const ACCENT_WIDTH =
    55;

  const ACCENT_HEIGHT =
    2;

  const ACCENT_Y =
    PRODUCT_HEADER_Y +
    Math.max(23, PRODUCT_NAME_HEIGHT + 3);


  const ACCENT_X =
    LEFT +
    (
      CONTENT_WIDTH -
      ACCENT_WIDTH
    ) / 2;


  doc
    .roundedRect(
      ACCENT_X,
      ACCENT_Y,
      ACCENT_WIDTH,
      ACCENT_HEIGHT,
      1
    )
    .fillColor(
      RED
    )
    .fill();


  /* =========================================================
     MODEL
  ========================================================= */

  y =
    ACCENT_Y +
    ACCENT_HEIGHT +
    7;


  if (
    hasValue(model)
  ) {

    const MODEL_TEXT =
      `MODEL: ${safeText(
        model
      )}`;


    const MODEL_WIDTH =
      115;

    const MODEL_HEIGHT =
      20;


    const MODEL_X =
      LEFT +
      (
        CONTENT_WIDTH -
        MODEL_WIDTH
      ) / 2;


    doc
      .roundedRect(
        MODEL_X,
        y,
        MODEL_WIDTH,
        MODEL_HEIGHT,
        4
      )
      .fillColor(
        LIGHT_RED
      )
      .fill();


    doc
      .roundedRect(
        MODEL_X,
        y,
        MODEL_WIDTH,
        MODEL_HEIGHT,
        4
      )
      .lineWidth(
        0.6
      )
      .strokeColor(
        RED
      )
      .stroke();


    doc
      .font(
        "Helvetica-Bold"
      )
      .fontSize(
        9
      )
      .fillColor(
        RED
      )
      .text(
        MODEL_TEXT,
        MODEL_X,
        y + 6,
        {
          width:
            MODEL_WIDTH,

          align:
            "center",

          height:
            12,

          ellipsis:
            true,
        }
      );


    y +=
      MODEL_HEIGHT +
      14;

  } else {

    y += 18;

  }


  /* =========================================================
     MACHINE IMAGE
  ========================================================= */

  const machineImage =
    item?.machineImage ||
    item?.image ||
    item?.imageUrl ||
    item?.productImage ||
    null;


  if (
    hasValue(
      machineImage
    )
  ) {

    try {

      const imageBuffer =
        await getImageBuffer(
          machineImage
        );


      if (
        imageBuffer
      ) {
        const trimmedMachineImage =
          await sharp(imageBuffer)
            .trim({ threshold: 10 })
            .png()
            .toBuffer({ resolveWithObject: true });

        const imageX =
          LEFT;

        const imageWidth =
          CONTENT_WIDTH;

        const imageHeight =
          305;


        doc
          .roundedRect(
            imageX,
            y,
            imageWidth,
            imageHeight,
            5
          )
          .lineWidth(
            0.5
          )
          .strokeColor(
            BORDER
          )
          .stroke();


        try {
          const imagePadding = 6;
          const availableImageWidth =
            imageWidth - imagePadding * 2;
          const availableImageHeight =
            imageHeight - imagePadding * 2;
          const imageScale = Math.min(
            availableImageWidth / trimmedMachineImage.info.width,
            availableImageHeight / trimmedMachineImage.info.height
          );
          const renderedImageWidth =
            trimmedMachineImage.info.width * imageScale;
          const renderedImageHeight =
            trimmedMachineImage.info.height * imageScale;

          doc.image(
            trimmedMachineImage.data,
            imageX + (imageWidth - renderedImageWidth) / 2,
            y + (imageHeight - renderedImageHeight) / 2,
            {
              width: renderedImageWidth,
              height: renderedImageHeight,
            }
          );

        } catch (
          imageError
        ) {

          console.error(
            "❌ Machine image render error:",
            imageError.message
          );
        }


        y +=
          imageHeight +
          10;
      }

    } catch (
      error
    ) {

      console.error(
        "❌ Machine image loading error:",
        error.message
      );
    }
  }


  /* =========================================================
     DESCRIPTION
  ========================================================= */

  


  /* =========================================================
     SPECIFICATIONS
  ========================================================= */

  const specifications =
    getSnapshotSpecifications(
      item
    );


  if (
    specifications.length >
    0
  ) {

    doc
      .font(
        "Helvetica-Bold"
      )
      .fontSize(
        12
      )
      .fillColor(
        RED
      )
      .text(
        "SPECIFICATIONS",
        LEFT,
        y,
        {
          width:
            CONTENT_WIDTH,
        }
      );


    y += 17;


    const labelWidth =
      165;


    const valueWidth =
      CONTENT_WIDTH -
      labelWidth;


    const CELL_PADDING =
      4;


    const MIN_ROW_HEIGHT =
      20;


    specifications.forEach(
      (
        spec
      ) => {

        const label =
          safeText(
            spec.label ||
              spec.name
          ).trim();


        const value =
          safeText(
            spec.value
          ).trim();


        const labelHeight =
          doc.heightOfString(
            label,
            {
              width:
                labelWidth -
                CELL_PADDING * 2,

              font:
                "Helvetica-Bold",

              fontSize:
                10,

              lineGap:
                1.5,
            }
          );


        const valueHeight =
          doc.heightOfString(
            value,
            {
              width:
                valueWidth -
                CELL_PADDING * 2,

              font:
                "Helvetica",

              fontSize:
                10,

              lineGap:
                1.5,
            }
          );


        const ROW_HEIGHT =
          Math.max(
            MIN_ROW_HEIGHT,
            Math.max(
              labelHeight,
              valueHeight
            ) +
              CELL_PADDING * 2
          );


        doc
          .rect(
            LEFT,
            y,
            CONTENT_WIDTH,
            ROW_HEIGHT
          )
          .lineWidth(
            0.5
          )
          .strokeColor(
            BORDER
          )
          .fillColor(
            WHITE
          )
          .fillAndStroke();


        /* LABEL COLUMN */

        doc
          .rect(
            LEFT,
            y,
            labelWidth,
            ROW_HEIGHT
          )
          .fillColor(
            LIGHT_RED
          )
          .fill();


        /* DIVIDER */

        doc
          .moveTo(
            LEFT +
              labelWidth,
            y
          )
          .lineTo(
            LEFT +
              labelWidth,
            y +
              ROW_HEIGHT
          )
          .lineWidth(
            0.5
          )
          .strokeColor(
            BORDER
          )
          .stroke();


        /* LABEL */

        doc
          .font(
            "Helvetica-Bold"
          )
          .fontSize(
            10
          )
          .fillColor(
            BLACK
          )
          .text(
            label,
            LEFT +
              CELL_PADDING,
            y +
              CELL_PADDING,
            {
              width:
                labelWidth -
                CELL_PADDING * 2,

              lineGap:
                1.5,

              lineBreak:
                true,
            }
          );


        /* VALUE */

        doc
          .font(
            "Helvetica"
          )
          .fontSize(
            10
          )
          .fillColor(
            BLACK
          )
          .text(
            value,
            LEFT +
              labelWidth +
              CELL_PADDING,
            y +
              CELL_PADDING,
            {
              width:
                valueWidth -
                CELL_PADDING * 2,

              lineGap:
                1.5,

              lineBreak:
                true,
            }
          );


        y +=
          ROW_HEIGHT;
      }
    );


    y += 16;
  }


  /* =========================================================
     INCLUDED WITH MACHINE
  ========================================================= */

  const includedItems =
    getSnapshotIncludedItems(
      item
    );


  if (
    includedItems.length >
    0
  ) {

    doc
      .roundedRect(
        LEFT,
        y,
        CONTENT_WIDTH,
        20,
        3
      )
      .fillColor(
        LIGHT_RED
      )
      .fill();


    doc
      .font(
        "Helvetica-Bold"
      )
      .fontSize(
        12
      )
      .fillColor(
        RED
      )
      .text(
        "INCLUDED WITH MACHINE",
        LEFT + 8,
        y + 5,
        {
          width:
            CONTENT_WIDTH - 16,

          height: 15,

          ellipsis:
            true,
        }
      );


    y += 23;


    const widths = [
      35,
      CONTENT_WIDTH - 35 - 65 - 110,
      65,
      110,
    ];


    const headers = [
      {
        title:
          "S.NO.",
        align:
          "center",
      },

      {
        title:
          "ITEM",
      },

      {
        title:
          "QTY",
        align:
          "center",
      },

      {
        title:
          "STATUS",
      },
    ];


    drawTableHeader(
      doc,
      LEFT,
      y,
      widths,
      headers,
      18
    );


    y += 18;


    includedItems.forEach(
      (
        includedItem,
        index
      ) => {

        const ROW_HEIGHT =
          18;


        const totalWidth =
          widths.reduce(
            (a, b) =>
              a + b,
            0
          );


        doc
          .rect(
            LEFT,
            y,
            totalWidth,
            ROW_HEIGHT
          )
          .fillColor(
            WHITE
          )
          .fill()
          .lineWidth(
            0.4
          )
          .strokeColor(
            BORDER
          )
          .stroke();


        const values = [
          {
            value:
              index + 1,

            align:
              "center",
          },

          {
            value:
              includedItem?.name ||
              "",

            align:
              "left",
          },

          {
            value:
              `${
                includedItem?.quantity ||
                1
              } ${
                includedItem?.unit ||
                "Nos"
              }`,

            align:
              "center",
          },

          {
            value:
              includedItem?.status ||
              "Included",

            align:
              "left",
          },
        ];


        let cellX =
          LEFT;


        values.forEach(
          (
            cell,
            cellIndex
          ) => {

            const width =
              widths[
                cellIndex
              ];


            doc
              .font(
                "Helvetica"
              )
              .fontSize(
                10
              )
              .fillColor(
                BLACK
              )
              .text(
                safeText(
                  cell.value
                ),
                cellX + 4,
                y + 4,
                {
                  width:
                    width - 8,

                  height:
                    ROW_HEIGHT - 4,

                  align:
                    cell.align,

                  ellipsis:
                    true,
                }
              );


            if (
              cellIndex <
              values.length - 1
            ) {

              doc
                .moveTo(
                  cellX +
                    width,
                  y
                )
                .lineTo(
                  cellX +
                    width,
                  y +
                    ROW_HEIGHT
                )
                .lineWidth(
                  0.35
                )
                .strokeColor(
                  BORDER
                )
                .stroke();
            }


            cellX +=
              width;
          }
        );


        y +=
          ROW_HEIGHT;
      }
    );


    y += 6;
  }


  /* =========================================================
     ADDITIONAL ITEMS
  ========================================================= */

  y = drawAdditionalItemsTable(
    doc,
    additionalItems,
    LEFT,
    y,
    CONTENT_WIDTH,
    pageWidth,
    pageHeight
  );


  /* =========================================================
     PAGE 2 COMPLETE
     
     TECHNICAL DETAILS ALWAYS START
     ON NEXT PAGE
  ========================================================= */


  /* =========================================================
     TECHNICAL DETAILS — PAGE 3
  ========================================================= */

  if (
    technicalBlocks.length >
    0
  ) {

    doc.addPage({
      size: "A4",
      margin: 0,
    });


    drawTopRedLine(
      doc,
      pageWidth
    );


    y = 28;


    /* TECHNICAL DETAILS MAIN HEADING */

    doc
      .roundedRect(
        LEFT,
        y,
        CONTENT_WIDTH,
        22,
        4
      )
      .fillColor(
        LIGHT_RED
      )
      .fill();


    doc
      .font(
        "Helvetica-Bold"
      )
      .fontSize(
        12
      )
      .fillColor(
        RED
      )
      .text(
        "TECHNICAL DETAILS",
        LEFT + 9,
        y + 6,
        {
          width:
            CONTENT_WIDTH -
            18,
        }
      );


    y += 31;


    /* RENDER ALL TECHNICAL BLOCKS */

    for (
      const block of
        technicalBlocks
    ) {

      await renderTechnicalBlock(
        block
      );
    }


    y += 6;
  }


  /* =========================================================
     END PRODUCT DETAILS PAGE
  ========================================================= */
}


/* =========================================================
   ADDITIONAL ITEMS ONLY PAGE
========================================================= */

function drawAdditionalItemsOnlyPage(
  doc,
  additionalItems,
  pageWidth,
  pageHeight
) {
  const LEFT = 32;

  const CONTENT_WIDTH =
    pageWidth - 64;


  doc.addPage({
    size: "A4",
    margin: 0,
  });

  drawTopRedLine(
    doc,
    pageWidth
  );

  drawAdditionalItemsTable(
    doc,
    additionalItems,
    LEFT,
    30,
    CONTENT_WIDTH,
    pageWidth,
    pageHeight,
    9,
    30
  );


  drawBottomRedLine(
    doc,
    pageWidth,
    pageHeight
  );
}

/* =========================================================
   WHY CHOOSE NIJIKO SOLUTIONS PAGE
========================================================= */

async function drawWhyChooseNijikoPage(
  doc,
  pageWidth,
  pageHeight
) {
  const LEFT = 32;
  const RIGHT = 32;
  const CONTENT_WIDTH = pageWidth - LEFT - RIGHT;
  const BOTTOM_MARGIN = 24;
  const TEXT_TOP = 28;
  const MAP_TOP_MINIMUM = pageHeight * 0.36;

  doc.addPage({ size: "A4", margin: 0 });
  drawTopRedLine(doc, pageWidth);

  let y = TEXT_TOP;
  doc
    .font("Helvetica-Bold")
    .fontSize(17)
    .fillColor(RED)
    .text("WHY CHOOSE NIJIKO SOLUTIONS?", LEFT, y, {
      width: CONTENT_WIDTH,
      align: "center",
      underline: true,
    });
  y = doc.y + 8;

  doc
    .font("Helvetica-Bold")
    .fontSize(12)
    .fillColor(BLACK)
    .text("Trusted Technology. Authorized Expertise. Nationwide Support", LEFT, y, {
      width: CONTENT_WIDTH,
      align: "center",
    });
  y = doc.y + 8;

  doc
    .font("Helvetica")
    .fontSize(10)
    .fillColor(BLACK)
    .text("As an ", LEFT, y, {
      width: CONTENT_WIDTH,
      continued: true,
      lineGap: 2,
    })
    .font("Helvetica-Bold")
    .text("Authorized Distributor, Nijiko Solutions", {
      continued: true,
    })
    .font("Helvetica")
    .text(
      " delivers genuine industrial machinery backed by reliable technical expertise and professional after-sales support. Our strong Pan-India Sales & Service Network enables us to stay closer to our customers, providing faster assistance, installation support, preventive maintenance, troubleshooting, and dependable service whenever required. From machine selection to installation and long-term support, we focus on delivering a complete solution — not just a machine.",
      {
        width: CONTENT_WIDTH,
        lineGap: 2,
      }
    );
  y = doc.y + 7;

  doc
    .font("Helvetica-Bold")
    .fontSize(9)
    .fillColor(RED)
    .text(
      "Authorized Distribution • Pan-India Network • Technical Expertise • Fast Service Support • Reliable After-Sales Assistance",
      LEFT,
      y,
      {
        width: CONTENT_WIDTH,
        align: "center",
      }
    );
  y = doc.y + 8;

  doc
    .font("Helvetica-Bold")
    .fontSize(11)
    .fillColor(RED)
    .text("AUTHORIZED DISTRIBUTION NETWORK:-", LEFT, y, {
      width: CONTENT_WIDTH,
    });
  y = doc.y + 3;

  doc
    .font("Helvetica")
    .fontSize(10)
    .fillColor(BLACK)
    .text(
      "As an Authorized Distributor, we provide industrial machinery solutions through our network across multiple regions in India.",
      LEFT,
      y,
      {
        width: CONTENT_WIDTH,
        lineGap: 2,
      }
    );

  const mapMetadata = await sharp(DISTRIBUTION_MAP_PATH).metadata();
  if (!mapMetadata.width || !mapMetadata.height) {
    throw new Error(
      `Unable to read distribution map dimensions: ${DISTRIBUTION_MAP_PATH}`
    );
  }

  const mapTop = Math.max(doc.y + 10, MAP_TOP_MINIMUM);
  const mapMaxHeight = pageHeight - BOTTOM_MARGIN - mapTop;
  const mapScale = Math.min(
    CONTENT_WIDTH / mapMetadata.width,
    mapMaxHeight / mapMetadata.height
  );
  if (mapScale <= 0) {
    throw new Error("Insufficient page space to render distribution map");
  }

  const mapWidth = mapMetadata.width * mapScale;
  const mapHeight = mapMetadata.height * mapScale;
  doc.image(
    DISTRIBUTION_MAP_PATH,
    LEFT + (CONTENT_WIDTH - mapWidth) / 2,
    mapTop,
    {
      width: mapWidth,
      height: mapHeight,
    }
  );

  drawBottomRedLine(doc, pageWidth, pageHeight);
}

/* =========================================================
   SERVICE & SUPPORT PAGE
========================================================= */

async function drawServiceSupportPage(
  doc,
  pageWidth,
  pageHeight
) {
  const LEFT = 32;
  const RIGHT = 32;
  const CONTENT_WIDTH = pageWidth - LEFT - RIGHT;
  const BOTTOM_MARGIN = 24;
  const BANNER_GAP = 16;
  const BANNER_MAX_HEIGHT = 178;

  doc.addPage({ size: "A4", margin: 0 });
  drawTopRedLine(doc, pageWidth);

  let y = 28;
  doc
    .font("Helvetica-Bold")
    .fontSize(18)
    .fillColor(RED)
    .text("SERVICE & SUPPORT", LEFT, y, {
      width: CONTENT_WIDTH,
      align: "center",
    });
  y += 34;

  const services = [
    {
      title: "Preventive Maintenance",
      description:
        "Regular cleaning, lubrication, alignment checks, and inspection of critical machine components help ensure smooth operation, reduce wear and tear, prevent unexpected breakdowns, and maintain consistent machine performance and long-term reliability.",
    },
    {
      title: "Technical Support",
      description:
        "Professional remote and on-site assistance for machine installation, setup, configuration, troubleshooting, and operator training to ensure smooth and efficient machine operation.",
    },
    {
      title: "Maintenance & Repairs",
      description:
        "Scheduled maintenance services, timely inspections, and prompt repair assistance to minimize machine downtime, prevent unexpected breakdowns, and maintain reliable performance.",
    },
    {
      title: "Dedicated Service Team",
      description:
        "A team of experienced service professionals providing technical guidance, ongoing support, and practical solutions to ensure consistent machine performance and uninterrupted production operations.",
    },
  ];
  const SERVICE_GAP = 7;
  const serviceBodyWidth = CONTENT_WIDTH - 24;
  services.forEach((service) => {
    doc.font("Helvetica-Bold").fontSize(11);
    const titleHeight = doc.heightOfString(service.title, {
      width: serviceBodyWidth,
    });
    doc.font("Helvetica").fontSize(10);
    const descriptionHeight = doc.heightOfString(service.description, {
      width: serviceBodyWidth,
      lineGap: 2,
    });
    const cardHeight = titleHeight + descriptionHeight + 20;

    doc
      .roundedRect(LEFT, y, CONTENT_WIDTH, cardHeight, 4)
      .fillColor(WHITE)
      .fill()
      .lineWidth(0.6)
      .strokeColor(BORDER)
      .stroke();
    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor(RED)
      .text(service.title, LEFT + 12, y + 7, {
        width: serviceBodyWidth,
      });
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(BLACK)
      .text(service.description, LEFT + 12, y + 7 + titleHeight + 2, {
        width: serviceBodyWidth,
        lineGap: 2,
      });
    y += cardHeight + SERVICE_GAP;
  });

  y += 2;
  doc
    .font("Helvetica-Bold")
    .fontSize(10)
    .fillColor(RED)
    .text("Service Support Contact:", LEFT + 4, y, {
      continued: true,
    })
    .font("Helvetica")
    .fillColor(BLACK)
    .text(" +91 92179 79802");
  y += 15;
  doc
    .font("Helvetica-Bold")
    .fontSize(10)
    .fillColor(RED)
    .text("Service Support Email:", LEFT + 4, y, {
      continued: true,
    })
    .font("Helvetica")
    .fillColor(BLACK)
    .text(" support@nijikosolutions.com");

  y += 20;
  doc
    .font("Helvetica-Bold")
    .fontSize(15)
    .fillColor(RED)
    .text("OUR LOCATIONS", LEFT, y, {
      width: CONTENT_WIDTH,
      align: "center",
    });
  y += 22;

  const locations = [
    {
      title: "HEAD OFFICE",
      address:
        "Office No. 01, 44G/9, Kishangarh, Vasant Kunj,\nNew Delhi– 110070",
    },
    {
      title: "FARIDABAD OFFICE",
      address:
        "Shop No. 480, First Floor, Jeevan Nagar, 100 Ft. Road, Opposite Sector 55,\nFaridabad, Haryana -121005",
    },
    {
      title: "EXPERIENCE CENTRE",
      address:
        "Khasra No. 886, Dev Nagar, Near Jai Mahal Resort, Delhi Bypass, Bhadarna, VKI,\nJaipur, Rajasthan – 302013",
    },
  ];
  const LOCATION_GAP = 10;
  const LOCATION_WIDTH =
    (CONTENT_WIDTH - LOCATION_GAP * 2) / 3;
  const locationFontSize = 9;
  const locationTitleSize = 9.5;
  const locationPadding = 9;
  const locationTextHeight = locations.map((location) => {
    doc.font("Helvetica").fontSize(locationFontSize);
    return doc.heightOfString(location.address, {
      width: LOCATION_WIDTH - locationPadding * 2,
      lineGap: 2,
    });
  });
  doc.font("Helvetica-Bold").fontSize(locationTitleSize);
  const locationTitleHeight = Math.max(
    ...locations.map((location) =>
      doc.heightOfString(location.title, {
        width: LOCATION_WIDTH - locationPadding * 2,
      })
    )
  );
  const locationCardHeight =
    locationPadding * 2 +
    locationTitleHeight +
    7 +
    Math.max(...locationTextHeight);

  locations.forEach((location, index) => {
    const locationX =
      LEFT + index * (LOCATION_WIDTH + LOCATION_GAP);
    doc
      .roundedRect(
        locationX,
        y,
        LOCATION_WIDTH,
        locationCardHeight,
        4
      )
      .fillColor(LIGHT_RED)
      .fill()
      .lineWidth(0.6)
      .strokeColor(BORDER)
      .stroke();
    doc
      .font("Helvetica-Bold")
      .fontSize(locationTitleSize)
      .fillColor(RED)
      .text(location.title, locationX + locationPadding, y + locationPadding, {
        width: LOCATION_WIDTH - locationPadding * 2,
      });
    doc
      .font("Helvetica")
      .fontSize(locationFontSize)
      .fillColor(BLACK)
      .text(
        location.address,
        locationX + locationPadding,
        y + locationPadding + locationTitleHeight + 4,
        {
          width: LOCATION_WIDTH - locationPadding * 2,
          lineGap: 2,
        }
      );
  });

  if (fs.existsSync(SERVICE_BANNER_PATH)) {
    try {
      const metadata = await sharp(SERVICE_BANNER_PATH).metadata();
      if (metadata.width > 0 && metadata.height > 0) {
        const availableHeight = Math.max(
          0,
          pageHeight -
            BOTTOM_MARGIN -
            y -
            locationCardHeight -
            BANNER_GAP
        );
        const maxHeight = Math.min(BANNER_MAX_HEIGHT, availableHeight);
        const scale = Math.min(
          CONTENT_WIDTH / metadata.width,
          maxHeight / metadata.height
        );
        const bannerWidth = metadata.width * scale;
        const bannerHeight = metadata.height * scale;
        if (scale > 0) {
          doc.image(
            SERVICE_BANNER_PATH,
            LEFT + (CONTENT_WIDTH - bannerWidth) / 2,
            y + locationCardHeight + BANNER_GAP,
            {
              width: bannerWidth,
              height: bannerHeight,
            }
          );
        }
      }
    } catch (error) {
      console.error("Unable to load service support banner:", error.message);
    }
  } else {
    console.error("Service support banner not found:", SERVICE_BANNER_PATH);
  }

  drawBottomRedLine(doc, pageWidth, pageHeight);
}

/* =========================================================
   TERMS & CONDITIONS PAGE - PAGE 3
   PREMIUM A4 DESIGN
========================================================= */

function drawTermsAndConditionsPage(
  doc,
  quotation,
  pageWidth,
  pageHeight
) {
  const LEFT = 32;
  const RIGHT = 32;

  const CONTENT_WIDTH =
    pageWidth - LEFT - RIGHT;

  const PAGE_BOTTOM = pageHeight - 30;

  /* =======================================================
     NEW A4 PAGE
  ======================================================= */

  doc.addPage({
    size: "A4",
    margin: 0,
  });

  /* =======================================================
     TOP RED LINE
  ======================================================= */

  drawTopRedLine(
    doc,
    pageWidth
  );

  /* =======================================================
     HEADER
  ======================================================= */

  let y = 22;

 

  y += 19;

  doc
    .font("Helvetica-Bold")
    .fontSize(18)
    .fillColor(BLACK)
    .text(
      "TERMS & CONDITIONS",
      LEFT,
      y,
      {
        width: CONTENT_WIDTH,
        align: "center",
      }
    );

  /* RED ACCENT */

  const ACCENT_WIDTH = 65;

  doc
    .roundedRect(
      LEFT +
        (CONTENT_WIDTH -
          ACCENT_WIDTH) /
          2,
      y + 25,
      ACCENT_WIDTH,
      2.5,
      1
    )
    .fillColor(RED)
    .fill();

  y += 42;

  /* =======================================================
     ESTIMATE REFERENCE BOX
  ======================================================= */

  const REF_HEIGHT = 43;

  doc
    .roundedRect(
      LEFT,
      y,
      CONTENT_WIDTH,
      REF_HEIGHT,
      5
    )
    .fillColor(LIGHT_RED)
    .fill();

  doc
    .roundedRect(
      LEFT,
      y,
      CONTENT_WIDTH,
      REF_HEIGHT,
      5
    )
    .lineWidth(0.7)
    .strokeColor(RED)
    .stroke();

  /* LEFT REFERENCE */

  doc
    .font("Helvetica-Bold")
    .fontSize(8)
    .fillColor(RED)
    .text(
      "ESTIMATE NO.",
      LEFT + 12,
      y + 8
    );

  doc
    .font("Helvetica-Bold")
    .fontSize(11)
    .fillColor(BLACK)
    .text(
      safeText(
        quotation?.quotationNumber
      ),
      LEFT + 12,
      y + 20
    );

  /* CENTER DATE */

  const CENTER_X =
    LEFT +
    CONTENT_WIDTH / 2 -
    70;

  doc
    .font("Helvetica-Bold")
    .fontSize(8)
    .fillColor(RED)
    .text(
      "DATE",
      CENTER_X,
      y + 8,
      {
        width: 140,
        align: "center",
      }
    );

  doc
    .font("Helvetica-Bold")
    .fontSize(10)
    .fillColor(BLACK)
    .text(
      formatDate(
        quotation?.date
      ),
      CENTER_X,
      y + 20,
      {
        width: 140,
        align: "center",
      }
    );

  /* RIGHT VALIDITY */

  const VALIDITY_X =
    LEFT +
    CONTENT_WIDTH -
    145;

  doc
    .font("Helvetica-Bold")
    .fontSize(8)
    .fillColor(RED)
    .text(
      "VALID UNTIL",
      VALIDITY_X,
      y + 8,
      {
        width: 130,
        align: "right",
      }
    );

  doc
    .font("Helvetica-Bold")
    .fontSize(10)
    .fillColor(BLACK)
    .text(
      formatDate(
        quotation?.validUntil
      ),
      VALIDITY_X,
      y + 20,
      {
        width: 130,
        align: "right",
      }
    );

  y += REF_HEIGHT + 17;

  /* =======================================================
     TERMS DATA
  ======================================================= */

  const terms = [

    {
      number: "01",
      title: "PAYMENT TERMS",
      text: safeText(quotation?.termsOfPayment),
    },

    {
      number: "02",
      title: "DELIVERY / SHIPMENT",
      text: safeText(quotation?.timeOfShipment),
    },

    {
      number: "03",
      title: "TAXES",
      text:
        "GST and other applicable statutory taxes shall be charged as applicable on the date of invoicing."
    },

    {
      number: "04",
      title: "FREIGHT & INSURANCE",
      text:
        "Freight, transportation, loading/unloading and transit insurance charges shall be extra unless specifically mentioned otherwise in the estimate."
    },

    {
      number: "05",
      title: "PACKING",
      text:
        "Standard industrial packing suitable for normal transportation shall be included. Special packing requirements, if any, shall be charged additionally."
    },

    {
      number: "06",
      title: "INSTALLATION & COMMISSIONING",
      text:
        "Installation and commissioning shall be carried out as per the agreed scope of supply. Site readiness, foundation, electrical connections, utilities and other site requirements shall be arranged by the customer."
    },

    {
      number: "07",
      title: "WARRANTY",
      text:
        "Warranty shall be applicable as per the manufacturer's standard warranty terms and conditions. Warranty shall not cover damage resulting from misuse, negligence, unauthorized modification, improper operation, accident or unsuitable operating conditions."
    },

    {
      number: "08",
      title: "CUSTOMER RESPONSIBILITY",
      text:
        "The customer shall ensure suitable space, foundation, electrical supply, compressed air and other utilities required for installation and operation of the equipment."
    },

    {
      number: "09",
      title: "ORDER CONFIRMATION",
      text:
        "An order shall be considered confirmed only after receipt of the required purchase order and advance payment as specified in the estimate."
    },

    {
      number: "10",
      title: "ESTIMATE VALIDITY",
      text:
        "This estimate is valid for 15 days from the date of issue unless otherwise confirmed in writing by NIJIKO SOLUTIONS PVT. LTD."
    },

    {
      number: "11",
      title: "CANCELLATION",
      text:
        "Cancellation of a confirmed order shall be subject to mutual agreement and the applicable commercial and production commitments already incurred."
    },

    {
      number: "12",
      title: "GENERAL",
      text:
        "Any matter not specifically covered in this estimate shall be mutually discussed and agreed upon by both parties before execution."
    }

  ];

  /* =======================================================
     TERM CARD SETTINGS
  ======================================================= */

  const NUMBER_WIDTH = 32;

  const TERM_GAP = 7;

  const TITLE_FONT = 8.5;

  const BODY_FONT = 8.2;

  const CARD_PADDING = 7;

  const CARD_MIN_HEIGHT = 42;

  /* =======================================================
     DRAW TERMS
  ======================================================= */

  terms.forEach(
    (term) => {

      const bodyWidth =
        CONTENT_WIDTH -
        NUMBER_WIDTH -
        CARD_PADDING * 3;

      /* Calculate dynamic height */

      doc
        .font("Helvetica")
        .fontSize(BODY_FONT);

      const bodyHeight =
        doc.heightOfString(
          term.text,
          {
            width: bodyWidth,
            lineGap: 1.5,
          }
        );

      const CARD_HEIGHT =
        Math.max(
          CARD_MIN_HEIGHT,
          bodyHeight +
            CARD_PADDING * 2
        );

      /* ---------------------------------------------------
         CHECK PAGE SPACE
      --------------------------------------------------- */

      if (
        y +
          CARD_HEIGHT >
        PAGE_BOTTOM - 55
      ) {

        doc.addPage({
          size: "A4",
          margin: 0,
        });

        drawTopRedLine(
          doc,
          pageWidth
        );

        y = 28;

        doc
          .font("Helvetica-Bold")
          .fontSize(10)
          .fillColor(RED)
          .text(
            "TERMS & CONDITIONS — CONTINUED",
            LEFT,
            y,
            {
              width: CONTENT_WIDTH,
              align: "center",
            }
          );

        y += 22;
      }

      /* ---------------------------------------------------
         CARD BACKGROUND
      --------------------------------------------------- */

      doc
        .roundedRect(
          LEFT,
          y,
          CONTENT_WIDTH,
          CARD_HEIGHT,
          5
        )
        .fillColor(WHITE)
        .fill();

      /* ---------------------------------------------------
         CARD BORDER
      --------------------------------------------------- */

      doc
        .roundedRect(
          LEFT,
          y,
          CONTENT_WIDTH,
          CARD_HEIGHT,
          5
        )
        .lineWidth(0.55)
        .strokeColor(BORDER)
        .stroke();

      /* ---------------------------------------------------
         NUMBER BOX
      --------------------------------------------------- */

      doc
        .roundedRect(
          LEFT + 6,
          y + 6,
          NUMBER_WIDTH,
          CARD_HEIGHT - 12,
          4
        )
        .fillColor(LIGHT_RED)
        .fill();

      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor(RED)
        .text(
          term.number,
          LEFT + 6,
          y +
            CARD_HEIGHT / 2 -
            5,
          {
            width: NUMBER_WIDTH,
            align: "center",
          }
        );

      /* ---------------------------------------------------
         TITLE
      --------------------------------------------------- */

      const CONTENT_X =
        LEFT +
        NUMBER_WIDTH +
        18;

      doc
        .font("Helvetica-Bold")
        .fontSize(TITLE_FONT)
        .fillColor(RED)
        .text(
          term.title,
          CONTENT_X,
          y + 7,
          {
            width:
              CONTENT_WIDTH -
              NUMBER_WIDTH -
              28,
          }
        );

      /* ---------------------------------------------------
         BODY
      --------------------------------------------------- */

      doc
        .font("Helvetica")
        .fontSize(BODY_FONT)
        .fillColor(BLACK)
        .text(
          term.text,
          CONTENT_X,
          y + 19,
          {
            width:
              CONTENT_WIDTH -
              NUMBER_WIDTH -
              28,
            lineGap: 1.5,
          }
        );

      y +=
        CARD_HEIGHT +
        TERM_GAP;
    }
  );

  
  

  /* =======================================================
     BOTTOM RED LINE
  ======================================================= */

  drawBottomRedLine(
    doc,
    pageWidth,
    pageHeight
  );
}

/* =========================================================
   MAIN PDF CONTROLLER
========================================================= */

export const generateQuotationPdf =
  async (req, res) => {
    try {
      const quotationId =
        Number(
          req.params.id
        );

      if (!quotationId) {
        return res.status(400).json({
          message:
            "Invalid quotation ID",
        });
      }

      /* ===================================================
         FETCH QUOTATION
      =================================================== */

      const quotation =
        await prisma.quotation.findUnique(
          {
            where: {
              id: quotationId,
            },

            include: {
              customer: true,

             items: {
  include: {
    product: {
      include: {
        includedItems: true,
      },
    },

    technicalContentBlocks: {
      orderBy: [
        {
          sortOrder: "asc",
        },
        {
          id: "asc",
        },
      ],
    },
    attachments: {
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    },
  },
},

              additionalItems: {
                include: {
                  additionalItem:
                    true,
                },
              },
            },
          }
        );

      if (
        !quotation ||
        (req.user.role !== "SUPER_ADMIN" &&
          quotation.createdByUserId !== req.user.id &&
          req.assignmentQuotationId !== quotation.id)
      ) {
        return res.status(404).json({
          message: "Quotation not found",
        });
      }

      /* ===================================================
         A4
      =================================================== */

      const PAGE_WIDTH = 595.28;
      const PAGE_HEIGHT = 841.89;

      const doc =
        new PDFDocument({
          size: "A4",
          margin: 0,
          bufferPages: false,

          

          info: {
            Title:
              `${quotation.quotationHeading?.trim() || "ESTIMATE"} ${quotation.quotationNumber}`,

            Author:
              COMPANY.name,

            Subject:
              "Estimate",
          },
        });

 /* =========================================================
   COMPANY LOGO - POSITION
========================================================= */

/* LEFT / RIGHT POSITION */
const LOGO_X = 15;

/* TOP / BOTTOM POSITION */
const LOGO_Y = 10;

/* LOGO SIZE */
const LOGO_WIDTH = 120;

if (fs.existsSync(LOGO_PATH)) {
  doc.image(
    LOGO_PATH,
    LOGO_X,
    LOGO_Y,
    {
      width: LOGO_WIDTH,
    }
  );
} else {
  console.log(
    "❌ COMPANY LOGO NOT FOUND:",
    LOGO_PATH
  );
}
      const chunks = [];

      doc.on(
        "data",
        (chunk) => {
          chunks.push(chunk);
        }
      );

      /* ===================================================
         PAGE 1
      =================================================== */

      await drawFirstPage(
        doc,
        quotation,
        PAGE_WIDTH,
        PAGE_HEIGHT
      );

      /* ===================================================
         PRODUCT PAGES
      =================================================== */

     if (
  Array.isArray(quotation.items) &&
  quotation.items.length > 0
) {

  for (
    let index = 0;
    index < quotation.items.length;
    index++
  ) {

    const item =
      quotation.items[index];

    const attachmentBlocks = (item.attachments || [])
      .filter((attachment) => attachment.includeTechnicalContent)
      .flatMap((attachment, attachmentIndex) => {
        let blocks = [];
        try {
          blocks = JSON.parse(attachment.technicalContentBlocks || "[]");
        } catch (error) {
          console.error("Invalid attachment technical snapshot:", error);
        }
        if (!blocks.length) return [];
        return [
          {
            type: "heading",
            sortOrder: 100000 + attachmentIndex * 1000,
            content: JSON.stringify({
              title: [
                attachment.productName,
                attachment.model,
              ]
                .filter(Boolean)
                .join(" — "),
            }),
          },
          ...blocks.map((block, blockIndex) => ({
            ...block,
            sortOrder:
              100001 + attachmentIndex * 1000 + blockIndex,
          })),
        ];
      });

    const itemWithAttachmentContent = {
      ...item,
      technicalContentBlocks: [
        ...(item.technicalContentBlocks || []),
        ...attachmentBlocks,
      ],
    };

    const isLastItem =
      index === quotation.items.length - 1;

    await drawProductDetailsPage(
      doc,
      itemWithAttachmentContent,
      PAGE_WIDTH,
      PAGE_HEIGHT,
      isLastItem
        ? quotation.additionalItems
        : []
    );
  }

} else if (
  Array.isArray(
    quotation.additionalItems
  ) &&
  quotation.additionalItems.length > 0
) {

  drawAdditionalItemsOnlyPage(
    doc,
    quotation.additionalItems,
    PAGE_WIDTH,
    PAGE_HEIGHT
  );

}

      await drawWhyChooseNijikoPage(
        doc,
        PAGE_WIDTH,
        PAGE_HEIGHT
      );

      await drawServiceSupportPage(
        doc,
        PAGE_WIDTH,
        PAGE_HEIGHT
      );

      await drawTermsAndConditionsPage(
        doc,
        quotation,
        PAGE_WIDTH,
        PAGE_HEIGHT
      );

      /* ===================================================
         END PDF
      =================================================== */

      doc.end();

      await new Promise(
        (
          resolve,
          reject
        ) => {
          doc.on(
            "end",
            resolve
          );

          doc.on(
            "error",
            reject
          );
        }
      );

      const pdfBuffer =
        Buffer.concat(
          chunks
        );

      res.setHeader(
        "Content-Type",
        "application/pdf"
      );

      res.setHeader(
        "Content-Disposition",
        `inline; filename="${quotation.quotationNumber}.pdf"`
      );

      res.setHeader(
        "Content-Length",
        pdfBuffer.length
      );

      return res.end(
        pdfBuffer
      );
    } catch (error) {
      console.error(
        "Generate quotation PDF error:",
        error
      );

      return res.status(500).json({
        message:
          "Failed to generate quotation PDF",

        error:
          error.message,
      });
    }
  };