import express from "express";
import { config } from "./config";
import { WahaConnector } from "./connector/whatsapp";
import { startDigestScheduler } from "./digest/scheduler";
import "./store/db"; // ensures schema exists before the first request
import { handleIncomingMessage, toIncomingMessage } from "./webhook";

const app = express();
app.use(express.json({ limit: "2mb" }));

const connector = new WahaConnector(config.wahaUrl, config.wahaSession, config.wahaApiKey || undefined);

app.post("/webhook", (req, res) => {
  // Ack immediately; WAHA doesn't need to wait on classification/delivery.
  res.sendStatus(200);

  const msg = toIncomingMessage(req.body);
  if (!msg) return;

  handleIncomingMessage(connector, msg).catch((err) => {
    console.error("failed to handle incoming message", err);
  });
});

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.listen(config.port, () => {
  console.log(`whatsapp-group-triage listening on :${config.port}`);

  if (config.digestIntervalMinutes > 0) {
    startDigestScheduler(connector, config.digestIntervalMinutes);
  }
});
