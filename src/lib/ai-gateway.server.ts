import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

/**
 * Lovable AI Gateway provider for the AI SDK.
 * Server-only: reads LOVABLE_API_KEY and must never be imported into client code.
 */
export function createLovableAiGatewayProvider(apiKey: string) {
  return createOpenAICompatible({
    name: "lovable",
    baseURL: "https://ai.gateway.lovable.dev/v1",
    headers: { "Lovable-API-Key": apiKey },
  });
}

export const CHAT_MODEL = "google/gemini-3.6-flash";
export const EMBEDDING_MODEL = "google/gemini-embedding-001";

export function requireGatewayKey(): string {
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) throw new Error("Missing LOVABLE_API_KEY");
  return key;
}

/** Embeds a single piece of text and returns the raw vector. */
export async function embedText(text: string): Promise<number[]> {
  const response = await fetch("https://ai.gateway.lovable.dev/v1/embeddings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Lovable-API-Key": requireGatewayKey(),
    },
    body: JSON.stringify({ model: EMBEDDING_MODEL, input: text.slice(0, 6000) }),
  });

  if (!response.ok) {
    throw new Error(`Embeddings failed (${response.status}): ${await response.text()}`);
  }

  const payload = (await response.json()) as { data?: Array<{ embedding: number[] }> };
  const vector = payload.data?.[0]?.embedding;
  if (!vector) throw new Error("Embeddings response contained no vector");
  return vector;
}

/** Non-streaming JSON completion through the Lovable AI Gateway. */
export async function completeJson(
  system: string,
  user: string,
): Promise<{ text: string; tokensIn: number; tokensOut: number; tokens: number }> {
  const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Lovable-API-Key": requireGatewayKey(),
      "X-Lovable-AIG-SDK": "fetch",
    },
    body: JSON.stringify({
      model: CHAT_MODEL,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    if (response.status === 429) throw new Error("AI rate limit reached — try again in a moment.");
    if (response.status === 402) throw new Error("AI credits exhausted for this workspace.");
    throw new Error(`AI request failed (${response.status}): ${body.slice(0, 300)}`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { total_tokens?: number; prompt_tokens?: number; completion_tokens?: number };
  };
  return {
    text: payload.choices?.[0]?.message?.content ?? "",
    tokensIn: payload.usage?.prompt_tokens ?? 0,
    tokensOut: payload.usage?.completion_tokens ?? 0,
    tokens: payload.usage?.total_tokens ?? 0,
  };
}

/** Best-effort JSON extraction from a model response. */
export function parseJsonObject(raw: string): Record<string, unknown> {
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        return {};
      }
    }
    return {};
  }
}
