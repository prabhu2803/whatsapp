import { ActionItemWithMessage } from "../store/db";

const PRIORITY_EMOJI: Record<string, string> = {
  HIGH: "🔴",
  MEDIUM: "🟡",
  LOW: "🟢",
};

export interface DigestEntry {
  number: number;
  actionItem: ActionItemWithMessage;
}

export function formatDigestEntry(entry: DigestEntry): string {
  const { number, actionItem } = entry;
  const emoji = PRIORITY_EMOJI[actionItem.priority] ?? "⚪";
  const who = [actionItem.group_name ?? actionItem.group_id, actionItem.sender_name]
    .filter(Boolean)
    .join(" — ");

  const lines = [`${emoji} [${number}] ${who}`];
  if (actionItem.original_text) lines.push(`"${actionItem.original_text}"`);
  lines.push(`→ ${actionItem.summary}`);
  lines.push(`Suggested: "${actionItem.suggested_reply}"`);
  lines.push("");
  lines.push(`Reply: ${number}-send / ${number}-edit <text> / ${number}-skip`);
  return lines.join("\n");
}

export function formatDigest(entries: DigestEntry[]): string {
  if (entries.length === 0) return "No pending items. You are caught up.";
  const header = `You have ${entries.length} item${entries.length === 1 ? "" : "s"} that may need a response:`;
  return [header, ...entries.map(formatDigestEntry)].join("\n\n");
}
