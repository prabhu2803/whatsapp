export type ParsedCommand =
  | { type: "send"; number: number }
  | { type: "edit"; number: number; text: string }
  | { type: "skip"; number: number }
  | { type: "catch_up"; since?: Date }
  | { type: "unknown"; raw: string };

const SEND_RE = /^(\d+)-send$/i;
const EDIT_RE = /^(\d+)-edit\s+([\s\S]+)$/i;
const SKIP_RE = /^(\d+)-skip$/i;
const CATCH_UP_RE = /^catch me up(?:\s+since\s+(.+))?$/i;

export function parseReply(rawText: string, now: Date = new Date()): ParsedCommand {
  const text = rawText.trim();

  const sendMatch = text.match(SEND_RE);
  if (sendMatch) return { type: "send", number: Number(sendMatch[1]) };

  const editMatch = text.match(EDIT_RE);
  if (editMatch) return { type: "edit", number: Number(editMatch[1]), text: editMatch[2].trim() };

  const skipMatch = text.match(SKIP_RE);
  if (skipMatch) return { type: "skip", number: Number(skipMatch[1]) };

  const catchUpMatch = text.match(CATCH_UP_RE);
  if (catchUpMatch) {
    const sinceText = catchUpMatch[1]?.trim();
    if (!sinceText) return { type: "catch_up" };
    const since = parseTimeExpression(sinceText, now);
    return since ? { type: "catch_up", since } : { type: "unknown", raw: rawText };
  }

  return { type: "unknown", raw: rawText };
}

/**
 * Parses simple clock-time expressions ("2pm", "2:30pm", "14:00", "9am")
 * relative to `now`. Rolls back to yesterday if the resulting time is still
 * in the future (so "since 2pm" said at 10am means yesterday 2pm... actually
 * means the most recent 2pm, i.e. today if already past, else stays today
 * only when in the past).
 */
export function parseTimeExpression(expr: string, now: Date = new Date()): Date | null {
  const cleaned = expr.trim().toLowerCase();
  const match = cleaned.match(/^(\d{1,2})(?::(\d{2}))?\s?(am|pm)?$/);
  if (!match) return null;

  let hour = Number(match[1]);
  const minute = match[2] ? Number(match[2]) : 0;
  const meridiem = match[3];

  if (meridiem === "pm" && hour < 12) hour += 12;
  if (meridiem === "am" && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;

  const result = new Date(now);
  result.setHours(hour, minute, 0, 0);
  if (result.getTime() > now.getTime()) {
    result.setDate(result.getDate() - 1);
  }
  return result;
}
