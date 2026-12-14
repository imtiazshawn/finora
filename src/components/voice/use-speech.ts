"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Language } from "@/lib/i18n";

type TranscriptionResponse = { text?: string; language?: Language | null; error?: string };

const MIME_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
const MAX_RECORDING_MS = 60_000;

export function useSpeech(
  onText: (finalText: string, detectedLanguage: Language | null) => void,
  onInterim: (interim: string) => void,
) {
  const supported = useSyncExternalStore<boolean | null>(
    () => () => {},
    () => Boolean(
      typeof MediaRecorder !== "undefined" &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === "function",
    ),
    () => null,
  );
  const [listening, setListening] = useState(false);
  const [starting, setStarting] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const stopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callbacks = useRef({ onText, onInterim });

  useEffect(() => {
    callbacks.current = { onText, onInterim };
  });

  useEffect(() => () => {
    if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.onstop = null;
      recorderRef.current.onerror = null;
      recorderRef.current.ondataavailable = null;
      recorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const start = useCallback(async () => {
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) return;
    if (starting || listening || transcribing) return;
    setStarting(true);
    setError(null);
    callbacks.current.onInterim("");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const mimeType = MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => setError("Voice recording failed. Try again or type instead.");
      recorder.onstop = () => {
        if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
        stopTimerRef.current = null;
        setListening(false);
        callbacks.current.onInterim("");
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;

        const type = recorder.mimeType || "audio/webm";
        const audio = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        if (!audio.size) {
          setError("No speech was detected. Try again or type instead.");
          return;
        }
        if (audio.size > 8 * 1024 * 1024) {
          setError("Audio recording is too large. Please record a shorter clip.");
          return;
        }

        setTranscribing(true);
        void (async () => {
          try {
            const extension = type.includes("mp4") ? "mp4" : type.includes("ogg") ? "ogg" : "webm";
            const file = new File([audio], `voice.${extension}`, { type });
            const form = new FormData();
            form.append("audio", file);
            const response = await fetch("/api/voice/transcribe", { method: "POST", body: form });
            const result = await response.json().catch(() => null) as TranscriptionResponse | null;
            if (!response.ok) throw new Error(result?.error || "Speech transcription failed. Please try again or type instead.");
            if (!result) throw new Error("Speech transcription failed. Please try again or type instead.");
            const text = result.text?.trim();
            if (!text) throw new Error("No speech was detected. Try again or type instead.");
            callbacks.current.onText(text, result.language === "bn" || result.language === "en" ? result.language : null);
          } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Speech transcription failed. Please try again or type instead.");
          } finally {
            setTranscribing(false);
          }
        })();
      };

      recorder.start(1000);
      setStarting(false);
      setListening(true);
      stopTimerRef.current = setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, MAX_RECORDING_MS);
    } catch (caught) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setStarting(false);
      const name = caught instanceof DOMException ? caught.name : "";
      setError(name === "NotAllowedError" || name === "SecurityError"
        ? "Microphone access is blocked. Allow it in your browser's site settings, or type instead."
        : "Voice recording failed. Try again or type instead.");
    }
  }, [listening, starting, transcribing]);

  const stop = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder?.state === "recording") recorder.stop();
  }, []);

  return { supported, listening, starting, transcribing, error, start, stop };
}
