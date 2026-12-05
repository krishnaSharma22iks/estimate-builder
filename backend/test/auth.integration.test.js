import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import net from "node:net";
import path from "node:path";
import { after, before, test } from "node:test";

const backendRoot = process.cwd();
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const testAdminEmail = "auth-admin@example.test";
const testAdminPassword = "Bootstrap-Admin-Password-123!";
const testEstimatorPassword = "Initial-Estimator-Password-123!";
const replacementPassword = "Replacement-Password-123456!";
let smtpServer;
let httpServer;
let prisma;
let requestPasswordReset;
let baseUrl;
let receivedMessages = [];

const smtpReply = (socket, reply) => socket.write(`${reply}\r\n`);

before(async () => {
  if (!testDatabaseUrl) return;
  process.env.DATABASE_URL = testDatabaseUrl;
  process.env.BOOTSTRAP_ADMIN_NAME = "Test Super Admin";
  process.env.BOOTSTRAP_ADMIN_EMAIL = testAdminEmail;
  process.env.BOOTSTRAP_ADMIN_PASSWORD = testAdminPassword;
  process.env.OTP_SECRET = randomBytes(32).toString("hex");

  const prismaCli = path.join(backendRoot, "node_modules", "prisma", "build", "index.js");
  const setup = spawnSync(
    process.execPath,
    [prismaCli, "db", "push", "--force-reset"],
    { cwd: backendRoot, env: process.env, encoding: "utf8" }
  );
  if (setup.status !== 0) {
    throw new Error(`Unable to prepare isolated test database:\n${setup.stdout}\n${setup.stderr}`);
  }

  smtpServer = net.createServer((socket) => {
    let buffer = "";
    let dataMode = false;
    let message = "";
    smtpReply(socket, "220 local-test-smtp");

    socket.on("data", (chunk) => {
      buffer += chunk.toString();
      while (true) {
        if (dataMode) {
          const terminator = buffer.indexOf("\r\n.\r\n");
          if (terminator === -1) {
            const safeLength = Math.max(0, buffer.length - 4);
            message += buffer.slice(0, safeLength);
            buffer = buffer.slice(safeLength);
            break;
          }
          message += buffer.slice(0, terminator);
          receivedMessages.push(message);
          message = "";
          dataMode = false;
          buffer = buffer.slice(terminator + 5);
          smtpReply(socket, "250 2.0.0 queued");
          continue;
        }

        const lineEnd = buffer.indexOf("\r\n");
        if (lineEnd === -1) break;
        const line = buffer.slice(0, lineEnd);
        buffer = buffer.slice(lineEnd + 2);

        if (/^(EHLO|HELO)\s/i.test(line)) {
          socket.write("250-local-test-smtp\r\n250-AUTH PLAIN LOGIN\r\n250 SIZE 10485760\r\n");
        } else if (/^AUTH PLAIN/i.test(line)) {
          smtpReply(socket, "235 2.7.0 authenticated");
        } else if (/^AUTH LOGIN/i.test(line)) {
          smtpReply(socket, "334 VXNlcm5hbWU6");
        } else if (/^DATA\s*$/i.test(line)) {
          dataMode = true;
          smtpReply(socket, "354 end with <CRLF>.<CRLF>");
        } else if (/^(MAIL FROM|RCPT TO)/i.test(line)) {
          smtpReply(socket, "250 2.1.0 accepted");
        } else if (line && /^[A-Za-z0-9+/=]+$/.test(line)) {
          smtpReply(socket, "235 2.7.0 authenticated");
        } else if (/^QUIT$/i.test(line)) {
          smtpReply(socket, "221 2.0.0 bye");
          socket.end();
        } else {
          smtpReply(socket, "250 2.0.0 ok");
        }
      }
    });
  });

  await new Promise((resolve, reject) => {
    smtpServer.once("error", reject);
    smtpServer.listen(0, "127.0.0.1", resolve);
  });
  const smtpAddress = smtpServer.address();
  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_PORT = String(smtpAddress.port);
  process.env.SMTP_SECURE = "false";
  process.env.SMTP_USER = "test-user";
  process.env.SMTP_PASSWORD = randomBytes(24).toString("hex");
  process.env.SMTP_FROM = "noreply@example.test";

  ({ default: prisma } = await import("../src/config/database.js"));
  const authController = await import("../src/controllers/authController.js");
  const { bootstrapSuperAdmin } = authController;
  requestPasswordReset = authController.requestPasswordReset;
  const { default: app } = await import("../src/app.js");
  await bootstrapSuperAdmin();

  httpServer = app.listen(0);
  await new Promise((resolve) => httpServer.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${httpServer.address().port}/api`;
});

after(async () => {
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  if (smtpServer) await new Promise((resolve) => smtpServer.close(resolve));
  if (prisma) await prisma.$disconnect();
});

const callApi = async (route, { token, method = "GET", body } = {}) => {
  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = response.status === 204 ? null : await response.json();
  return { response, data };
};

const login = async (email, password) => {
  const { response, data } = await callApi("/auth/login", {
    method: "POST",
    body: { email, password },
  });
  assert.equal(response.status, 200);
  return data;
};

const requestOtp = async (email) => {
  const previousMessageCount = receivedMessages.length;
  const { response, data } = await callApi("/auth/forgot-password", {
    method: "POST",
    body: { email },
  });
  const message =
    receivedMessages.length > previousMessageCount
      ? receivedMessages.at(-1)
      : "";
  const otp = message.match(/password reset code is(?:=\r?\n|\s)*(\d{6})/i)?.[1];
  return { response, data, otp };
};

const seedQuotation = async (creatorId, suffix, createdAt = new Date()) => {
  const customer = await prisma.customer.create({
    data: { name: `Customer ${suffix}` },
  });
  return prisma.quotation.create({
    data: {
      quotationNumber: `TEST-${suffix}`,
      date: new Date(),
      customerId: customer.id,
      subtotal: 100,
      grandTotal: 100,
      createdByUserId: creatorId,
      createdAt,
    },
  });
};

test(
  "role authorization, estimate ownership, and email OTP password resets",
  { skip: !testDatabaseUrl && "Set TEST_DATABASE_URL to a disposable PostgreSQL database." },
  async () => {
  const admin = await login(testAdminEmail, testAdminPassword);
  assert.equal(admin.user.role, "SUPER_ADMIN");

  const estimatorCreate = await callApi("/auth/users", {
    token: admin.token,
    method: "POST",
    body: {
      name: "Primary Estimator",
      email: "estimator@example.test",
      password: testEstimatorPassword,
      role: "SUPER_ADMIN",
    },
    }
  );
  assert.equal(estimatorCreate.response.status, 201);
  assert.equal(estimatorCreate.data.user.role, "ESTIMATOR");
  assert.equal("passwordHash" in estimatorCreate.data.user, false);

  const secondEstimatorCreate = await callApi("/auth/users", {
    token: admin.token,
    method: "POST",
    body: {
      name: "Other Estimator",
      email: "other-estimator@example.test",
      password: testEstimatorPassword,
    },
  });
  assert.equal(secondEstimatorCreate.response.status, 201);
  const estimator = await login("estimator@example.test", testEstimatorPassword);
  const otherEstimator = await login("other-estimator@example.test", testEstimatorPassword);

  const protectedRead = await callApi("/products");
  assert.equal(protectedRead.response.status, 401);
  assert.equal((await callApi("/mimi", {
    method: "POST",
    body: { message: "How do I create a quotation?" },
  })).response.status, 401);
  assert.equal((await callApi("/mimi", {
    token: estimator.token,
    method: "POST",
    body: { message: "How do I create a quotation?" },
  })).response.status, 403);
  const previousGeminiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const unconfiguredMimi = await callApi("/mimi", {
      token: admin.token,
      method: "POST",
      body: { message: "How do I create a quotation?" },
    });
    assert.equal(unconfiguredMimi.response.status, 503);
    assert.equal("apiKey" in unconfiguredMimi.data, false);
  } finally {
    if (previousGeminiKey !== undefined) process.env.GEMINI_API_KEY = previousGeminiKey;
  }

  const restrictedRequests = [
    ["/auth/users", "POST", { name: "Nope", email: "nope@example.test", password: testEstimatorPassword }],
    ["/products", "POST", { name: "Restricted product" }],
    ["/products/1", "DELETE"],
    ["/categories", "POST", { name: "Restricted category" }],
    ["/categories/1", "PUT", { name: "Restricted category" }],
    ["/attach-product-categories", "POST", { name: "Restricted Attach category" }],
    ["/attach-product-categories/1", "DELETE"],
    ["/sales-team", "POST", { name: "Restricted", mobile: "+919999999999" }],
    ["/company-settings", "PUT", {}],
  ];
  for (const [route, method, body] of restrictedRequests) {
    const result = await callApi(route, { token: estimator.token, method, body });
    assert.equal(result.response.status, 403, `${method} ${route}`);
  }

  const allowedCategory = await callApi("/categories", {
    token: admin.token,
    method: "POST",
    body: { name: "Admin-managed category", models: ["1530"] },
  });
  assert.equal(allowedCategory.response.status, 201);
  const attachCategory = await callApi("/attach-product-categories", {
    token: admin.token,
    method: "POST",
    body: {
      name: "Attach Product Category",
      modelNumber: "AP-100",
      description: "Test attachment category",
    },
  });
  assert.equal(attachCategory.response.status, 201);
  const duplicateAttachCategory = await callApi("/attach-product-categories", {
    token: admin.token,
    method: "POST",
    body: {
      name: "attach product category",
      modelNumber: "AP-100",
    },
  });
  assert.equal(duplicateAttachCategory.response.status, 409);

  const editedAttachCategory = await callApi(
    `/attach-product-categories/${attachCategory.data.id}`,
    {
      token: admin.token,
      method: "PUT",
      body: {
        name: "Updated Attach Product Category",
        modelNumber: "AP-101",
        description: "Updated test category",
      },
    }
  );
  assert.equal(editedAttachCategory.response.status, 200);
  assert.equal(editedAttachCategory.data.modelNumber, "AP-101");
  const attachWithoutAttachCategory = await callApi("/products", {
    token: admin.token,
    method: "POST",
    body: {
      name: "Must not use Main Category",
      productType: "ATTACH",
      categoryId: allowedCategory.data.id,
      model: "AP-INVALID",
    },
  });
  assert.equal(attachWithoutAttachCategory.response.status, 400);
  const allowedSalesperson = await callApi("/sales-team", {
    token: admin.token,
    method: "POST",
    body: { name: "Admin salesperson", mobile: "+919876543210" },
  });
  assert.equal(allowedSalesperson.response.status, 201);
  assert.equal((await callApi("/categories", { token: estimator.token })).response.status, 200);

  const recent = await seedQuotation(estimator.user.id, "OWN-RECENT");
  const old = await seedQuotation(
    estimator.user.id,
    "OWN-OLD",
    new Date(Date.now() - 13 * 60 * 60 * 1000)
  );
  const other = await seedQuotation(otherEstimator.user.id, "OTHER");
  await seedQuotation(null, "LEGACY");

  const estimateList = await callApi("/quotations", { token: estimator.token });
  assert.equal(estimateList.response.status, 200);
  assert.deepEqual(
    estimateList.data.map((quotation) => quotation.id).sort(),
    [recent.id, old.id].sort()
  );
  assert.equal(estimateList.data.find((quotation) => quotation.id === recent.id).canEdit, true);
  assert.equal(estimateList.data.find((quotation) => quotation.id === old.id).canEdit, false);
  assert.equal("createdByUserId" in estimateList.data[0], false);
  assert.equal((await callApi(`/quotations/${other.id}`, { token: estimator.token })).response.status, 404);
  assert.equal((await callApi(`/quotations/${other.id}/pdf`, { token: estimator.token })).response.status, 404);
  const permittedCustomers = await callApi("/customers", { token: estimator.token });
  assert.equal(permittedCustomers.response.status, 200);
  assert.equal(permittedCustomers.data.some((customer) => customer.name === "Customer OTHER"), false);

  const updateBody = {
    date: new Date().toISOString(),
    customerName: "Updated customer",
    items: [],
    subtotal: 100,
    discount: 0,
    gst: 0,
    grandTotal: 100,
  };
  const recentEdit = await callApi(`/quotations/${recent.id}`, {
    token: estimator.token,
    method: "PUT",
    body: updateBody,
  });
  assert.equal(recentEdit.response.status, 200);
  assert.equal(new Date(recentEdit.data.quotation.createdAt).getTime(), recent.createdAt.getTime());
  assert.equal(
    (await callApi(`/quotations/${old.id}`, {
      token: estimator.token,
      method: "PUT",
      body: updateBody,
    })).response.status,
    403
  );
  assert.equal(
    (await callApi(`/quotations/${other.id}`, {
      token: estimator.token,
      method: "PUT",
      body: updateBody,
    })).response.status,
    404
  );
  assert.equal(
    (await callApi(`/quotations/${old.id}`, {
      token: admin.token,
      method: "PUT",
      body: updateBody,
    })).response.status,
    200
  );

  const product = await prisma.product.create({
    data: { name: "Test product", price: 100 },
  });
  const createdEstimate = await callApi("/quotations", {
    token: estimator.token,
    method: "POST",
    body: {
      date: new Date().toISOString(),
      customerName: "New estimator customer",
      items: [{ productId: product.id, quantity: 1, unitPrice: 100, amount: 100 }],
      subtotal: 100,
      grandTotal: 100,
      createdByUserId: otherEstimator.user.id,
    },
  });
  assert.equal(createdEstimate.response.status, 201);
  const createdRecord = await prisma.quotation.findUnique({
    where: { id: createdEstimate.data.quotation.id },
    select: { createdByUserId: true },
  });
  assert.equal(createdRecord.createdByUserId, estimator.user.id);

  const attachImage = "data:image/png;base64,aGVsbG8=";
  const attachProduct = await callApi("/products", {
    token: admin.token,
    method: "POST",
    body: {
      name: "Plasma Source 300 AMP",
      productType: "ATTACH",
      attachProductCategoryId: attachCategory.data.id,
      model: "300 AMP",
      price: 300,
      machineImage: attachImage,
      technicalContentBlocks: [
        {
          type: "text",
          sortOrder: 0,
          content: { title: "Source details", text: "Original technical content" },
        },
      ],
    },
  });
  assert.equal(attachProduct.response.status, 201);
  assert.equal(
    attachProduct.data.attachProductCategoryId,
    attachCategory.data.id
  );
  assert.equal(
    attachProduct.data.category.name,
    editedAttachCategory.data.name
  );
  assert.equal(attachProduct.data.model, "300 AMP");

  const copiedAttachProduct = await callApi("/products", {
    token: admin.token,
    method: "POST",
    body: {
      name: "Copied Plasma Source",
      productType: "ATTACH",
      attachProductCategoryId: attachCategory.data.id,
      model: "300 AMP COPY",
      price: 300,
      machineImage: attachProduct.data.machineImage,
      technicalContentBlocks: [
        {
          type: "text",
          sortOrder: 0,
          content: { title: "Source details", text: "Original technical content" },
        },
      ],
    },
  });
  assert.equal(copiedAttachProduct.response.status, 201);
  assert.notEqual(copiedAttachProduct.data.id, attachProduct.data.id);
  assert.notEqual(
    copiedAttachProduct.data.technicalContentBlocks[0].id,
    attachProduct.data.technicalContentBlocks[0].id
  );
  assert.equal(copiedAttachProduct.data.machineImage, attachImage);

  const attachDetailsEdit = await callApi(
    `/products/${attachProduct.data.id}`,
    {
      token: admin.token,
      method: "PUT",
      body: {
        name: attachProduct.data.name,
        productType: "ATTACH",
        attachProductCategoryId: attachCategory.data.id,
        model: "300 AMP EDITED",
      },
    }
  );
  assert.equal(attachDetailsEdit.response.status, 200);
  assert.equal(attachDetailsEdit.data.machineImage, attachImage);
  assert.equal(
    JSON.parse(attachDetailsEdit.data.technicalContentBlocks[0].content).text,
    "Original technical content"
  );

  const unpricedAttachProduct = await callApi("/products", {
    token: admin.token,
    method: "POST",
    body: {
      name: "Torch attachment",
      productType: "ATTACH",
      attachProductCategoryId: attachCategory.data.id,
      model: "Torch-A",
      price: "",
      technicalContentBlocks: [
        {
          type: "text",
          sortOrder: 0,
          content: { title: "Torch details", text: "Unpriced content" },
        },
      ],
    },
  });
  assert.equal(unpricedAttachProduct.response.status, 201);
  assert.equal(unpricedAttachProduct.data.priceEntered, false);
  const blockedCategoryDelete = await callApi(
    `/attach-product-categories/${attachCategory.data.id}`,
    { token: admin.token, method: "DELETE" }
  );
  assert.equal(blockedCategoryDelete.response.status, 409);

  const mainProduct = await callApi("/products", {
    token: admin.token,
    method: "POST",
    body: {
      name: "CNC Plasma Cutting Machine",
      productType: "MAIN",
      categoryId: allowedCategory.data.id,
      model: "1530",
      price: 1000,
      attachments: [
        {
          attachProductId: attachProduct.data.id,
          quantity: 1,
          includeTechnicalContent: true,
          sortOrder: 0,
        },
      ],
    },
  });
  assert.equal(mainProduct.response.status, 201);
  assert.equal(mainProduct.data.attachments[0].attachProduct.id, attachProduct.data.id);
  const blockedAttachDelete = await callApi(
    `/products/${attachProduct.data.id}`,
    { token: admin.token, method: "DELETE" }
  );
  assert.equal(blockedAttachDelete.response.status, 409);
  const mainProductAfterBlockedDelete = await callApi(
    `/products/${mainProduct.data.id}`,
    { token: admin.token }
  );
  assert.equal(mainProductAfterBlockedDelete.response.status, 200);
  assert.equal(
    mainProductAfterBlockedDelete.data.attachments[0].attachProduct.id,
    attachProduct.data.id
  );

  const attachmentEstimate = await callApi("/quotations", {
    token: estimator.token,
    method: "POST",
    body: {
      date: new Date().toISOString(),
      customerName: "Attachment Snapshot Customer",
      items: [
        {
          productId: mainProduct.data.id,
          productName: mainProduct.data.name,
          model: mainProduct.data.model,
          specifications: [],
          includedItems: [],
          technicalContentBlocks: [],
          quantity: 1,
          unitPrice: 1000,
          amount: 1000,
          attachments: [
            {
              sourceProductId: attachProduct.data.id,
              productName: attachProduct.data.name,
              model: attachProduct.data.model,
              categoryName: editedAttachCategory.data.name,
              technicalContentBlocks: attachProduct.data.technicalContentBlocks,
              quantity: 1,
              unit: "Nos",
              unitPrice: 300,
              includeTechnicalContent: true,
              chargeSeparately: true,
              sortOrder: 0,
            },
            {
              sourceProductId: unpricedAttachProduct.data.id,
              productName: unpricedAttachProduct.data.name,
              model: unpricedAttachProduct.data.model,
              categoryName: editedAttachCategory.data.name,
              technicalContentBlocks: unpricedAttachProduct.data.technicalContentBlocks,
              quantity: 1,
              unit: "Nos",
              unitPrice: null,
              includeTechnicalContent: true,
              chargeSeparately: true,
              sortOrder: 1,
            },
          ],
        },
      ],
      additionalItems: [],
      subtotal: 1300,
      discount: 0,
      gst: 130,
      grandTotal: 1430,
    },
  });
  assert.equal(attachmentEstimate.response.status, 201);
  assert.equal(attachmentEstimate.data.quotation.additionalItems.length, 1);
  assert.equal(attachmentEstimate.data.quotation.additionalItems[0].isAttachment, true);
  assert.equal(attachmentEstimate.data.quotation.additionalItems[0].amount, 300);
  assert.equal(attachmentEstimate.data.quotation.items[0].attachments.length, 2);
  assert.equal(attachmentEstimate.data.quotation.items[0].attachments[1].amount, 0);

  const masterUpdate = await callApi(`/products/${attachProduct.data.id}`, {
    token: admin.token,
    method: "PUT",
    body: {
      ...attachProduct.data,
      name: "Updated Plasma Source",
      price: 350,
      technicalContentBlocks: [
        {
          type: "text",
          sortOrder: 0,
          content: { title: "Updated details", text: "Changed master content" },
        },
      ],
    },
  });
  assert.equal(masterUpdate.response.status, 200);

  const savedEstimate = await callApi(
    `/quotations/${attachmentEstimate.data.quotation.id}`,
    { token: estimator.token }
  );
  assert.equal(savedEstimate.data.items[0].attachments[0].productName, "Plasma Source 300 AMP");
  const savedTechnicalBlock = JSON.parse(
    savedEstimate.data.items[0].attachments[0].technicalContentBlocks[0].content
  );
  assert.equal(
    savedTechnicalBlock.text,
    "Original technical content"
  );

  const estimateAttachmentEdit = await callApi(
    `/quotations/${attachmentEstimate.data.quotation.id}`,
    {
      token: estimator.token,
      method: "PUT",
      body: {
        date: new Date().toISOString(),
        customerName: "Attachment Snapshot Customer",
        items: [
          {
            ...savedEstimate.data.items[0],
            attachments: savedEstimate.data.items[0].attachments.map(
              (attachment, index) => ({
                ...attachment,
                productName: index === 0 ? "Customer-specific source" : attachment.productName,
              })
            ),
          },
        ],
        additionalItems: [],
        subtotal: 1300,
        discount: 0,
        gst: 130,
        grandTotal: 1430,
      },
    }
  );
  assert.equal(estimateAttachmentEdit.response.status, 200);
  assert.equal(
    estimateAttachmentEdit.data.quotation.items[0].attachments[0].productName,
    "Customer-specific source"
  );
  const unchangedMaster = await callApi(`/products/${attachProduct.data.id}`, {
    token: admin.token,
  });
  assert.equal(unchangedMaster.data.name, "Updated Plasma Source");

  const detachedMainProduct = await callApi(`/products/${mainProduct.data.id}`, {
    token: admin.token,
    method: "PUT",
    body: { ...mainProduct.data, attachments: [] },
  });
  assert.equal(detachedMainProduct.response.status, 200);
  assert.equal(detachedMainProduct.data.attachments.length, 0);

  for (const product of [
    copiedAttachProduct.data,
    attachProduct.data,
    unpricedAttachProduct.data,
  ]) {
    const deleted = await callApi(`/products/${product.id}`, {
      token: admin.token,
      method: "DELETE",
    });
    assert.equal(deleted.response.status, 200);
  }

  const preservedAfterMasterDelete = await callApi(
    `/quotations/${attachmentEstimate.data.quotation.id}`,
    { token: estimator.token }
  );
  assert.equal(
    preservedAfterMasterDelete.data.items[0].attachments[0].sourceProductId,
    null
  );
  assert.equal(
    preservedAfterMasterDelete.data.items[0].attachments[0].productName,
    "Customer-specific source"
  );
  assert.equal(
    JSON.parse(
      preservedAfterMasterDelete.data.items[0].attachments[0]
        .technicalContentBlocks[0].content
    ).text,
    "Original technical content"
  );

  const deletedAttachCategory = await callApi(
    `/attach-product-categories/${attachCategory.data.id}`,
    { token: admin.token, method: "DELETE" }
  );
  assert.equal(deletedAttachCategory.response.status, 200);

  const adminResetSession = admin.token;
  assert.ok(await prisma.user.findUnique({ where: { email: testAdminEmail } }));
  const adminOtpRequest = await requestOtp(testAdminEmail);
  assert.equal(adminOtpRequest.response.status, 202);
  assert.equal(typeof adminOtpRequest.otp, "string");
  assert.equal(JSON.stringify(adminOtpRequest.data).includes(adminOtpRequest.otp), false);
  const storedOtp = await prisma.passwordReset.findFirst({
    where: { userId: admin.user.id },
  });
  assert.notEqual(storedOtp.otpHash, adminOtpRequest.otp);
  const adminVerification = await callApi("/auth/verify-otp", {
    method: "POST",
    body: { email: testAdminEmail, otp: adminOtpRequest.otp },
  });
  assert.equal(adminVerification.response.status, 200);
  assert.equal(JSON.stringify(adminVerification.data).includes(adminOtpRequest.otp), false);
  const adminReset = await callApi("/auth/reset-password", {
    method: "POST",
    body: { resetToken: adminVerification.data.resetToken, password: replacementPassword },
  });
  assert.equal(adminReset.response.status, 200);
  assert.equal(
    (await callApi("/auth/verify-otp", {
      method: "POST",
      body: { email: testAdminEmail, otp: adminOtpRequest.otp },
    })).response.status,
    400
  );
  assert.equal(
    (await callApi("/auth/reset-password", {
      method: "POST",
      body: { resetToken: adminVerification.data.resetToken, password: "Another-Password-123456!" },
    })).response.status,
    400
  );
  assert.equal((await callApi("/auth/me", { token: adminResetSession })).response.status, 401);
  assert.equal((await login(testAdminEmail, replacementPassword)).user.role, "SUPER_ADMIN");

  const estimatorResetSession = estimator.token;
  const estimatorOtpRequest = await requestOtp("estimator@example.test");
  assert.equal(estimatorOtpRequest.response.status, 202);
  const estimatorVerification = await callApi("/auth/verify-otp", {
    method: "POST",
    body: { email: "estimator@example.test", otp: estimatorOtpRequest.otp },
  });
  assert.equal(estimatorVerification.response.status, 200);
  assert.equal(
    (await callApi("/auth/reset-password", {
      method: "POST",
      body: { resetToken: estimatorVerification.data.resetToken, password: replacementPassword },
    })).response.status,
    200
  );
  assert.equal((await callApi("/auth/me", { token: estimatorResetSession })).response.status, 401);
  assert.equal((await login("estimator@example.test", replacementPassword)).user.role, "ESTIMATOR");

  const expiredOtpRequest = await requestOtp(testAdminEmail);
  assert.equal(expiredOtpRequest.response.status, 202);
  const adminRecord = await prisma.user.findUnique({ where: { email: testAdminEmail } });
  await prisma.passwordReset.updateMany({
    where: { userId: adminRecord.id },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  assert.equal(
    (await callApi("/auth/verify-otp", {
      method: "POST",
      body: { email: testAdminEmail, otp: expiredOtpRequest.otp },
    })).response.status,
    400
  );

  const invalidOtpRequest = await requestOtp("estimator@example.test");
  assert.equal(invalidOtpRequest.response.status, 202);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const invalid = await callApi("/auth/verify-otp", {
      method: "POST",
      body: {
        email: "estimator@example.test",
        otp: attempt === 0 ? "invalid" : "000000",
      },
    });
    assert.equal(invalid.response.status, 400);
  }
  assert.equal(
    (await callApi("/auth/verify-otp", {
      method: "POST",
      body: { email: "estimator@example.test", otp: "000000" },
    })).response.status,
    400
  );

  const smtpHost = process.env.SMTP_HOST;
  delete process.env.SMTP_HOST;
  const unconfiguredResponse = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  await requestPasswordReset(
    { body: { email: testAdminEmail } },
    unconfiguredResponse
  );
  process.env.SMTP_HOST = smtpHost;
  assert.equal(unconfiguredResponse.statusCode, 503);
  assert.match(unconfiguredResponse.body.message, /not configured/i);

  const unknownEmail = await requestOtp("missing@example.test");
  assert.equal(unknownEmail.response.status, 202);
  assert.equal(unknownEmail.data.message, adminOtpRequest.data.message);
  assert.equal(unknownEmail.otp, undefined);

  const throttledRequest = await callApi("/auth/forgot-password", {
    method: "POST",
    body: { email: "another-missing@example.test" },
  });
  assert.equal(throttledRequest.response.status, 429);
  const throttledVerification = await callApi("/auth/verify-otp", {
    method: "POST",
    body: { email: "estimator@example.test", otp: "000000" },
  });
  assert.equal(throttledVerification.response.status, 429);
});
