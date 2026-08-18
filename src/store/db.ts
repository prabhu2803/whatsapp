import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { config } from "../config";
import {
  ActionItemRow,
  ActionItemStatus,
  ActionPriority,
  AuditEvent,
  MessageRow,
} from "../types";

const dir = path.dirname(config.dbPath);
if (dir && dir !== "." && !fs.existsSync(dir)) {
  fs.mkdirSync(dir, { recursive: true });
}

export const db = new Database(config.dbPath);
db.pragma("journal_mode = WAL");

db.exec(`
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  group_id TEXT,
  group_name TEXT,
  sender_id TEXT,
  sender_name TEXT,
  text TEXT,
  timestamp INTEGER,
  processed INTEGER DEFAULT 0,
  action_required INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS action_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id TEXT,
  group_id TEXT,
  group_name TEXT,
  category TEXT,
  priority TEXT,
  summary TEXT,
  suggested_reply TEXT,
  status TEXT DEFAULT 'PENDING',
  final_reply TEXT,
  created_at INTEGER,
  resolved_at INTEGER
);

CREATE TABLE IF NOT EXISTS group_context (
  group_id TEXT PRIMARY KEY,
  rolling_summary TEXT,
  last_updated INTEGER
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action_item_id INTEGER,
  event TEXT,
  detail TEXT,
  timestamp INTEGER
);

-- Short-lived numeric-id -> action_item mapping so WhatsApp replies can stay
-- short ("3-send" instead of a UUID). Cleared and rebuilt on every digest send.
CREATE TABLE IF NOT EXISTS digest_map (
  number INTEGER PRIMARY KEY,
  action_item_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_action_items_status ON action_items(status);
CREATE INDEX IF NOT EXISTS idx_messages_group_id ON messages(group_id);
`);

export function insertMessage(msg: {
  id: string;
  group_id: string;
  group_name: string | null;
  sender_id: string | null;
  sender_name: string | null;
  text: string | null;
  timestamp: number;
}): void {
  db.prepare(
    `INSERT OR IGNORE INTO messages (id, group_id, group_name, sender_id, sender_name, text, timestamp)
     VALUES (@id, @group_id, @group_name, @sender_id, @sender_name, @text, @timestamp)`
  ).run(msg);
}

export function markMessageProcessed(id: string, actionRequired: boolean): void {
  db.prepare(`UPDATE messages SET processed = 1, action_required = ? WHERE id = ?`).run(
    actionRequired ? 1 : 0,
    id
  );
}

export function getMessageById(id: string): MessageRow | undefined {
  return db.prepare(`SELECT * FROM messages WHERE id = ?`).get(id) as MessageRow | undefined;
}

export function insertActionItem(item: {
  message_id: string;
  group_id: string;
  group_name: string | null;
  category: string;
  priority: ActionPriority;
  summary: string;
  suggested_reply: string;
}): number {
  const now = Math.floor(Date.now() / 1000);
  const result = db
    .prepare(
      `INSERT INTO action_items
        (message_id, group_id, group_name, category, priority, summary, suggested_reply, status, created_at)
       VALUES (@message_id, @group_id, @group_name, @category, @priority, @summary, @suggested_reply, 'PENDING', @created_at)`
    )
    .run({ ...item, created_at: now });
  return Number(result.lastInsertRowid);
}

export function getActionItemById(id: number): ActionItemRow | undefined {
  return db.prepare(`SELECT * FROM action_items WHERE id = ?`).get(id) as ActionItemRow | undefined;
}

export function updateActionItemStatus(
  id: number,
  status: ActionItemStatus,
  finalReply: string | null
): void {
  const resolvedAt = status === "PENDING" ? null : Math.floor(Date.now() / 1000);
  db.prepare(
    `UPDATE action_items SET status = ?, final_reply = ?, resolved_at = ? WHERE id = ?`
  ).run(status, finalReply, resolvedAt, id);
}

export type ActionItemWithMessage = ActionItemRow & {
  sender_name: string | null;
  original_text: string | null;
};

export function getPendingActionItems(sinceTs?: number): ActionItemWithMessage[] {
  const base = `
    SELECT ai.*, m.sender_name as sender_name, m.text as original_text
    FROM action_items ai
    LEFT JOIN messages m ON m.id = ai.message_id
    WHERE ai.status = 'PENDING'
  `;
  if (sinceTs !== undefined) {
    return db
      .prepare(`${base} AND ai.created_at >= ? ORDER BY ai.created_at ASC`)
      .all(sinceTs) as ActionItemWithMessage[];
  }
  return db.prepare(`${base} ORDER BY ai.created_at ASC`).all() as ActionItemWithMessage[];
}

export function insertAuditLog(
  actionItemId: number,
  event: AuditEvent,
  detail: string | null
): void {
  db.prepare(
    `INSERT INTO audit_logs (action_item_id, event, detail, timestamp) VALUES (?, ?, ?, ?)`
  ).run(actionItemId, event, detail, Math.floor(Date.now() / 1000));
}

export function clearDigestMap(): void {
  db.prepare(`DELETE FROM digest_map`).run();
}

export function setDigestMapEntry(number: number, actionItemId: number): void {
  db.prepare(
    `INSERT OR REPLACE INTO digest_map (number, action_item_id, created_at) VALUES (?, ?, ?)`
  ).run(number, actionItemId, Math.floor(Date.now() / 1000));
}

export function getDigestMapEntry(number: number): number | undefined {
  const row = db.prepare(`SELECT action_item_id FROM digest_map WHERE number = ?`).get(number) as
    | { action_item_id: number }
    | undefined;
  return row?.action_item_id;
}
