import Anthropic from "@anthropic-ai/sdk";
import { config } from "../config";
import { ActionPriority, ClassificationResult, ExtractedEntities } from "../types";

const client = new Anthropic({ apiKey: config.anthropicApiKey });

const VALID_PRIORITIES: ActionPriority[] = ["HIGH", "MEDIUM", "LOW"];

const SYSTEM_PROMPT = `You are classifying WhatsApp group messages for a busy professional who
cannot read every group. For the given message (plus recent conversation
context and any extracted entities), decide:

1. Does this message require a response from the user? (true/false)
2. If yes: category — one of [approval, scheduling, payment, quotation,
   business_opportunity, follow_up, introduction, complaint,
   information_request, event, reminder, other]
3. Priority: HIGH / MEDIUM / LOW
4. One-sentence summary in plain language
5. A suggested reply, written in the user's voice — concise, direct, no
   corporate filler
6. Confidence score 0-1

Only mark action_required=true if a reasonable person would feel obligated
to respond. Pure FYI/announcement messages are action_required=false unless
they contain a deadline or request.

Respond ONLY with JSON matching this schema, no other text:
{
  "action_required": boolean,
  "category": string,
  "priority": "HIGH" | "MEDIUM" | "LOW",
  "summary": string,
  "suggested_reply": string,
  "confidence": number
}`;

export interface ClassifyInput {
  messageText: string;
  groupName: string;
  senderName: string;
  entities: ExtractedEntities;
  rollingSummary: string;
}

function buildUserContent(input: ClassifyInput): string {
  return [
    `Group: ${input.groupName}`,
    `Sender: ${input.senderName}`,
    `Message: ${input.messageText}`,
    `Extracted entities: ${JSON.stringify(input.entities)}`,
    `Recent conversation context: ${input.rollingSummary || "(none)"}`,
  ].join("\n");
}

export async function classifyMessage(input: ClassifyInput): Promise<ClassificationResult> {
  const response = await client.messages.create({
    model: config.classifyModel,
    max_tokens: 512,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: buildUserContent(input) }],
  });

  const textBlock = response.content.find(
    (block): block is Anthropic.TextBlock => block.type === "text"
  );
  if (!textBlock) {
    throw new Error("Classification response contained no text block");
  }

  return parseClassification(textBlock.text);
}

/** Exported separately so the JSON-parsing/validation logic is unit-testable without a live API call. */
export function parseClassification(raw: string): ClassificationResult {
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error(`Could not find JSON in classification response: ${raw}`);
  }

  const parsed = JSON.parse(jsonMatch[0]);

  if (typeof parsed.action_required !== "boolean") {
    throw new Error("Invalid classification: action_required must be a boolean");
  }
  if (!VALID_PRIORITIES.includes(parsed.priority)) {
    throw new Error(`Invalid classification: unexpected priority "${parsed.priority}"`);
  }

  return {
    action_required: parsed.action_required,
    category: typeof parsed.category === "string" ? parsed.category : "other",
    priority: parsed.priority,
    summary: typeof parsed.summary === "string" ? parsed.summary : "",
    suggested_reply: typeof parsed.suggested_reply === "string" ? parsed.suggested_reply : "",
    confidence: typeof parsed.confidence === "number" ? parsed.confidence : 0,
  };
}
