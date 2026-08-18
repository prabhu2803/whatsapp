import { WhatsAppConnector } from "../connector/whatsapp";
import { getGroupPriority } from "../groupConfig/groupPriority";
import {
  ActionItemWithMessage,
  clearDigestMap,
  getPendingActionItems,
  setDigestMapEntry,
} from "../store/db";
import { DigestEntry, formatDigest } from "./formatDigest";
import { sendToAssistantChat } from "./sendToAssistantChat";

const GROUP_PRIORITY_RANK: Record<string, number> = {
  CRITICAL: 0,
  HIGH: 1,
  NORMAL: 2,
  LOW: 3,
};

const ACTION_PRIORITY_RANK: Record<string, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };

function sortForDigest(items: ActionItemWithMessage[]): ActionItemWithMessage[] {
  return [...items].sort((a, b) => {
    const groupDiff =
      GROUP_PRIORITY_RANK[getGroupPriority(a.group_id)] -
      GROUP_PRIORITY_RANK[getGroupPriority(b.group_id)];
    if (groupDiff !== 0) return groupDiff;

    const priorityDiff = ACTION_PRIORITY_RANK[a.priority] - ACTION_PRIORITY_RANK[b.priority];
    if (priorityDiff !== 0) return priorityDiff;

    return a.created_at - b.created_at;
  });
}

async function deliverDigest(connector: WhatsAppConnector, sinceTs?: number): Promise<number> {
  const pending = getPendingActionItems(sinceTs);

  if (pending.length === 0) {
    await sendToAssistantChat(
      connector,
      sinceTs ? "No pending items since then. You are caught up." : "No pending items. You are caught up."
    );
    return 0;
  }

  const sorted = sortForDigest(pending);

  clearDigestMap();
  const entries: DigestEntry[] = sorted.map((actionItem, idx) => {
    const number = idx + 1;
    setDigestMapEntry(number, actionItem.id);
    return { number, actionItem };
  });

  await sendToAssistantChat(connector, formatDigest(entries));
  return entries.length;
}

export async function sendScheduledDigest(connector: WhatsAppConnector): Promise<number> {
  return deliverDigest(connector);
}

export async function catchMeUp(connector: WhatsAppConnector, since?: Date): Promise<number> {
  return deliverDigest(connector, since ? Math.floor(since.getTime() / 1000) : undefined);
}
