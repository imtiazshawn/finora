import "server-only";
import { AppError } from "@/server/services/errors";
import { groqJson, type JsonMessage } from "./groq";

type JsonOptions = { maxTokens?: number; temperature?: number };

async function geminiJson(messages: JsonMessage[], options: JsonOptions): Promise<unknown> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new AppError("Gemini is not configured.");

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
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
    console.error("[gemini] HTTP", response.status);
    throw new Error(`Gemini HTTP ${response.status}`);
  }

  const body = await response.json() as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = body.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("").trim();
  if (!text) throw new Error("Gemini returned an empty response");
  return JSON.parse(text);
}

export async function aiJson(messages: JsonMessage[], options: JsonOptions = {}): Promise<unknown> {
  if (process.env.GEMINI_API_KEY) {
    try {
      return await geminiJson(messages, options);
    } catch {
      console.warn("[ai] Gemini failed; falling back to Groq");
    }
  }
  return groqJson(messages, options);
}
