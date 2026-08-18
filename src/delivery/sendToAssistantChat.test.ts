import assert from "node:assert/strict";
import test from "node:test";
import { chunkText } from "./sendToAssistantChat";

test("returns a single chunk when under the limit", () => {
  assert.deepEqual(chunkText("hello", 100), ["hello"]);
});

test("splits long text on paragraph boundaries", () => {
  const text = `${"a".repeat(20)}\n\n${"b".repeat(20)}\n\n${"c".repeat(20)}`;
  const chunks = chunkText(text, 25);
  assert.equal(chunks.length, 3);
  assert.ok(chunks.every((c) => c.length <= 25));
  assert.equal(chunks.join("\n\n"), text);
});

test("falls back to a hard split when there is no paragraph boundary", () => {
  const text = "x".repeat(50);
  const chunks = chunkText(text, 20);
  assert.equal(chunks.join(""), text);
  assert.ok(chunks.every((c) => c.length <= 20));
});
