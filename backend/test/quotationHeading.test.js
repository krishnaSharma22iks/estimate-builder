import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import { test } from "node:test";

const originalDatabaseUrl = process.env.DATABASE_URL;
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:5432/test";
}

const [{ default: prisma }, quotationController, quotationPdfController] =
  await Promise.all([
    import("../src/config/database.js"),
    import("../src/controllers/quotationController.js"),
    import("../src/controllers/quotationPdfController.js"),
  ]);

if (originalDatabaseUrl === undefined) {
  delete process.env.DATABASE_URL;
}

const withPrismaMocks = async (mocks, run) => {
  const originals = Object.fromEntries(
    Object.keys(mocks).map((key) => {
      const [model, method] = key.split(".");
      return [key, prisma[model][method]];
    })
  );

  for (const [key, implementation] of Object.entries(mocks)) {
    const [model, method] = key.split(".");
    prisma[model][method] = implementation;
  }

  try {
    await run();
  } finally {
    for (const [key, implementation] of Object.entries(originals)) {
      const [model, method] = key.split(".");
      prisma[model][method] = implementation;
    }
  }
};

const withTransactionMock = async (implementation, run) => {
  const original = prisma.$transaction;
  prisma.$transaction = implementation;
  try {
    await run();
  } finally {
    prisma.$transaction = original;
  }
};

const invoke = async (handler, request) => {
  const response = {
    statusCode: 200,
    payload: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    },
  };
  await handler(request, response);
  return response;
};

const quotationItem = {
  productId: 1,
  productName: "Machine",
  model: "M-1",
  machineImage: null,
  specifications: [],
  includedItems: [],
  technicalContentBlocks: [],
  attachments: [],
  description: "",
  quantity: 1,
  unit: "unit",
  unitPrice: 50,
};

const createRequest = (body = {}) => ({
  user: { id: 7, role: "SUPER_ADMIN" },
  body: {
    date: "2026-03-10",
    customerName: "Client",
    items: [quotationItem],
    ...body,
  },
});

test("createQuotation saves custom headings and defaults omitted headings", async () => {
  const savedHeadings = [];
  const createdQuotations = new Map();
  let nextId = 1;
  const tx = {
    customer: {
      create: async ({ data }) => ({ id: 12, ...data }),
    },
    quotation: {
      create: async ({ data }) => {
        savedHeadings.push(data.quotationHeading);
        const quotation = {
          ...data,
          id: nextId++,
          createdAt: new Date(),
          customer: { id: data.customerId, name: "Client" },
          items: [],
          additionalItems: [],
        };
        createdQuotations.set(quotation.id, quotation);
        return quotation;
      },
    },
  };

  await withPrismaMocks(
    {
      "quotation.findFirst": async () => null,
      "quotation.findUnique": async ({ where }) =>
        createdQuotations.get(where.id),
      "product.findUnique": async () => ({
        id: 1,
        productType: "MAIN",
      }),
    },
    async () =>
      withTransactionMock(
        async (callback) => callback(tx),
        async () => {
          const custom = await invoke(
            quotationController.createQuotation,
            createRequest({ quotationHeading: "FINAL QUOTATION" })
          );
          const legacyDefault = await invoke(
            quotationController.createQuotation,
            createRequest()
          );

          assert.equal(custom.statusCode, 201);
          assert.equal(custom.payload.quotation.quotationHeading, "FINAL QUOTATION");
          assert.equal(legacyDefault.statusCode, 201);
          assert.equal(legacyDefault.payload.quotation.quotationHeading, "ESTIMATE");
        }
      )
  );

  assert.deepEqual(savedHeadings, ["FINAL QUOTATION", "ESTIMATE"]);
});

