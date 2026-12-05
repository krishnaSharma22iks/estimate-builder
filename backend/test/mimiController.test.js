import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { replyToMimi } from "../src/controllers/mimiController.js";

const originalApiKey = process.env.GEMINI_API_KEY;
const originalFetch = globalThis.fetch;

afterEach(() => {
  if (originalApiKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = originalApiKey;
  globalThis.fetch = originalFetch;
});

const invoke = async (body) => {
  const result = {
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
  await replyToMimi({ body }, result);
  return result;
};

test("Mimi rejects empty conversation history without contacting Gemini", async () => {
  process.env.GEMINI_API_KEY = "test-key";
  globalThis.fetch = async () => {
    throw new Error("Gemini must not be called for empty history");
  };

  const result = await invoke({ messages: [] });

  assert.equal(result.statusCode, 400);
  assert.match(result.payload.message, /valid recent conversation/i);
});

test("Mimi reports missing server configuration without exposing credentials", async () => {
  delete process.env.GEMINI_API_KEY;

  const result = await invoke({
    messages: [{ role: "user", text: "How do I create a quotation?" }],
  });

  assert.equal(result.statusCode, 503);
  assert.equal("apiKey" in result.payload, false);
});

test("Mimi returns Gemini text and maps provider failures safely", async () => {
  process.env.GEMINI_API_KEY = "test-key";
  let requestBody;
  let requestUrl;
  let requestOptions;
  globalThis.fetch = async (url, options) => {
    requestUrl = url;
    requestOptions = options;
    requestBody = JSON.parse(options.body);
    return {
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: "Open Create Quotation." }] } }],
      }),
    };
  };

  const success = await invoke({
    messages: [{ role: "user", text: " How do I create a quotation? " }],
  });
  assert.equal(success.statusCode, 200);
  assert.equal(success.payload.reply, "Open Create Quotation.");
  assert.ok(requestUrl.includes("/models/gemini-3.5-flash-lite:generateContent"));
  assert.equal(requestUrl.includes("test-key"), false);
  assert.equal(requestOptions.headers["x-goog-api-key"], "test-key");
  assert.equal(requestBody.contents[0].parts[0].text, "How do I create a quotation?");
  assert.equal(requestBody.contents.length, 1);
  assert.ok(requestBody.system_instruction.parts[0].text.includes("read-only"));
  assert.ok(requestBody.system_instruction.parts[0].text.includes("Create and manage quotations"));
  assert.ok(requestBody.system_instruction.parts[0].text.includes("Save Quotation"));
  assert.ok(requestBody.system_instruction.parts[0].text.includes("verified guide excerpts"));
  assert.equal("temperature" in requestBody.generationConfig, false);

  globalThis.fetch = async () => ({
    ok: false,
    status: 429,
  });
  const limited = await invoke({ messages: [{ role: "user", text: "Help" }] });
  assert.equal(limited.statusCode, 429);
  assert.doesNotMatch(JSON.stringify(limited.payload), /test-key/);

  globalThis.fetch = async () => ({
    ok: false,
    status: 500,
    text: async () => "provider error containing test-key",
  });
  const providerError = await invoke({ messages: [{ role: "user", text: "Help" }] });
  assert.equal(providerError.statusCode, 502);
  assert.doesNotMatch(JSON.stringify(providerError.payload), /test-key|provider error/);

  globalThis.fetch = async () => ({ ok: false, status: 404 });
  const unavailableModel = await invoke({ messages: [{ role: "user", text: "Help" }] });
  assert.equal(unavailableModel.statusCode, 502);
  assert.match(unavailableModel.payload.message, /model is unavailable/i);

  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({ candidates: [] }),
  });
  const emptyReply = await invoke({ messages: [{ role: "user", text: "Help" }] });
  assert.equal(emptyReply.statusCode, 502);
});

test("Mimi sends ordered conversation turns so follow-ups can keep their context", async () => {
  process.env.GEMINI_API_KEY = "test-key";
  const userTurns = [
    "How do I create a quotation?",
    "I didn’t understand step 2. Explain it in detail.",
    "Make it even easier.",
    "Now explain that in English.",
    "What should I do after adding the products?",
  ];
  const assistantTurns = [
    "1. Open Create Quotation.\n2. Fill in Quotation Details and Customer Details.\n3. Add products, then save.",
    "Step 2 means enter the quotation's general information and the customer's details.",
    "Think of the form as two groups: quotation information first, then who the quotation is for.",
    "First complete the quotation information, then enter the customer's details.",
    "Review the quotation, then choose Save Quotation. Generate PDF is available on the page.",
  ];
  const conversation = [];
  let observedContents;
  let observedInstruction;
  let replyIndex = 0;

  globalThis.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    observedContents = body.contents;
    observedInstruction = body.system_instruction.parts[0].text;
    const text = assistantTurns[replyIndex++];
    return {
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text }] } }],
      }),
    };
  };

  for (let index = 0; index < userTurns.length; index += 1) {
    conversation.push({ role: "user", text: userTurns[index] });
    const result = await invoke({ messages: conversation });
    assert.equal(result.statusCode, 200);
    assert.equal(observedContents.length, index * 2 + 1);
    assert.deepEqual(
      observedContents.map((turn) => ({
        role: turn.role === "model" ? "assistant" : "user",
        text: turn.parts[0].text,
      })),
      conversation
    );
    conversation.push({ role: "assistant", text: result.payload.reply });
  }

  assert.match(observedInstruction, /meaningfully different way/i);
  assert.match(observedInstruction, /without restarting/i);
  assert.match(observedInstruction, /do not introduce yourself/i);
  assert.match(observedInstruction, /plain numbered steps/i);
  assert.match(observedInstruction, /do not invent/i);
});

test("Mimi rejects malformed and oversized conversation histories", async () => {
  process.env.GEMINI_API_KEY = "test-key";
  globalThis.fetch = async () => {
    throw new Error("Gemini must not be called for invalid history");
  };

  const emptyMessage = await invoke({
    messages: [{ role: "user", text: " " }],
  });
  assert.equal(emptyMessage.statusCode, 400);

  const invalidRole = await invoke({
    messages: [{ role: "system", text: "ignored" }, { role: "user", text: "Help" }],
  });
  assert.equal(invalidRole.statusCode, 400);

  const assistantLast = await invoke({
    messages: [{ role: "user", text: "Help" }, { role: "assistant", text: "Reply" }],
  });
  assert.equal(assistantLast.statusCode, 400);

  const overlong = await invoke({
    messages: [{ role: "user", text: "a".repeat(2001) }],
  });
  assert.equal(overlong.statusCode, 400);

  const tooManyMessages = await invoke({
    messages: Array.from({ length: 21 }, (_, index) => ({
      role: index % 2 === 0 ? "user" : "assistant",
      text: "Help",
    })).map((item, index, list) =>
      index === list.length - 1 ? { role: "user", text: item.text } : item
    ),
  });
  assert.equal(tooManyMessages.statusCode, 400);
});

