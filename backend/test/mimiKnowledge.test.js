import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildMimiKnowledgeContext,
  getRelevantMimiSections,
} from "../src/services/mimiKnowledge.js";

const sectionTitlesFor = (messages) =>
  getRelevantMimiSections(messages).map((section) => section.title);

test("Mimi retrieves Product Master guidance for a Hinglish product question", () => {
  const messages = [
    { role: "user", text: "Product Master mein product kaise save karu?" },
  ];
  const titles = sectionTitlesFor(messages);

  assert.ok(titles.includes("Product Master: machines"));
  assert.match(buildMimiKnowledgeContext(messages), /Product Name and Price are required/);
});

test("Mimi retrieves category create and edit guidance", () => {
  const messages = [
    { role: "user", text: "Category kaise create aur edit karu?" },
  ];
  const titles = sectionTitlesFor(messages);

  assert.ok(titles.includes("Product categories"));
  assert.match(buildMimiKnowledgeContext(messages), /Save Category/);
  assert.match(buildMimiKnowledgeContext(messages), /Update Category/);
});

test("Mimi retrieves quotation creation and PDF guidance", () => {
  const messages = [
    { role: "user", text: "Estimate kaise banau aur PDF kaise nikalu?" },
  ];
  const titles = sectionTitlesFor(messages);

  assert.ok(titles.includes("Create and manage quotations"));
  assert.match(buildMimiKnowledgeContext(messages), /Save Quotation/);
  assert.match(buildMimiKnowledgeContext(messages), /Generate PDF/);
});

test("Mimi retrieves Sales Team guidance", () => {
  const messages = [
    { role: "user", text: "Sales team member kaise add ya edit karu?" },
  ];
  const titles = sectionTitlesFor(messages);

  assert.ok(titles.includes("Sales Team and Sales Estimates"));
  assert.match(buildMimiKnowledgeContext(messages), /Add salesperson/);
  assert.match(buildMimiKnowledgeContext(messages), /Save changes/);
});

test("Mimi retrieves role distinctions for members and estimators", () => {
  const messages = [
    { role: "user", text: "Members aur estimators mein kya difference hai?" },
  ];
  const titles = sectionTitlesFor(messages);

  assert.ok(titles.includes("Members, Estimators, roles, and accounts"));
  assert.match(buildMimiKnowledgeContext(messages), /app login accounts/);
  assert.match(buildMimiKnowledgeContext(messages), /quotation signatories/);
});

test("Mimi distinguishes app Members from the Sales Team directory", () => {
  const messages = [
    { role: "user", text: "Members aur Sales Team mein kya difference hai?" },
  ];
  const titles = sectionTitlesFor(messages);
  const context = buildMimiKnowledgeContext(messages);

  assert.ok(titles.includes("Members, Estimators, roles, and accounts"));
  assert.ok(titles.includes("Sales Team and Sales Estimates"));
  assert.match(context, /app login accounts/);
  assert.match(context, /quotation signatories/);
});

test("Mimi uses earlier quotation context for an unclear step follow-up", () => {
  const messages = [
    { role: "user", text: "How do I create a quotation?" },
    {
      role: "assistant",
      text: "1. Open Create Quotation. 2. Fill Quotation Details and Customer Details. 3. Add machines.",
    },
    { role: "user", text: "Step 2 samajh nahi aaya, easy language mein samjhao." },
  ];

  const titles = sectionTitlesFor(messages);
  assert.ok(titles.includes("Create and manage quotations"));
  assert.match(buildMimiKnowledgeContext(messages), /Customer Details/);
});

test("Mimi does not attach an unrelated guide section when no terms match", () => {
  const messages = [{ role: "user", text: "What is the weather tomorrow?" }];

  assert.deepEqual(getRelevantMimiSections(messages), []);
  assert.match(buildMimiKnowledgeContext(messages), /No relevant verified guide section/);
});