test("updateQuotation changes only the requested quotation heading", async () => {
  const quotations = new Map([
    [
      21,
      {
        id: 21,
        quotationNumber: "QTN-0021",
        quotationHeading: "ESTIMATE",
        customerId: 12,
        createdByUserId: 7,
        createdAt: new Date(),
        customer: { id: 12, name: "Client" },
        items: [],
        additionalItems: [],
      },
    ],
    [
      22,
      {
        id: 22,
        quotationNumber: "QTN-0022",
        quotationHeading: "PROFORMA INVOICE",
        customerId: 12,
        createdByUserId: 7,
        createdAt: new Date(),
        customer: { id: 12, name: "Client" },
        items: [],
        additionalItems: [],
      },
    ],
  ]);
  const updateWheres = [];
  const updateOptions = [];
  const transactionOptions = [];
  const lookupTransactionStates = [];
  let transactionActive = false;
  let transactionCommitted = false;
  const tx = {
    customer: { update: async () => undefined },
    quotationItem: { deleteMany: async () => undefined },
    quotationAdditionalItem: { deleteMany: async () => undefined },
    quotation: {
      update: async ({ where, data, ...options }) => {
        updateWheres.push(where);
        updateOptions.push(options);
        const updated = {
          ...quotations.get(where.id),
          ...data,
          id: where.id,
          items: [],
          additionalItems: [],
        };
        quotations.set(where.id, updated);
        return updated;
      },
    },
  };

  await withPrismaMocks(
    {
      "quotation.findUnique": async ({ where }) => {
        lookupTransactionStates.push({
          active: transactionActive,
          committed: transactionCommitted,
        });
        return quotations.get(where.id);
      },
    },
    async () =>
      withTransactionMock(
        async (callback, options) => {
          transactionActive = true;
          try {
            const result = await callback(tx);
            transactionCommitted = true;
            transactionOptions.push(options);
            return result;
          } finally {
            transactionActive = false;
          }
        },
        async () => {
          const response = await invoke(
            quotationController.updateQuotation,
            {
              user: { id: 7, role: "SUPER_ADMIN" },
              params: { id: "21" },
              body: {
                date: "2026-03-10",
                customerName: "Client",
                items: [],
                additionalItems: [],
                quotationHeading: "FINAL QUOTATION",
              },
            }
          );

          assert.equal(response.statusCode, 200);
          assert.equal(
            response.payload.quotation.quotationHeading,
            "FINAL QUOTATION"
          );

          const legacyUpdate = await invoke(
            quotationController.updateQuotation,
            {
              user: { id: 7, role: "SUPER_ADMIN" },
              params: { id: "22" },
              body: {
                date: "2026-03-10",
                customerName: "Client",
                items: [],
                additionalItems: [],
              },
            }
          );
          assert.equal(legacyUpdate.statusCode, 200);
          assert.equal(
            legacyUpdate.payload.quotation.quotationHeading,
            "PROFORMA INVOICE"
          );
        }
      )
  );

  assert.deepEqual(updateWheres, [{ id: 21 }, { id: 22 }]);
  assert.deepEqual(updateOptions, [{}, {}]);
  assert.deepEqual(transactionOptions, [
    { timeout: 15000 },
    { timeout: 15000 },
  ]);
  assert.deepEqual(lookupTransactionStates, [
    { active: false, committed: false },
    { active: false, committed: true },
    { active: false, committed: true },
    { active: false, committed: true },
  ]);
  assert.equal(quotations.get(21).quotationHeading, "FINAL QUOTATION");
  assert.equal(quotations.get(22).quotationHeading, "PROFORMA INVOICE");
});

const extractPdfStreams = (pdfBuffer) => {
  const pdfText = pdfBuffer.toString("latin1");
  const streamPattern = /(^|[\r\n])stream\r?\n/g;
  const streams = [];
  let match;

  while ((match = streamPattern.exec(pdfText))) {
    const dataStart = streamPattern.lastIndex;
    const dataEndMarker = pdfText.indexOf("\nendstream", dataStart);
    if (dataEndMarker < 0) continue;

    const previousStreamEnd = pdfText.lastIndexOf("endstream", match.index);
    const dictionaryStart = pdfText.lastIndexOf("<<", match.index);
    const dictionary = pdfText.slice(
      Math.max(dictionaryStart, previousStreamEnd),
      match.index
    );
    if (!dictionary.includes("/FlateDecode")) continue;

    let dataEnd = dataEndMarker;
    if (pdfText[dataEnd - 1] === "\r") dataEnd -= 1;
    try {
      streams.push(
        inflateSync(pdfBuffer.subarray(dataStart, dataEnd)).toString("latin1")
      );
    } catch {
      // Other compressed stream formats are irrelevant to heading text.
    }
  }

  return streams;
};

const extractPdfText = (pdfStreams) => {
  const text = [];
  for (const pdfContent of pdfStreams) {
    if (!/\bT[Jj]\b/.test(pdfContent)) continue;

    for (const arrayMatch of pdfContent.matchAll(/\[([^\]]*)\]\s*TJ/g)) {
      const hexStrings = [...arrayMatch[1].matchAll(/<([0-9a-f]+)>/gi)]
        .map((match) => match[1])
        .join("");
      if (hexStrings) {
        text.push(Buffer.from(hexStrings, "hex").toString("latin1"));
      }
    }

    for (const match of pdfContent.matchAll(/<([0-9a-f]+)>\s*Tj/gi)) {
      text.push(Buffer.from(match[1], "hex").toString("latin1"));
    }
  }

  return text.join("\n");
};

const generatePdf = async (quotation) => {
  const response = {
    statusCode: 200,
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value;
    },
    end(buffer) {
      this.body = buffer;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    },
  };

  await withPrismaMocks(
    {
      "quotation.findUnique": async () => quotation,
    },
    () =>
      quotationPdfController.generateQuotationPdf(
        {
          params: { id: String(quotation.id) },
          user: { id: 7, role: "SUPER_ADMIN" },
        },
        response
      )
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.headers["Content-Type"], "application/pdf");
  return response.body;
};

test("generated PDFs use the quotation heading and default missing headings to ESTIMATE", async () => {
  const baseQuotation = {
    id: 31,
    quotationNumber: "QTN-0031",
    createdByUserId: 7,
    date: new Date("2026-03-10T00:00:00.000Z"),
    validUntil: null,
    customer: { name: "Client", company: "Client Co" },
    items: [],
    additionalItems: [],
    subtotal: 0,
    discount: 0,
    gst: 0,
    grandTotal: 0,
    salespersonName: "Salesperson",
    salespersonMobile: "1234567890",
    timeOfShipment: "45 days",
    termsOfPayment: "Advance",
    terms: null,
    notes: null,
  };

  const customPdf = await generatePdf({
    ...baseQuotation,
    quotationHeading: "FINAL QUOTATION",
  });
  const defaultPdf = await generatePdf(baseQuotation);
  const customPdfText = extractPdfText(extractPdfStreams(customPdf));
  const defaultPdfText = extractPdfText(extractPdfStreams(defaultPdf));

  assert.ok(customPdfText.includes("FINAL QUOTATION"));
  assert.ok(defaultPdfText.includes("ESTIMATE"));
});
