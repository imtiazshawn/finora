/* eslint-disable @typescript-eslint/no-explicit-any */
import assert from "node:assert/strict";
import Module from "node:module";

const originalLoad = (Module as any)._load;
(Module as any)._load = function (request: string, ...rest: any[]) {
  if (request === "server-only") return {};
  return originalLoad.call(this, request, ...rest);
};

process.env.GROQ_API_KEY = "test-groq-key";
let responseLanguage = "Bengali";
let postedForm: FormData | null = null;
globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
  postedForm = init?.body as FormData;
  return Response.json({ text: "আমি বিকাশে টাকা খরচ করেছি", language: responseLanguage });
}) as typeof fetch;

async function main() {
  const { transcribeAudio } = await import("../src/server/ai/transcribe-audio");
  const audio = new File(["sample audio"], "voice.webm", { type: "audio/webm" });
  const bangla = await transcribeAudio(audio);
  assert.deepEqual(bangla, { text: "আমি বিকাশে টাকা খরচ করেছি", language: "bn" });
  assert.equal(postedForm?.get("model"), "whisper-large-v3-turbo");
  assert.equal(postedForm?.has("language"), false);
  assert.equal(postedForm?.get("file") instanceof File, true);

  responseLanguage = "English";
  assert.deepEqual((await transcribeAudio(audio)).language, "en");
  responseLanguage = "French";
  assert.deepEqual((await transcribeAudio(audio)).language, null);
  console.log("✔ automatic-language voice transcription tests passed");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
