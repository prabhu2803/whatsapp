import { config } from "../config";
import { WhatsAppConnector } from "../connector/whatsapp";

const MAX_CHUNK = 3500;

/** Splits on paragraph breaks where possible so a long digest doesn't get cut mid-item. */
export function chunkText(text: string, maxLen: number = MAX_CHUNK): string[] {
  if (text.length <= maxLen) return [text];

  const parts: string[] = [];
  let remaining = text;
  while (remaining.length > maxLen) {
    let splitAt = remaining.lastIndexOf("\n\n", maxLen);
    if (splitAt <= 0) splitAt = maxLen;
    parts.push(remaining.slice(0, splitAt).trim());
    remaining = remaining.slice(splitAt).trim();
  }
  if (remaining) parts.push(remaining);
  return parts;
}

export async function sendToAssistantChat(
  connector: WhatsAppConnector,
  text: string
): Promise<void> {
  if (!config.assistantChatId) {
    throw new Error("ASSISTANT_CHAT_ID is not configured");
  }
  for (const chunk of chunkText(text)) {
    await connector.sendText(config.assistantChatId, chunk);
  }
}
