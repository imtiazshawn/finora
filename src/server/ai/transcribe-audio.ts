import "server-only";
import { AppError } from "@/server/services/errors";

export type DetectedSpeechLanguage = "en" | "bn" | null;

const endpoint = `${process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1"}/audio/transcriptions`;
const BENGALI_SCRIPT = /[\u0980-\u09ff]/u;
const GUJARATI_SCRIPT = /[\u0a80-\u0aff]/u;
const LATIN_SCRIPT = /[a-z]/iu;
const BENGALI_TRANSCRIPTION_PROMPT =
  "হুবহু কথ্য বাংলা লিখুন। আর্থিক প্রসঙ্গে টাকা, বাজার, মুরগি, বিকাশ ও পেমেন্ট শব্দ থাকতে পারে। অস্পষ্ট শব্দ বা অঙ্ক অনুমান করে যোগ করবেন না।";

function detectedLanguage(value: string | undefined): DetectedSpeechLanguage {
  const language = value?.toLowerCase();
  if (language === "bn" || language?.includes("bengali")) return "bn";
  if (language === "en" || language?.includes("english")) return "en";
  return null;
}

async function requestTranscription(file: File, apiKey: string, model: string, language?: string) {
  const form = new FormData();
  form.append("file", file, file.name);
  form.append("model", model);
  form.append("response_format", "verbose_json");
  form.append("temperature", "0");
  if (language) form.append("language", language);
  if (language === "bn") form.append("prompt", BENGALI_TRANSCRIPTION_PROMPT);

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
    signal: AbortSignal.timeout(45_000),
    cache: "no-store",
  }).catch((error: unknown) => {
    console.error("[groq transcription] network error", error instanceof Error ? error.name : "unknown");
    throw new AppError("Couldn't reach voice transcription. Check your connection and try again.");
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: { code?: string; message?: string } } | null;
    console.error("[groq transcription] HTTP", response.status, {
      model,
      code: body?.error?.code,
      message: body?.error?.message?.slice(0, 300),
    });
    if (response.status === 401) throw new AppError("The voice transcription service rejected the API key.");
    if (response.status === 429) throw new AppError("Voice transcription is busy. Please try again in a moment.");
    throw new AppError("Speech transcription failed. Please try again or type instead.");
  }

  const body = await response.json() as { text?: string; language?: string };
  const text = body.text?.trim();
  if (!text) throw new AppError("No speech was detected. Try again or type instead.");

  return { text, language: body.language };
}

export async function transcribeAudio(file: File) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new AppError("Voice transcription isn't configured on the server.");

  const model = process.env.GROQ_TRANSCRIPTION_MODEL || "whisper-large-v3";
  const automatic = await requestTranscription(file, apiKey, model);
  const scriptLanguage = BENGALI_SCRIPT.test(automatic.text) ? "bn" : LATIN_SCRIPT.test(automatic.text) ? "en" : null;
  const language = GUJARATI_SCRIPT.test(automatic.text)
    ? null
    : scriptLanguage === "bn" ? "bn" : detectedLanguage(automatic.language) ?? scriptLanguage;
  if (language === "en") return { text: automatic.text, language };

  console.warn("[voice] retrying transcription with a Bengali language hint");
  const bangla = await requestTranscription(file, apiKey, model, "bn");
  if (detectedLanguage(bangla.language) === "bn" || BENGALI_SCRIPT.test(bangla.text)) {
    return { text: bangla.text, language: "bn" as const };
  }
  throw new AppError("Couldn't recognize Bangla or English. Try speaking clearly and recording again.");
}
