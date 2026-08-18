# WhatsApp Group Triage Assistant

Single-tenant assistant that reads your WhatsApp groups, filters out noise,
classifies what's left with Claude, and delivers a digest into one private
WhatsApp chat with the bot. Reply `N-send` / `N-edit <text>` / `N-skip` and
the reply gets routed back into the original group as a quoted reply.

Two containers: [WAHA](https://waha.devlike.pro) (wraps the WhatsApp Web
session) and this Node/Express service.

## Architecture

```
WhatsApp groups --> WAHA (Docker) --webhook--> Node service (Express)
                                                    |
                                     noise filter -> regex extract -> Claude classify
                                                    |
                                     SQLite (messages, action_items, group_context, audit_logs)
                                                    |
                                     digest --> your "Message Yourself" chat
                                                    |
                                     N-send/N-edit/N-skip --> quoted reply back into the group
```

`src/connector/whatsapp.ts` defines a `WhatsAppConnector` interface so WAHA
can be swapped for another provider without touching the pipeline, delivery,
or reply layers.

## Project layout

```
src/
  server.ts              Express app, mounts /webhook and /health
  webhook.ts              WAHA payload -> IncomingMessage, dispatch logic
  connector/whatsapp.ts    WhatsAppConnector interface + WAHA REST client
  pipeline/
    noiseFilter.ts          cheap pre-filter (acks, emoji, short LOW-group chatter)
    regexExtract.ts         phone/email/amount/date extraction
    classify.ts              Claude API call + JSON parsing
    context.ts                rolling per-group conversation context (SQLite)
  delivery/
    formatDigest.ts           digest text formatting
    sendToAssistantChat.ts     chunked sends to the assistant chat
    digest.ts                  builds + sorts + sends a digest (scheduled or on-demand)
  reply/
    parseReply.ts              parses N-send / N-edit <text> / N-skip / catch me up [since <time>]
    routeReply.ts               executes a parsed command
  digest/scheduler.ts         node-cron wrapper around delivery/digest.ts
  groupConfig/groupPriority.ts  loads config/groups.json (CRITICAL/HIGH/NORMAL/LOW)
  store/db.ts                  SQLite schema + all query helpers
  config.ts                    env vars
```

Every pure function (`noiseFilter`, `regexExtract`, `parseReply`,
`classify`'s JSON parser, `chunkText`) has unit tests colocated as
`*.test.ts`, run with `npm test`.

## Setup

### 1. Configure

```bash
cp .env.example .env
cp config/groups.json.example config/groups.json   # optional, edit group priorities
```

Fill in `.env`:
- `ANTHROPIC_API_KEY` — your Claude API key
- `ASSISTANT_CHAT_ID` — set after step 2 below

### 2. Start WAHA and pair your device

```bash
docker compose up -d waha
```

Open `http://localhost:3000` (WAHA's dashboard) and scan the QR code with
WhatsApp on your phone (Linked Devices). The session persists in the
`waha_sessions` volume, so you only do this once.

Once connected, find your own "Message Yourself" chat id — it's your own
number in `<number>@c.us` form (e.g. `9198XXXXXXXX@c.us`). Set that as
`ASSISTANT_CHAT_ID` in `.env`. (WAHA's `/api/{session}/chats` endpoint or
dashboard will show it.)

Then point WAHA's webhook at this service: in WAHA's session config, set the
webhook URL to `http://app:3000` when both run in the same compose network
(`http://<host>:8080/webhook` if running the Node service outside Docker).

### 3. Run the Node service

With Docker:
```bash
docker compose up -d --build
```

Locally:
```bash
npm install
npm run dev
```

### 4. Confirm the plumbing

Send a message in any group you're in. Watch the service logs — you should
see it flow through noise-filter -> classify -> (if `action_required`) land
as a pending `action_items` row. Ask the bot in your assistant chat: `catch
me up` — you should get a digest back. Reply `1-send` and confirm it posts
into the original group as a quoted reply.

## What's implemented vs. what needs your live WhatsApp session

Everything in the build spec's steps 1–12 is implemented and covered by
`npm test` + `npm run typecheck` (30 unit tests, clean `tsc` build, and a
manual smoke test of the full `/webhook` -> noise-filter -> classify ->
action-item path against a running server). The WAHA REST calls
(`sendText`, `replyTo`, `getGroups`, `getParticipants`) follow WAHA's
documented Core API — verify against your deployed WAHA version's Swagger UI
(`WAHA_URL/`) and adjust the paths in `src/connector/whatsapp.ts` if a
version renames anything.

What this environment cannot do for you, since it has no phone to scan a QR
code with: pair a real WhatsApp linked device, or verify a message actually
lands back in a real group. That's steps 2 and 8 from the build spec's
order — do those by hand following the Setup section above; everything
after (context, catch-me-up, scheduling, group priority) is refinement on
top of that same code path.

## Database

SQLite at `DB_PATH` (default `./data/triage.db`), schema auto-created on
first run: `messages`, `action_items`, `group_context`, `audit_logs`, and a
`digest_map` table (numeric id -> action_item, cleared/rebuilt on every
digest) so replies can stay short (`3-send` instead of a UUID).

## Group priority

Edit `config/groups.json`:

```json
{
  "120363xxxx@g.us": { "name": "CII Madurai", "priority": "CRITICAL" },
  "120363yyyy@g.us": { "name": "Family", "priority": "LOW" }
}
```

Unlisted groups default to `NORMAL`. Priority affects noise-filter
aggressiveness (LOW groups get shorter messages filtered too) and digest
ordering (CRITICAL groups surface first).

## Environment variables

| Variable | Default | Notes |
|---|---|---|
| `WAHA_URL` | `http://localhost:3000` | |
| `WAHA_SESSION` | `default` | |
| `WAHA_API_KEY` | _(unset)_ | only if WAHA's `WAHA_API_KEY` is set |
| `ANTHROPIC_API_KEY` | _(required)_ | |
| `ASSISTANT_CHAT_ID` | _(required)_ | your "Message Yourself" chat id |
| `DIGEST_INTERVAL_MINUTES` | `45` | set `0` to disable the cron digest |
| `DB_PATH` | `./data/triage.db` | |
| `PORT` | `8080` | |
| `CLASSIFY_MODEL` | `claude-sonnet-5` | |
| `GROUP_CONFIG_PATH` | `./config/groups.json` | |

## Out of scope for v1

Owner/PA routing, a web dashboard, multi-tenant hosting, media (voice/PDF/
image) handling, the official WhatsApp Business Cloud API, and semantic
search — all addable later without a rearchitecture since the connector,
pipeline, and delivery layers are already separated.
