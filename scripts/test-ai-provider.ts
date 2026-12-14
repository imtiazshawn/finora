/* eslint-disable @typescript-eslint/no-explicit-any */
import assert from "node:assert/strict";
import Module from "node:module";

const originalLoad = (Module as any)._load;
(Module as any)._load = function (request: string, ...rest: any[]) {
  if (request === "server-only") return {};
  return originalLoad.call(this, request, ...rest);
};

process.env.GEMINI_API_KEY = "test-gemini-key";
process.env.GROQ_API_KEY = "test-groq-key";
delete process.env.GEMINI_MODEL;

const geminiStatus = 200;
let groqStatus = 200;
let calls: string[] = [];
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input);
  if (url.includes("generativelanguage")) {
    const model = new URL(url).pathname.match(/models\/([^:]+)/)?.[1] ?? "unknown";
    calls.push(`gemini:${model}`);
    if (model === "gemini-2.5-flash") {
      return Response.json({ error: { message: "This model is no longer available." } }, { status: 404 });
    }
    if (geminiStatus !== 200) return Response.json({ error: { message: "mock provider error" } }, { status: geminiStatus });
    const body = JSON.parse(String(init?.body));
    assert.equal(body.generationConfig.responseMimeType, "application/json");
    return Response.json({ candidates: [{ content: { parts: [{ text: '{"answer":"hello"}' }] } }] });
  }
  calls.push("groq");
  if (groqStatus !== 200) return Response.json({ error: { message: "mock provider error" } }, { status: groqStatus });
  return Response.json({ choices: [{ message: { content: '{"answer":"groq"}' } }] });
}) as typeof fetch;

async function main() {
  const { aiJson } = await import("../src/server/ai/ai-json");
  const messages = [
    { role: "system" as const, content: "Return JSON" },
    { role: "user" as const, content: "Hello" },
  ];

  assert.deepEqual(await aiJson(messages), { answer: "groq" });
  assert.deepEqual(calls, ["groq"]);

  calls = [];
  groqStatus = 503;
  assert.deepEqual(await aiJson(messages), { answer: "hello" });
  assert.deepEqual(calls, ["groq", "gemini:gemini-3.5-flash-lite"]);

  calls = [];
  groqStatus = 503;
  process.env.GEMINI_MODEL = "gemini-2.5-flash";
  assert.deepEqual(await aiJson(messages), { answer: "hello" });
  assert.deepEqual(calls, ["groq", "gemini:gemini-2.5-flash", "gemini:gemini-3.5-flash-lite"]);

  calls = [];
  delete process.env.GROQ_API_KEY;
  delete process.env.GEMINI_MODEL;
  assert.deepEqual(await aiJson(messages), { answer: "hello" });
  assert.deepEqual(calls, ["gemini:gemini-3.5-flash-lite"]);

  console.log("✔ Groq preference and Gemini fallback tests passed");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
