import assert from "node:assert/strict";
import test from "node:test";
import { isNoise } from "./noiseFilter";

test("filters short acks", () => {
  assert.equal(isNoise("ok", "NORMAL"), true);
  assert.equal(isNoise("Thanks!", "NORMAL"), true);
  assert.equal(isNoise("thank you", "NORMAL"), true);
  assert.equal(isNoise("Good morning", "NORMAL"), true);
});

test("filters emoji-only messages", () => {
  assert.equal(isNoise("👍", "NORMAL"), true);
  assert.equal(isNoise("🙏🙏🙏", "NORMAL"), true);
});

test("filters empty / media-only messages", () => {
  assert.equal(isNoise("", "NORMAL"), true);
  assert.equal(isNoise(null, "NORMAL"), true);
  assert.equal(isNoise(undefined, "NORMAL"), true);
});

test("does not filter substantive messages", () => {
  assert.equal(
    isNoise("Can we confirm ₹50,000 sponsorship for Friday's event?", "NORMAL"),
    false
  );
});

test("a 4-word sentence containing 'ok' as a word is not treated as a pure ack unless it matches exactly", () => {
  assert.equal(isNoise("ok let's do 5pm", "NORMAL"), false);
});

test("LOW priority groups filter short messages more aggressively", () => {
  assert.equal(isNoise("yeah sounds good to me", "LOW"), true);
  assert.equal(isNoise("yeah sounds good to me", "NORMAL"), false);
});

test("LOW priority groups still classify long messages", () => {
  assert.equal(
    isNoise("Can someone confirm the venue address for tomorrow's meeting please", "LOW"),
    false
  );
});
