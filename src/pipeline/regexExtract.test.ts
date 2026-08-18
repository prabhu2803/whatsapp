import assert from "node:assert/strict";
import test from "node:test";
import { extractEntities } from "./regexExtract";

test("extracts phone numbers", () => {
  const { phones } = extractEntities("call me at 9876543210 or +91 9876543210");
  assert.deepEqual(phones, ["9876543210", "+91 9876543210"]);
});

test("extracts emails", () => {
  const { emails } = extractEntities("reach ramesh@example.com for details");
  assert.deepEqual(emails, ["ramesh@example.com"]);
});

test("extracts INR amounts", () => {
  const { amounts } = extractEntities("Can we confirm ₹50,000 sponsorship, or 2 lakh budget?");
  assert.deepEqual(amounts, ["₹50,000", "2 lakh"]);
});

test("extracts date hints", () => {
  const { dateHints } = extractEntities("Need this before 5pm tomorrow, or by friday");
  assert.deepEqual(dateHints, ["before 5pm", "tomorrow", "friday"]);
});

test("returns empty arrays for plain text", () => {
  const entities = extractEntities("see you at the meeting");
  assert.deepEqual(entities, { phones: [], emails: [], amounts: [], dateHints: [] });
});

test("handles null/undefined input", () => {
  assert.deepEqual(extractEntities(null), { phones: [], emails: [], amounts: [], dateHints: [] });
  assert.deepEqual(extractEntities(undefined), {
    phones: [],
    emails: [],
    amounts: [],
    dateHints: [],
  });
});
