import assert from "node:assert/strict";
import { test } from "node:test";

const originalDatabaseUrl = process.env.DATABASE_URL;
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:5432/test";
}

const [
  { default: prisma },
  clientController,
  quotationController,
  productController,
  clientAssignmentController,
] =
  await Promise.all([
    import("../src/config/database.js"),
    import("../src/controllers/clientController.js"),
    import("../src/controllers/quotationController.js"),
    import("../src/controllers/productController.js"),
    import("../src/controllers/clientAssignmentController.js"),
  ]);

if (originalDatabaseUrl === undefined) {
  delete process.env.DATABASE_URL;
}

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

test("dashboard summary preserves role scope, totals, and recent quotation fields", async () => {
  const queryOptions = [];
  await withPrismaMocks(
    {
      "quotation.findMany": async (options) => {
        queryOptions.push(options);
        return [
          {
            id: 8,
            quotationNumber: "QTN-0008",
            date: "2026-03-10",
            createdAt: "2026-03-10T12:00:00Z",
            grandTotal: 1250,
            customer: { name: "Client" },
          },
        ];
      },
      "quotation.aggregate": async (options) => {
        queryOptions.push(options);
        return {
          _count: { _all: 4 },
          _sum: { grandTotal: 1375.5 },
        };
      },
      "product.count": async () => 7,
    },
    async () => {
      const result = await invoke(quotationController.getDashboardSummary, {
        user: { id: 12, role: "ESTIMATOR" },
      });

      assert.equal(result.statusCode, 200);
      assert.deepEqual(result.payload, {
        totalQuotations: 4,
        totalProducts: 7,
        totalValue: 1375.5,
        recentQuotations: [
          {
            id: 8,
            quotationNumber: "QTN-0008",
            date: "2026-03-10",
            createdAt: "2026-03-10T12:00:00Z",
            grandTotal: 1250,
            customer: { name: "Client" },
          },
        ],
      });
      assert.deepEqual(queryOptions.map(({ where }) => where), [
        { createdByUserId: 12 },
        { createdByUserId: 12 },
      ]);
      assert.deepEqual(queryOptions[0]._count, { _all: true });
      assert.deepEqual(queryOptions[0]._sum, { grandTotal: true });
      assert.equal(queryOptions[1].take, 5);
      assert.equal("items" in queryOptions[1].select, false);
      assert.equal("machineImage" in queryOptions[1].select, false);
    }
  );
});

test("quotation list selects only fields required by its screen", async () => {
  let query;
  await withPrismaMocks(
    {
      "quotation.findMany": async (options) => {
        query = options;
        return [
          {
            id: 3,
            quotationNumber: "QTN-0003",
            date: "2026-03-10",
            createdAt: new Date(),
            createdByUserId: 15,
            grandTotal: 1200,
            customer: {
              name: "Client",
              company: "Example Co",
              phone: "123",
            },
          },
        ];
      },
    },
    async () => {
      const result = await invoke(quotationController.getQuotations, {
        user: { id: 15, role: "ESTIMATOR" },
      });

      assert.deepEqual(query.where, { createdByUserId: 15 });
      assert.equal("items" in query.select, false);
      assert.equal("additionalItems" in query.select, false);
      assert.equal("machineImage" in query.select, false);
      assert.deepEqual(Object.keys(result.payload[0]).sort(), [
        "canEdit",
        "createdAt",
        "customer",
        "date",
        "grandTotal",
        "id",
        "quotationNumber",
      ]);
      assert.equal(result.payload[0].canEdit, true);
    }
  );
});

