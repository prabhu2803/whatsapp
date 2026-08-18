export type GroupPriority = "CRITICAL" | "HIGH" | "NORMAL" | "LOW";

export type ActionPriority = "HIGH" | "MEDIUM" | "LOW";

export type ActionCategory =
  | "approval"
  | "scheduling"
  | "payment"
  | "quotation"
  | "business_opportunity"
  | "follow_up"
  | "introduction"
  | "complaint"
  | "information_request"
  | "event"
  | "reminder"
  | "other";

export type ActionItemStatus = "PENDING" | "SENT" | "SKIPPED" | "EDITED_SENT";

export interface Group {
  id: string;
  name: string;
}

export interface Participant {
  id: string;
  name?: string;
}

export interface IncomingMessage {
  id: string;
  chatId: string;
  chatName?: string;
  isGroup: boolean;
  fromMe: boolean;
  senderId: string;
  senderName?: string;
  text: string;
  /** epoch seconds */
  timestamp: number;
}

export interface ExtractedEntities {
  phones: string[];
  emails: string[];
  amounts: string[];
  dateHints: string[];
}

export interface ClassificationResult {
  action_required: boolean;
  category: ActionCategory | string;
  priority: ActionPriority;
  summary: string;
  suggested_reply: string;
  confidence: number;
}

export interface MessageRow {
  id: string;
  group_id: string;
  group_name: string | null;
  sender_id: string | null;
  sender_name: string | null;
  text: string | null;
  timestamp: number;
  processed: number;
  action_required: number;
}

export interface ActionItemRow {
  id: number;
  message_id: string;
  group_id: string;
  group_name: string | null;
  category: string;
  priority: ActionPriority;
  summary: string;
  suggested_reply: string;
  status: ActionItemStatus;
  final_reply: string | null;
  created_at: number;
  resolved_at: number | null;
}

export type AuditEvent =
  | "AI_GENERATED"
  | "USER_EDITED"
  | "SENT"
  | "SKIPPED"
  | "SEND_FAILED";
