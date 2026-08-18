import { config } from "./config";
import { WhatsAppConnector } from "./connector/whatsapp";
import { getGroupPriority } from "./groupConfig/groupPriority";
import { appendGroupContext, getGroupContext } from "./pipeline/context";
import { classifyMessage } from "./pipeline/classify";
import { isNoise } from "./pipeline/noiseFilter";
import { extractEntities } from "./pipeline/regexExtract";
import { routeCommand } from "./reply/routeReply";
import { parseReply } from "./reply/parseReply";
import { insertActionItem, insertAuditLog, insertMessage, markMessageProcessed } from "./store/db";
import { IncomingMessage } from "./types";

/** Maps a raw WAHA webhook body to our internal message shape, or null if it's not a chat message event. */
export function toIncomingMessage(wahaPayload: any): IncomingMessage | null {
  if (wahaPayload?.event && wahaPayload.event !== "message" && wahaPayload.event !== "message.any") {
    return null;
  }
  const payload = wahaPayload?.payload;
  const chatId: string | undefined = payload?.from;
  if (!chatId) return null;

  const isGroup = chatId.endsWith("@g.us");

  return {
    id: payload.id ?? `${chatId}-${payload.timestamp}`,
    chatId,
    isGroup,
    fromMe: Boolean(payload.fromMe),
    senderId: isGroup ? payload.author ?? chatId : chatId,
    senderName: payload._data?.notifyName ?? (isGroup ? payload.author : undefined),
    text: payload.body ?? "",
    timestamp:
      typeof payload.timestamp === "number" ? payload.timestamp : Math.floor(Date.now() / 1000),
  };
}

export async function handleIncomingMessage(
  connector: WhatsAppConnector,
  msg: IncomingMessage
): Promise<void> {
  const isAssistantChat = config.assistantChatId !== "" && msg.chatId === config.assistantChatId;

  if (isAssistantChat) {
    // Only the user's own typed text in the "Message Yourself" chat is a
    // command; ignore anything else (e.g. our own outgoing digest echoing
    // back through the webhook also arrives with fromMe=true, but it won't
    // match a recognized command shape below).
    if (!msg.fromMe) return;
    const command = parseReply(msg.text);
    if (command.type === "unknown") return;
    await routeCommand(connector, command);
    return;
  }

  if (!msg.isGroup) return; // v1 only triages group chats
  if (msg.fromMe) return; // don't triage the user's own sent messages

  const groupName = msg.chatName ?? (await connector.resolveGroupName?.(msg.chatId)) ?? msg.chatId;

  insertMessage({
    id: msg.id,
    group_id: msg.chatId,
    group_name: groupName,
    sender_id: msg.senderId,
    sender_name: msg.senderName ?? null,
    text: msg.text,
    timestamp: msg.timestamp,
  });

  const groupPriority = getGroupPriority(msg.chatId);

  if (isNoise(msg.text, groupPriority)) {
    markMessageProcessed(msg.id, false);
    return;
  }

  const entities = extractEntities(msg.text);
  const rollingSummary = getGroupContext(msg.chatId);
  const senderLabel = msg.senderName ?? msg.senderId;

  let result;
  try {
    result = await classifyMessage({
      messageText: msg.text,
      groupName,
      senderName: senderLabel,
      entities,
      rollingSummary,
    });
  } catch (err) {
    console.error("classification failed", err);
    markMessageProcessed(msg.id, false);
    return;
  }

  markMessageProcessed(msg.id, result.action_required);
  appendGroupContext(msg.chatId, senderLabel, msg.text);

  if (result.action_required) {
    const actionItemId = insertActionItem({
      message_id: msg.id,
      group_id: msg.chatId,
      group_name: groupName,
      category: result.category,
      priority: result.priority,
      summary: result.summary,
      suggested_reply: result.suggested_reply,
    });
    insertAuditLog(actionItemId, "AI_GENERATED", JSON.stringify(result));
  }
}
