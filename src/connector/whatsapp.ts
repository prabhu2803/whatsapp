import { Group, IncomingMessage, Participant } from "../types";

/**
 * Small seam around the WhatsApp provider so the rest of the app never talks
 * to WAHA (or whatever replaces it) directly. `resolveGroupName` is optional
 * because it's a convenience lookup (WAHA's message webhook doesn't include
 * the group subject) — implementations that can't offer it can omit it.
 */
export interface WhatsAppConnector {
  getGroups(): Promise<Group[]>;
  getParticipants(groupId: string): Promise<Participant[]>;
  sendText(chatId: string, text: string): Promise<void>;
  replyTo(chatId: string, messageId: string, text: string): Promise<void>;
  onMessage(handler: (msg: IncomingMessage) => void): void;
  resolveGroupName?(groupId: string): Promise<string | undefined>;
}

interface WahaGroupsResponsePayload {
  id: string | { _serialized: string };
  name?: string;
  subject?: string;
}

interface WahaParticipantPayload {
  id: string | { _serialized: string };
  name?: string;
}

function jid(value: string | { _serialized: string }): string {
  return typeof value === "string" ? value : value._serialized;
}

/**
 * REST client for WAHA (https://waha.devlike.pro). Endpoints follow WAHA's
 * documented Core API; verify against the deployed instance's Swagger UI
 * (WAHA_URL + "/") if the WAHA version in use has renamed anything.
 */
export class WahaConnector implements WhatsAppConnector {
  private handlers: Array<(msg: IncomingMessage) => void> = [];
  private groupNameCache: Map<string, string> = new Map();
  private groupCacheLoadedAt = 0;
  private readonly groupCacheTtlMs = 60 * 60 * 1000;

  constructor(
    private readonly baseUrl: string,
    private readonly session: string,
    private readonly apiKey?: string
  ) {}

  private headers(): Record<string, string> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (this.apiKey) headers["X-Api-Key"] = this.apiKey;
    return headers;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: { ...this.headers(), ...(init?.headers ?? {}) },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`WAHA request failed: ${init?.method ?? "GET"} ${path} -> ${res.status} ${body}`);
    }
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  async getGroups(): Promise<Group[]> {
    const groups = await this.request<WahaGroupsResponsePayload[]>(
      `/api/${this.session}/groups`
    );
    return groups.map((g) => ({
      id: jid(g.id),
      name: g.name ?? g.subject ?? jid(g.id),
    }));
  }

  async getParticipants(groupId: string): Promise<Participant[]> {
    const participants = await this.request<WahaParticipantPayload[]>(
      `/api/${this.session}/groups/${encodeURIComponent(groupId)}/participants`
    );
    return participants.map((p) => ({ id: jid(p.id), name: p.name }));
  }

  async sendText(chatId: string, text: string): Promise<void> {
    await this.request("/api/sendText", {
      method: "POST",
      body: JSON.stringify({ session: this.session, chatId, text }),
    });
  }

  async replyTo(chatId: string, messageId: string, text: string): Promise<void> {
    await this.request("/api/sendText", {
      method: "POST",
      body: JSON.stringify({ session: this.session, chatId, text, reply_to: messageId }),
    });
  }

  /** Registered handlers are invoked by webhook.ts once a WAHA webhook payload is parsed. */
  onMessage(handler: (msg: IncomingMessage) => void): void {
    this.handlers.push(handler);
  }

  emitMessage(msg: IncomingMessage): void {
    for (const handler of this.handlers) handler(msg);
  }

  async resolveGroupName(groupId: string): Promise<string | undefined> {
    const stale = Date.now() - this.groupCacheLoadedAt > this.groupCacheTtlMs;
    if (!this.groupNameCache.has(groupId) || stale) {
      try {
        const groups = await this.getGroups();
        this.groupNameCache = new Map(groups.map((g) => [g.id, g.name]));
        this.groupCacheLoadedAt = Date.now();
      } catch (err) {
        console.error("failed to refresh WAHA group cache", err);
      }
    }
    return this.groupNameCache.get(groupId);
  }
}
