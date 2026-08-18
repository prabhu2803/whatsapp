import assert from "node:assert/strict";
import test from "node:test";
import { parseClassification } from "./classify";

test("parses a well-formed classification response", () => {
  const raw = JSON.stringify({
    action_required: true,
    category: "payment",
    priority: "HIGH",
    summary: "Approval requested for ₹50,000 sponsorship.",
    suggested_reply: "Approved. Please proceed with the sponsorship.",
    confidence: 0.92,
  });
  const result = parseClassification(raw);
  assert.equal(result.action_required, true);
  assert.equal(result.priority, "HIGH");
  assert.equal(result.confidence, 0.92);
});

test("extracts JSON even with surrounding prose", () => {
  const raw = `Sure, here is the classification:\n${JSON.stringify({
    action_required: false,
    category: "other",
    priority: "LOW",
    summary: "FYI announcement.",
    suggested_reply: "",
    confidence: 0.5,
  })}\nLet me know if you need anything else.`;
  const result = parseClassification(raw);
  assert.equal(result.action_required, false);
});

test("throws when action_required is missing", () => {
  assert.throws(() => parseClassification(JSON.stringify({ priority: "LOW" })));
});

test("throws when priority is invalid", () => {
  assert.throws(() =>
    parseClassification(JSON.stringify({ action_required: true, priority: "URGENT" }))
  );
});

test("throws when there is no JSON at all", () => {
  assert.throws(() => parseClassification("not json"));
});
