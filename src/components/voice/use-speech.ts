"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

// Minimal typings for the Web Speech API (not in lib.dom for all TS versions).
type SRAlternative = { transcript: string };
type SRResult = { isFinal: boolean; 0: SRAlternative };
type SREvent = { resultIndex: number; results: ArrayLike<SRResult> };
type SRErrorEvent = { error: string };
interface SR {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: SRErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}
type SRCtor = new () => SR;

const ERRORS: Record<string, string> = {
  "not-allowed": "Microphone access is blocked. Allow it in your browser's site settings, or type instead.",
  "service-not-allowed": "Speech recognition isn't allowed in this browser. You can type instead.",
  "no-speech": "I didn't hear anything. Tap the mic and try again.",
  "audio-capture": "No microphone was found.",
  network: "Speech recognition needs an internet connection. You can type instead.",
  "language-not-supported": "This language isn't supported for voice in your browser. You can type instead.",
};

export function useSpeech(lang: string, onText: (finalText: string) => void, onInterim: (interim: string) => void) {
  // null during SSR/hydration, then a real boolean — without setState-in-effect.
  const supported = useSyncExternalStore<boolean | null>(
    () => () => {},
    () => { const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor }; return Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition); },
    () => null,
  );
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<SR | null>(null);
  const cbs = useRef({ onText, onInterim });
  useEffect(() => { cbs.current = { onText, onInterim }; });
  useEffect(() => () => recRef.current?.abort(), []);

  const start = useCallback(() => {
    const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    setError(null);
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onstart = () => setListening(true);
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) cbs.current.onText(r[0].transcript.trim());
        else interim += r[0].transcript;
      }
      cbs.current.onInterim(interim);
    };
    rec.onerror = (e) => {
      if (e.error !== "aborted") setError(ERRORS[e.error] ?? "Voice input failed. You can type instead.");
    };
    rec.onend = () => { setListening(false); cbs.current.onInterim(""); };
    recRef.current = rec;
    try { rec.start(); } catch { setListening(false); }
  }, [lang]);

  const stop = useCallback(() => recRef.current?.stop(), []);
  return { supported, listening, error, start, stop };
}
