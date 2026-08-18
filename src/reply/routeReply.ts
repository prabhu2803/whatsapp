import { WhatsAppConnector } from "../connector/whatsapp";
import { catchMeUp, sendScheduledDigest } from "../delivery/digest";
import { sendToAssistantChat } from "../delivery/sendToAssistantChat";
import {
  getActionItemById,
  getDigestMapEntry,
  getMessageById,
  insertAuditLog,
  updateActionItemStatus,
} from "../store/db";
import { ParsedCommand } from "./parseReply";

export async function routeCommand(
  connector: WhatsAppConnector,
  command: ParsedCommand
): Promise<void> {
  switch (command.type) {
    case "send":
      await handleSend(connector, command.number);
      return;
    case "edit":
      await handleSend(connector, command.number, command.text);
      return;
    case "skip":
      await handleSkip(connector, command.number);
      return;
    case "catch_up":
      await (command.since ? catchMeUp(connector, command.since) : sendScheduledDigest(connector));
      return;
    case "unknown":
      return; // not a recognized command — ignore rather than spamming the user
  }
}

async function handleSend(
  connector: WhatsAppConnector,
  number: number,
  overrideText?: string
): Promise<void> {
  const actionItemId = getDigestMapEntry(number);
  if (!actionItemId) {
    await sendToAssistantChat(connector, `No item [${number}] in the current digest.`);
    return;
  }

  const actionItem = getActionItemById(actionItemId);
  if (!actionItem) return;

  const text = overrideText ?? actionItem.suggested_reply;

  try {
    const originalMessage = getMessageById(actionItem.message_id);
    if (originalMessage) {
      await connector.replyTo(actionItem.group_id, originalMessage.id, text);
    } else {
      await connector.sendText(actionItem.group_id, text);
    }

    const status = overrideText ? "EDITED_SENT" : "SENT";
    updateActionItemStatus(actionItem.id, status, text);
    insertAuditLog(actionItem.id, overrideText ? "USER_EDITED" : "SENT", text);
    await sendToAssistantChat(connector, `[${number}] sent.`);
  } catch (err) {
    insertAuditLog(actionItem.id, "SEND_FAILED", String(err));
    await sendToAssistantChat(
      connector,
      `[${number}] failed to send: ${err instanceof Error ? err.message : String(err)}`
    );
  }
}

async function handleSkip(connector: WhatsAppConnector, number: number): Promise<void> {
  const actionItemId = getDigestMapEntry(number);
  if (!actionItemId) {
    await sendToAssistantChat(connector, `No item [${number}] in the current digest.`);
    return;
  }

  updateActionItemStatus(actionItemId, "SKIPPED", null);
  insertAuditLog(actionItemId, "SKIPPED", null);
  await sendToAssistantChat(connector, `[${number}] skipped.`);
}
