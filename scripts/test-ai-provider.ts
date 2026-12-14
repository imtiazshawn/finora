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

let geminiStatus = 200;
let calls: string[] = [];
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input);
  calls.push(url.includes("generativelanguage") ? "gemini" : "groq");
  if (url.includes("generativelanguage")) {
    if (geminiStatus !== 200) return new Response("{}", { status: geminiStatus });
    const body = JSON.parse(String(init?.body));
    assert.equal(body.generationConfig.responseMimeType, "application/json");
    return Response.json({ candidates: [{ content: { parts: [{ text: '{"answer":"hello"}' }] } }] });
  }
  return Response.json({ choices: [{ message: { content: '{"answer":"fallback"}' } }] });
}) as typeof fetch;

async function main() {
  const { aiJson } = await import("../src/server/ai/ai-json");
  const messages = [
    { role: "system" as const, content: "Return JSON" },
    { role: "user" as const, content: "Hello" },
  ];

  assert.deepEqual(await aiJson(messages), { answer: "hello" });
  assert.deepEqual(calls, ["gemini"]);

  calls = [];
  geminiStatus = 503;
  assert.deepEqual(await aiJson(messages), { answer: "fallback" });
  assert.deepEqual(calls, ["gemini", "groq"]);

  console.log("✔ Gemini preference and Groq fallback tests passed");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
