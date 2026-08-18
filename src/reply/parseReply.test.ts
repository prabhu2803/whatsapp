import assert from "node:assert/strict";
import test from "node:test";
import { parseReply, parseTimeExpression } from "./parseReply";

test("parses N-send", () => {
  assert.deepEqual(parseReply("3-send"), { type: "send", number: 3 });
  assert.deepEqual(parseReply("  12-send  "), { type: "send", number: 12 });
});

test("parses N-edit with trailing text", () => {
  assert.deepEqual(parseReply("2-edit Approved, please proceed"), {
    type: "edit",
    number: 2,
    text: "Approved, please proceed",
  });
});

test("parses N-skip", () => {
  assert.deepEqual(parseReply("5-skip"), { type: "skip", number: 5 });
});

test("parses bare catch me up", () => {
  assert.deepEqual(parseReply("catch me up"), { type: "catch_up" });
  assert.deepEqual(parseReply("Catch Me Up"), { type: "catch_up" });
});

test("parses catch me up since <time>", () => {
  const now = new Date("2026-08-18T15:30:00");
  const result = parseReply("catch me up since 2pm", now);
  assert.equal(result.type, "catch_up");
  if (result.type === "catch_up") {
    assert.equal(result.since?.getHours(), 14);
    assert.equal(result.since?.getMinutes(), 0);
  }
});

test("unrecognized text is unknown", () => {
  assert.deepEqual(parseReply("hey what's up"), { type: "unknown", raw: "hey what's up" });
});

test("parseTimeExpression handles am/pm and 24h formats", () => {
  const now = new Date("2026-08-18T15:30:00");
  assert.equal(parseTimeExpression("2pm", now)?.getHours(), 14);
  assert.equal(parseTimeExpression("9am", now)?.getHours(), 9);
  assert.equal(parseTimeExpression("14:00", now)?.getHours(), 14);
  assert.equal(parseTimeExpression("2:30pm", now)?.getMinutes(), 30);
});

test("parseTimeExpression rolls back to yesterday if time is still ahead of now", () => {
  const now = new Date("2026-08-18T08:00:00");
  const result = parseTimeExpression("2pm", now);
  assert.equal(result?.getDate(), 17);
});

test("parseTimeExpression returns null for garbage", () => {
  assert.equal(parseTimeExpression("whenever"), null);
});
