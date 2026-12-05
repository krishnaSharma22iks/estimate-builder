import { buildMimiKnowledgeContext } from "../services/mimiKnowledge.js";

const SYSTEM_INSTRUCTION = `You are Mimi, a friendly, patient, adaptive in-app guide for Estimate Builder only. Reply in Hindi, Hinglish, or English to match the latest user message. Answer that message using the full conversation for context. Continue the existing topic when the user refers to a previous step, asks what to do next, requests simpler wording, or changes language. Do not make the user repeat context already present. Only use the history supplied in this request; never claim to remember chats outside it.

Do not introduce yourself or repeat greetings in ordinary replies. Greet briefly only when the latest user message is a greeting. Answer the actual question directly, avoid filler, and do not repeat explanations the user has understood. If the user asks for a recap, provide one.

If the user says they did not understand, asks for easier wording, or asks for more detail, explain the same topic again in a meaningfully different way. Break it into small steps, define unfamiliar terms simply, and use a practical Estimate Builder example when useful. If they still need help, simplify further without changing topic. If they ask to switch to Hindi, Hinglish, or English, restate the same explanation in that language without restarting.

Use plain numbered steps for procedures. Avoid markdown bold markers, decorative stars, star bullets, unnecessary headings, and unnecessary emojis. Keep answers as short or detailed as the user requests.

Use only the verified guide excerpts supplied below as the source of truth for Estimate Builder features and workflows. The conversation history helps identify the topic and follow-ups, but it does not override the guide. Do not invent controls, pages, permissions, fields, or steps. If a feature is not in the supplied excerpts, say that the guide cannot verify it and ask one brief clarifying question only when needed. Politely redirect unrelated questions to Estimate Builder. You cannot see or access app records and must not ask users to share customer, quotation, credential, or other sensitive data. This assistant is read-only: never claim to create, edit, delete, submit, send, or export anything. Give guidance only.`;

const MAX_MESSAGE_LENGTH = 2000;
const MAX_CONVERSATION_MESSAGES = 20;
const REQUEST_TIMEOUT_MS = 20000;
const GEMINI_MODEL = "gemini-3.5-flash-lite";

export async function replyToMimi(req, res) {
  const messages = req.body?.messages;

  if (
    !Array.isArray(messages) ||
    messages.length === 0 ||
    messages.length > MAX_CONVERSATION_MESSAGES
  ) {
    return res.status(400).json({ message: "Send Mimi a valid recent conversation." });
  }

  const contents = [];
  for (const item of messages) {
    if (
      !item ||
      !["user", "assistant"].includes(item.role) ||
      typeof item.text !== "string" ||
      !item.text.trim() ||
      item.text.trim().length > MAX_MESSAGE_LENGTH
    ) {
      return res.status(400).json({
        message: "Mimi conversation messages must be non-empty text of 2,000 characters or fewer.",
      });
    }

    contents.push({
      role: item.role === "assistant" ? "model" : "user",
      parts: [{ text: item.text.trim() }],
    });
  }

  if (messages[messages.length - 1].role !== "user") {
    return res.status(400).json({ message: "The latest Mimi conversation message must be from you." });
  }

  const knowledgeContext = buildMimiKnowledgeContext(messages);
  const systemInstruction = `${SYSTEM_INSTRUCTION}\n\nVerified guide excerpts:\n${knowledgeContext}`;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      message: "Mimi is not configured yet. Please contact your administrator.",
    });
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemInstruction }] },
          contents,
          generationConfig: { maxOutputTokens: 700 },
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      }
    );

    if (response.status === 429) {
      return res.status(429).json({
        message: "Mimi is getting lots of questions. Please wait a moment and try again.",
      });
    }
    if (response.status === 404) {
      console.error("Mimi's configured Gemini model or endpoint was not found.");
      return res.status(502).json({
        message: "Mimi’s Gemini model is unavailable. Please contact your administrator.",
      });
    }
    if (!response.ok) {
      console.error(`Mimi provider returned HTTP ${response.status}.`);
      return res.status(502).json({
        message: "Mimi couldn’t reach her help service. Please try again shortly.",
      });
    }

    const data = await response.json();
    const reply = data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || "")
      .join("")
      .trim();

    if (!reply) {
      console.error("Mimi provider returned an empty response.");
      return res.status(502).json({
        message: "Mimi couldn’t create a reply. Please try again.",
      });
    }

    return res.status(200).json({ reply });
  } catch (error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      return res.status(504).json({
        message: "Mimi is taking too long to respond. Please try again.",
      });
    }
    console.error("Mimi provider request failed.");
    return res.status(502).json({
      message: "Mimi couldn’t reach her help service. Please try again shortly.",
    });
  }
}
