import "dotenv/config";

export const config = {
  wahaUrl: (process.env.WAHA_URL ?? "http://localhost:3000").replace(/\/+$/, ""),
  wahaSession: process.env.WAHA_SESSION ?? "default",
  wahaApiKey: process.env.WAHA_API_KEY ?? "",
  anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? "",
  assistantChatId: process.env.ASSISTANT_CHAT_ID ?? "",
  digestIntervalMinutes: Number(process.env.DIGEST_INTERVAL_MINUTES ?? 45),
  dbPath: process.env.DB_PATH ?? "./data/triage.db",
  port: Number(process.env.PORT ?? 8080),
  classifyModel: process.env.CLASSIFY_MODEL ?? "claude-sonnet-5",
  groupConfigPath: process.env.GROUP_CONFIG_PATH ?? "./config/groups.json",
};
