import { readFileSync } from "node:fs";

const GUIDE = readFileSync(
  new URL("../knowledge/estimate-builder-guide.md", import.meta.url),
  "utf8"
);
const MAX_CONTEXT_SECTIONS = 4;
const MAX_CONTEXT_CHARACTERS = 9000;

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "but", "by", "do", "for",
  "from", "how", "i", "in", "is", "it", "mein", "me", "my", "of", "on",
  "or", "please", "the", "this", "to", "what", "when", "where", "which",
  "with", "you", "your", "kaise", "kya", "hai", "ka", "ki", "ko", "mein",
  "mujhe", "batao", "samjhao", "karo",
]);

const tokenize = (value) =>
  String(value || "")
    .toLowerCase()
    .match(/[a-z0-9\u0900-\u097f]+/g)
    ?.filter((term) => term.length > 1 && !STOP_WORDS.has(term)) || [];

const parseSections = (content) => {
  const sections = [];
  let current = null;

  for (const line of content.split(/\r?\n/)) {
    const heading = line.match(/^##\s+(.+?)\s*$/);
    if (heading) {
      if (current) sections.push(current);
      current = { title: heading[1], lines: [] };
    } else if (current) {
      current.lines.push(line);
    }
  }
  if (current) sections.push(current);

  return sections.map(({ title, lines }) => ({
    title,
    text: lines.join("\n").trim(),
    tokens: new Set(tokenize(`${title}\n${lines.join("\n")}`)),
  }));
};

const GUIDE_SECTIONS = parseSections(GUIDE);
if (GUIDE_SECTIONS.length === 0) {
  throw new Error("Mimi knowledge guide contains no sections.");
}

export function getRelevantMimiSections(messages) {
  const recentMessages = (Array.isArray(messages) ? messages : []).slice(-8);
  const queryWeights = new Map();

  recentMessages.forEach((message, index) => {
    const recency = 1 + index / Math.max(recentMessages.length, 1);
    const roleWeight = message?.role === "user" ? 2 : 1;
    for (const term of tokenize(message?.text)) {
      queryWeights.set(
        term,
        (queryWeights.get(term) || 0) + roleWeight * recency
      );
    }
  });

  if (queryWeights.size === 0) return [];

  const ranked = GUIDE_SECTIONS.map((section, index) => {
    let score = 0;
    const titleTokens = new Set(tokenize(section.title));
    for (const [term, weight] of queryWeights) {
      if (section.tokens.has(term)) {
        score += weight * (titleTokens.has(term) ? 3 : 1);
      }
    }
    return { ...section, score, index };
  })
    .filter((section) => section.score > 0)
    .sort((left, right) => right.score - left.score || left.index - right.index);

  const selected = [];
  let characterCount = 0;
  for (const section of ranked) {
    if (selected.length >= MAX_CONTEXT_SECTIONS) break;
    const excerpt = `## ${section.title}\n${section.text}`;
    if (characterCount + excerpt.length > MAX_CONTEXT_CHARACTERS) continue;
    selected.push({ title: section.title, text: section.text });
    characterCount += excerpt.length;
  }

  return selected;
}

export function buildMimiKnowledgeContext(messages) {
  const sections = getRelevantMimiSections(messages);
  if (sections.length === 0) {
    return "No relevant verified guide section was found for this question.";
  }

  return sections
    .map((section) => `## ${section.title}\n${section.text}`)
    .join("\n\n");
}
