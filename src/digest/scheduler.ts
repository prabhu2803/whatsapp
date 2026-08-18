import cron from "node-cron";
import { WhatsAppConnector } from "../connector/whatsapp";
import { sendScheduledDigest } from "../delivery/digest";

export function startDigestScheduler(connector: WhatsAppConnector, intervalMinutes: number): void {
  const minutes = Math.max(1, Math.round(intervalMinutes));
  const expr = `*/${minutes} * * * *`;

  cron.schedule(expr, () => {
    sendScheduledDigest(connector).catch((err) => console.error("scheduled digest failed", err));
  });

  console.log(`digest scheduler running every ${minutes} minute(s)`);
}
