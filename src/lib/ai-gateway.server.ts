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
