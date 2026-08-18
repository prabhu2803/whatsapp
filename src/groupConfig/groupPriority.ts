import fs from "node:fs";
import { config } from "../config";
import { GroupPriority } from "../types";

interface GroupConfigEntry {
  name: string;
  priority: GroupPriority;
}

type GroupConfig = Record<string, GroupConfigEntry>;

function loadGroupConfig(): GroupConfig {
  try {
    const raw = fs.readFileSync(config.groupConfigPath, "utf-8");
    return JSON.parse(raw) as GroupConfig;
  } catch {
    // No config file yet, or it's malformed — every group defaults to NORMAL.
    return {};
  }
}

let cache: GroupConfig = loadGroupConfig();

/** Re-reads the group config file from disk. Call after editing it by hand. */
export function reloadGroupConfig(): void {
  cache = loadGroupConfig();
}

export function getGroupPriority(groupId: string): GroupPriority {
  return cache[groupId]?.priority ?? "NORMAL";
}

export function getConfiguredGroupName(groupId: string): string | undefined {
  return cache[groupId]?.name;
}