test("product catalog list omits images and nested product details", async () => {
  let query;
  await withPrismaMocks(
    {
      "product.findMany": async (options) => {
        query = options;
        return [
          {
            id: 4,
            name: "Machine",
            description: "Description",
            unit: "Nos",
            price: 250,
            priceEntered: true,
            productType: "MAIN",
            categoryId: 2,
            attachProductCategoryId: null,
            model: "M-1",
            category: { id: 2, name: "Laser" },
            attachProductCategory: null,
            _count: { includedItems: 3 },
          },
        ];
      },
    },
    async () => {
      const result = await invoke(productController.getProductList, {});

      assert.equal("machineImage" in query.select, false);
      assert.equal("technicalContentBlocks" in query.select, false);
      assert.equal("attachments" in query.select, false);
      assert.equal("includedItems" in query.select, false);
      assert.deepEqual(result.payload[0], {
        id: 4,
        name: "Machine",
        description: "Description",
        unit: "Nos",
        price: 250,
        priceEntered: true,
        productType: "MAIN",
        categoryId: 2,
        attachProductCategoryId: null,
        model: "M-1",
        category: { id: 2, name: "Laser" },
        includedItemCount: 3,
      });
    }
  );
});

test("client list queries and returns only the summary fields used by its screen", async () => {
  let query;
  const updatedAt = new Date("2026-12-01T10:00:00Z");
  await withPrismaMocks(
    {
      "customer.findMany": async (options) => {
        query = options;
        return [
          {
            id: 2,
            name: "Client",
            company: "Example Co",
            phone: "123",
            email: "client@example.test",
            createdByUserId: 7,
            createdAt: new Date("2026-11-01T10:00:00Z"),
            updatedAt,
            machineEntries: [
              {
                productId: 4,
                categoryId: 3,
                categoryName: "Laser",
                machineName: "Cutter",
                model: "LC-1",
                quantity: 2,
                isManual: false,
                category: { name: "Laser" },
              },
            ],
            quotations: [
              {
                createdByUserId: 7,
                date: new Date("2026-11-20T10:00:00Z"),
                createdAt: new Date("2026-11-20T10:00:00Z"),
                updatedAt: new Date("2026-11-21T10:00:00Z"),
                salesStatus: "WON",
                items: [
                  {
                    productId: 4,
                    productName: "Cutter",
                    model: "LC-1",
                    quantity: 1,
                    product: {
                      name: "Cutter",
                      model: "LC-1",
                      categoryId: 3,
                      category: { name: "Laser" },
                    },
                  },
                ],
              },
            ],
            externalEstimates: [
              {
                estimateDate: new Date("2026-11-25T10:00:00Z"),
                createdAt: new Date("2026-11-25T10:00:00Z"),
                updatedAt: new Date("2026-11-25T10:00:00Z"),
                salesStatus: "PENDING",
              },
            ],
          },
        ];
      },
    },
    async () => {
      const result = await invoke(clientController.listClients, {
        user: { id: 7, role: "ESTIMATOR" },
        query: {},
      });

      assert.deepEqual(query.where, { OR: [
        { createdByUserId: 7 },
        { quotations: { some: { createdByUserId: 7 } } },
      ] });
      assert.equal("statusUpdatedByUser" in query.select.quotations.select, false);
      assert.equal("items" in query.select.quotations.select, true);
      assert.equal(
        "technicalContentBlocks" in query.select.quotations.select.items.select,
        false
      );
      assert.equal("filePath" in query.select.externalEstimates.select, false);
      assert.deepEqual(result.payload[0].machines, [
        {
          productId: 4,
          categoryId: 3,
          category: "Laser",
          name: "Cutter",
          model: "LC-1",
          quantity: 2,
          isManual: false,
        },
        {
          productId: 4,
          categoryId: 3,
          category: "Laser",
          name: "Cutter",
          model: "LC-1",
          quantity: 1,
          isManual: false,
        },
      ]);
      assert.deepEqual(result.payload[0].salesStatuses, ["WON", "PENDING"]);
      assert.equal(result.payload[0].canEdit, true);
      assert.equal(
        result.payload[0].latestEstimateDate.toISOString(),
        "2026-11-25T10:00:00.000Z"
      );
    }
  );
});

