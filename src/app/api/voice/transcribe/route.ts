import { requireUser } from "@/server/auth/session";
import { rateLimit } from "@/server/auth/rate-limit";
import { AppError } from "@/server/services/errors";
import { translate } from "@/lib/i18n";
import { transcribeAudio } from "@/server/ai/transcribe-audio";

const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
const SUPPORTED_AUDIO_TYPES = new Set(["audio/webm", "audio/mp4", "audio/ogg", "audio/wav", "audio/mpeg", "audio/mpga", "audio/flac", "audio/x-m4a"]);

export const maxDuration = 60;

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  let originHost: string | null = null;
  try {
    originHost = origin ? new URL(origin).host : null;
  } catch {
    originHost = null;
  }
  if (!originHost || !host || originHost !== host) {
    return Response.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const user = await requireUser();
  const language = user.language === "bn" ? "bn" : "en";
  if (!rateLimit(`voice-transcription:${user.id}`, 10, 60_000)) {
    return Response.json({ error: translate("Voice transcription is busy. Please try again in a moment.", language) }, { status: 429 });
  }

  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_AUDIO_BYTES + 65_536) {
    return Response.json({ error: translate("Audio recording is too large. Please record a shorter clip.", language) }, { status: 413 });
  }

  try {
    const form = await request.formData();
    const audio = form.get("audio");
    if (!(audio instanceof File) || audio.size === 0) {
      return Response.json({ error: translate("No audio recording was received.", language) }, { status: 400 });
    }
    if (audio.size > MAX_AUDIO_BYTES) {
      return Response.json({ error: translate("Audio recording is too large. Please record a shorter clip.", language) }, { status: 413 });
    }
    if (!SUPPORTED_AUDIO_TYPES.has(audio.type.split(";")[0])) {
      return Response.json({ error: translate("This audio format isn't supported. Please try another browser.", language) }, { status: 415 });
    }

    return Response.json(await transcribeAudio(audio));
  } catch (error) {
    if (error instanceof AppError) {
      return Response.json({ error: translate(error.message, language) }, { status: 502 });
    }
    console.error("[voice transcription route]", error);
    return Response.json({ error: translate("Speech transcription failed. Please try again or type instead.", language) }, { status: 500 });
  }
}
