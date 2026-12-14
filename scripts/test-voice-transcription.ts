/* eslint-disable @typescript-eslint/no-explicit-any */
import assert from "node:assert/strict";
import Module from "node:module";

const originalLoad = (Module as any)._load;
(Module as any)._load = function (request: string, ...rest: any[]) {
  if (request === "server-only") return {};
  return originalLoad.call(this, request, ...rest);
};

process.env.GROQ_API_KEY = "test-groq-key";
let responses: { text: string; language: string }[] = [];
const postedForms: FormData[] = [];
globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
  postedForms.push(init?.body as FormData);
  const transcription = responses.shift();
  assert.ok(transcription);
  return Response.json(transcription);
}) as typeof fetch;

async function main() {
  const { transcribeAudio } = await import("../src/server/ai/transcribe-audio");
  const audio = new File(["sample audio"], "voice.webm", { type: "audio/webm" });
  responses = [
    { text: "আমি বিকাশে টাকা খরচ করেছি", language: "Bengali" },
    { text: "আমি বিকাশে টাকা খরচ করেছি", language: "Bengali" },
  ];
  const bangla = await transcribeAudio(audio);
  assert.deepEqual(bangla, { text: "আমি বিকাশে টাকা খরচ করেছি", language: "bn" });
  assert.equal(postedForms[0].get("model"), "whisper-large-v3");
  assert.equal(postedForms[0].has("language"), false);
  assert.equal(postedForms[0].get("file") instanceof File, true);
  assert.equal(postedForms[1].get("language"), "bn");
  assert.match(String(postedForms[1].get("prompt")), /হুবহু কথ্য বাংলা/);

  responses = [{ text: "I paid 20 taka", language: "English" }];
  assert.deepEqual((await transcribeAudio(audio)).language, "en");
  assert.equal(postedForms[2].has("language"), false);

  responses = [
    { text: "આજે બેંકથી বিকাশে টাকা পাঠিয়েছি", language: "Gujarati" },
    { text: "আজকে ব্যাংক থেকে বিকাশে টাকা পাঠিয়েছি", language: "Bengali" },
  ];
  assert.deepEqual(await transcribeAudio(audio), { text: "আজকে ব্যাংক থেকে বিকাশে টাকা পাঠিয়েছি", language: "bn" });
  assert.equal(postedForms[3].has("language"), false);
  assert.equal(postedForms[4].get("language"), "bn");
  console.log("✔ automatic-language voice transcription tests passed");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
