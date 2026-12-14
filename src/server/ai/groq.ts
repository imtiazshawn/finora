import "server-only";
import { AppError } from "@/server/services/errors";

// GROQ_BASE_URL is optional (proxies / local testing); defaults to Groq.
const endpoint = () => `${process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1"}/chat/completions`;

export type JsonMessage = { role: "system" | "user" | "assistant"; content: string };

/**
 * Calls Groq's OpenAI-compatible chat endpoint in JSON mode and returns the
 * parsed JSON object. Runs server-side only; the key never reaches the browser.
 */
export async function groqJson(messages: JsonMessage[], opts: { maxTokens?: number; temperature?: number } = {}): Promise<unknown> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new AppError("AI is not configured yet. Add GROQ_API_KEY on the server.");
  const model = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
  const requestBody: {
    model: string;
    messages: JsonMessage[];
    temperature: number;
    max_tokens: number;
    response_format: { type: "json_object" };
    reasoning_format?: "hidden";
  } = {
    model,
    messages,
    temperature: opts.temperature ?? 0,
    max_tokens: opts.maxTokens ?? 1500,
    response_format: { type: "json_object" },
  };
  if (model.startsWith("openai/gpt-oss-")) requestBody.reasoning_format = "hidden";

  let res: Response;
  try {
    res = await fetch(endpoint(), {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(25_000),
      cache: "no-store",
    });
  } catch (e) {
    console.error("[groq] network error", (e as Error).name);
    throw new AppError("Couldn't reach the AI service. Check your connection and try again.");
  }

  if (!res.ok) {
    const responseText = await res.text();
    let providerError: { error?: { code?: string; type?: string; message?: string } } = {};
    try {
      providerError = JSON.parse(responseText);
    } catch {
      // Some proxies return a non-JSON error body.
    }
    console.error("[groq] HTTP", res.status, {
      model,
      code: providerError.error?.code,
      type: providerError.error?.type,
      message: providerError.error?.message?.slice(0, 300),
    });
    if (res.status === 401) throw new AppError("The AI service rejected the API key.");
    if (res.status === 429) throw new AppError("The AI service is busy right now. Please try again in a moment.");
    const invalidJson = providerError.error?.code === "json_validate_failed" ||
      providerError.error?.message?.toLowerCase().includes("failed to validate json");
    if (res.status === 400 && invalidJson) {
      throw new AppError("The AI couldn't return a valid structured response. Please try again.");
    }
    throw new AppError("The AI service returned an error. Please try again.");
  }

  const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = body.choices?.[0]?.message?.content;
  if (!content) throw new AppError("The AI returned an empty response. Please try again.");
  try {
    return JSON.parse(content);
  } catch {
    throw new AppError("The AI returned an unreadable response. Please try again.");
  }
}
