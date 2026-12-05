import { API_BASE_URL, apiFetch } from "./api.js";

export async function sendMimiMessage(messages) {
  const response = await apiFetch(`${API_BASE_URL}/mimi`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || "Mimi couldn’t respond. Please try again.");
  }

  if (typeof data.reply !== "string" || !data.reply.trim()) {
    throw new Error("Mimi sent an empty reply. Please try again.");
  }

  return data.reply;
}
