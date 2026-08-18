import { GroupPriority } from "../types";

// Common acks/fillers. Matched only after lowercasing and stripping trailing
// punctuation, and only when the whole message is short (<= 4 words) — a
// four-word sentence that happens to contain "ok" should still go through.
const ACK_PHRASES = new Set([
  "ok",
  "okay",
  "k",
  "kk",
  "thanks",
  "thank you",
  "thankyou",
  "ty",
  "noted",
  "good morning",
  "gm",
  "good night",
  "gn",
  "welcome",
  "no problem",
  "np",
  "sure",
  "yes",
  "yep",
  "yup",
  "no",
  "nope",
  "done",
  "got it",
  "roger",
  "received",
  "cool",
  "nice",
  "great",
  "super",
  "👍",
  "🙏",
]);

const EMOJI_ONLY_RE = /^[\p{Emoji_Presentation}\p{Extended_Pictographic}\s]+$/u;

/**
 * Cheap, no-LLM pre-filter. Returns true if the message can be skipped
 * entirely (never sent to the classifier).
 */
export function isNoise(text: string | undefined | null, groupPriority: GroupPriority): boolean {
  const trimmed = (text ?? "").trim();

  // No text at all (sticker, reaction, media-only) — nothing to triage.
  if (trimmed.length === 0) return true;

  if (EMOJI_ONLY_RE.test(trimmed)) return true;

  const normalized = trimmed.toLowerCase().replace(/[.!?]+$/, "");
  const wordCount = normalized.split(/\s+/).filter(Boolean).length;

  if (wordCount <= 4 && ACK_PHRASES.has(normalized)) return true;

  // LOW-priority groups get filtered harder: skip short messages even if
  // they aren't an exact ack match (e.g. "yeah sounds good to me").
  if (groupPriority === "LOW" && wordCount <= 8) return true;

  return false;
}