test("full product and quotation detail responses retain saved snapshots", async () => {
  const image = "data:image/png;base64,product-image";
  let quotationQuery;
  const quotationSnapshot = {
    id: 21,
    quotationNumber: "QTN-0021",
    createdAt: new Date(),
    createdByUserId: 15,
    customer: { name: "Client" },
    items: [
      {
        id: 45,
        productName: "Quoted machine",
        machineImage: "data:image/png;base64,quotation-snapshot",
        specifications: "[]",
        includedItems: "[]",
        technicalContentBlocks: [],
        attachments: [],
      },
    ],
    additionalItems: [],
  };

  await withPrismaMocks(
    {
      "product.findUnique": async () => ({
        id: 4,
        name: "Machine",
        machineImage: image,
        technicalContentBlocks: [],
        attachments: [],
      }),
      "quotation.findUnique": async (options) => {
        quotationQuery = options;
        return quotationSnapshot;
      },
    },
    async () => {
      const productResult = await invoke(productController.getProductById, {
        params: { id: "4" },
      });
      const quotationResult = await invoke(
        quotationController.getQuotationById,
        {
          params: { id: "21" },
          user: { id: 15, role: "ESTIMATOR" },
        }
      );

      assert.equal(productResult.payload.machineImage, image);
      assert.equal(
        quotationResult.payload.items[0].machineImage,
        "data:image/png;base64,quotation-snapshot"
      );
      assert.equal(quotationResult.payload.items[0].productName, "Quoted machine");
      assert.deepEqual(
        quotationQuery.include.items.include.product.select,
        { id: true, name: true, description: true }
      );
    }
  );
});

test("quotation details only fetch product images when no quotation snapshot exists", async () => {
  const image = "data:image/png;base64,product-fallback";
  let productQuery;
  const quotation = {
    id: 22,
    quotationNumber: "QTN-0022",
    createdAt: new Date(),
    createdByUserId: 15,
    customer: { name: "Client" },
    items: [
      {
        id: 46,
        productId: 4,
        productName: "Legacy machine",
        machineImage: null,
        specifications: "[]",
        includedItems: "[]",
        technicalContentBlocks: [],
        attachments: [],
        product: { id: 4, name: "Legacy machine", description: "Machine" },
      },
    ],
    additionalItems: [],
  };

  await withPrismaMocks(
    {
      "quotation.findUnique": async () => quotation,
      "product.findMany": async (options) => {
        productQuery = options;
        return [{ id: 4, machineImage: image }];
      },
    },
    async () => {
      const result = await invoke(
        quotationController.getQuotationById,
        {
          params: { id: "22" },
          user: { id: 15, role: "ESTIMATOR" },
        }
      );

      assert.equal(result.statusCode, 200);
      assert.equal(result.payload.items[0].product.machineImage, image);
      assert.deepEqual(productQuery.where.id, { in: [4] });
      assert.deepEqual(productQuery.select, {
        id: true,
        machineImage: true,
      });
    }
  );
});

test("assignment category filtering is exact and composes with employee and machine filters", async () => {
  let query;
  await withPrismaMocks(
    {
      "clientAssignment.findMany": async (options) => {
        query = options;
        return [];
      },
    },
    async () => {
      const result = await invoke(clientAssignmentController.listAssignments, {
        user: { id: 12, role: "ESTIMATOR" },
        query: {
          category: "Fiber Laser",
          machineModel: "FL-1530",
          taskType: "VISIT_CLIENT",
          status: "IN_PROGRESS",
        },
      });

      assert.equal(result.statusCode, 200);
      assert.deepEqual(result.payload.assignments, []);
      assert.equal(query.where.assignedToId, 12);
      assert.equal(query.where.status, "IN_PROGRESS");
      assert.deepEqual(query.where.tasks, { some: { taskType: "VISIT_CLIENT" } });
      assert.ok(query.where.AND.some((filter) =>
        filter.machines?.some?.categoryName === "Fiber Laser"
      ));
      assert.ok(query.where.AND.some((filter) =>
        filter.machines?.some?.model?.contains === "FL-1530"
      ));
    }
  );
});
