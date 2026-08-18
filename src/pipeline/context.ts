import { db } from "../store/db";

// Rolling per-group context kept as a bounded window of "sender: text" lines
// rather than an LLM-summarized blob — cheap to maintain, and gives the
// classifier real recent messages instead of a lossy paraphrase.
const MAX_CHARS = 2000;

export function getGroupContext(groupId: string): string {
  const row = db
    .prepare(`SELECT rolling_summary FROM group_context WHERE group_id = ?`)
    .get(groupId) as { rolling_summary: string } | undefined;
  return row?.rolling_summary ?? "";
}

export function appendGroupContext(groupId: string, senderLabel: string, text: string): void {
  const existing = getGroupContext(groupId);
  const line = `${senderLabel}: ${text}`;
  let updated = existing ? `${existing}\n${line}` : line;

  if (updated.length > MAX_CHARS) {
    updated = updated.slice(updated.length - MAX_CHARS);
    const firstNewline = updated.indexOf("\n");
    if (firstNewline > 0) updated = updated.slice(firstNewline + 1);
  }

  const now = Math.floor(Date.now() / 1000);
  db.prepare(
    `INSERT INTO group_context (group_id, rolling_summary, last_updated)
     VALUES (?, ?, ?)
     ON CONFLICT(group_id) DO UPDATE SET rolling_summary = excluded.rolling_summary, last_updated = excluded.last_updated`
  ).run(groupId, updated, now);
}
