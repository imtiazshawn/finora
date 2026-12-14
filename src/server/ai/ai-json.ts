import "server-only";
import { AppError } from "@/server/services/errors";
import { groqJson, type JsonMessage } from "./groq";

type JsonOptions = { maxTokens?: number; temperature?: number };
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

class GeminiHttpError extends Error {
  constructor(readonly status: number) {
    super(`Gemini HTTP ${status}`);
  }
}

async function geminiJson(messages: JsonMessage[], options: JsonOptions, model: string): Promise<unknown> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new AppError("Gemini is not configured.");

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const system = messages.filter((message) => message.role === "system").map((message) => message.content).join("\n\n");
  const contents = messages
    .filter((message) => message.role !== "system")
    .map((message) => ({
      role: message.role === "assistant" ? "model" : "user",
      parts: [{ text: message.content }],
    }));

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents,
      generationConfig: {
        responseMimeType: "application/json",
        temperature: options.temperature ?? 0,
        maxOutputTokens: options.maxTokens ?? 1500,
      },
    }),
    signal: AbortSignal.timeout(25_000),
    cache: "no-store",
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: { code?: number; status?: string; message?: string } } | null;
    console.error("[gemini] HTTP", response.status, {
      model,
      code: body?.error?.status ?? body?.error?.code,
      message: body?.error?.message?.slice(0, 300),
    });
    throw new GeminiHttpError(response.status);
  }

  const body = await response.json() as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = body.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("").trim();
  if (!text) throw new Error("Gemini returned an empty response");
  return JSON.parse(text);
}

export async function aiJson(messages: JsonMessage[], options: JsonOptions = {}): Promise<unknown> {
  const gemini = async () => {
    if (!process.env.GEMINI_API_KEY) throw new AppError("Gemini is not configured.");
    const configuredModel = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
    try {
      return await geminiJson(messages, options, configuredModel);
    } catch (error) {
      if (error instanceof GeminiHttpError && error.status === 404 && configuredModel !== DEFAULT_GEMINI_MODEL) {
        console.warn("[ai] Configured Gemini model is unavailable; retrying with the current default");
        return geminiJson(messages, options, DEFAULT_GEMINI_MODEL);
      }
      throw error;
    }
  };

  if (process.env.GROQ_API_KEY) {
    try {
      return await groqJson(messages, options);
    } catch (error) {
      if (!process.env.GEMINI_API_KEY) throw error;
      console.warn("[ai] Groq failed; falling back to Gemini");
      return gemini();
    }
  }

  if (process.env.GEMINI_API_KEY) return gemini();
  return groqJson(messages, options);
}
