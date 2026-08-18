import { ExtractedEntities } from "../types";

const PHONE_RE = /(\+91[\-\s]?)?[6-9]\d{9}/g;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const INR_RE = /₹\s?[\d,]+|Rs\.?\s?[\d,]+|(\d+(\.\d+)?)\s?(lakh|crore)/gi;
const DATE_HINTS_RE =
  /\b(today|tomorrow|tonight|next\s+\w+|before\s+\d{1,2}\s?(am|pm)|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}\/\d{1,2})\b/gi;

function matchAll(re: RegExp, text: string): string[] {
  const matches = text.match(re);
  if (!matches) return [];
  return Array.from(new Set(matches.map((m) => m.trim()))).filter(Boolean);
}

/**
 * Deterministic entity extraction that runs before the LLM call, so the
 * classifier gets pre-parsed context instead of re-deriving numbers/dates.
 */
export function extractEntities(text: string | undefined | null): ExtractedEntities {
  const safe = text ?? "";
  return {
    phones: matchAll(PHONE_RE, safe),
    emails: matchAll(EMAIL_RE, safe),
    amounts: matchAll(INR_RE, safe),
    dateHints: matchAll(DATE_HINTS_RE, safe),
  };
}
