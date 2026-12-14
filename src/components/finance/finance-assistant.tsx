"use client";

import { useCallback, useState, useTransition, type FormEvent } from "react";
import { Bot, Mic, MicOff, Send, Sparkles } from "lucide-react";
import { askFinanceAssistantAction } from "@/app/(app)/finance/actions";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/misc";
import { Textarea } from "@/components/ui/input";
import { useLocale } from "@/components/locale-provider";
import { useSpeech } from "@/components/voice/use-speech";
import type { Language } from "@/lib/i18n";

type Fact = { id: string; label: string; value: string };
type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  facts?: Fact[];
  suggestions?: string[];
};

const starters = [
  "How did my spending change this month?",
  "Which categories are taking the most of my budget?",
  "How are my savings goals and debts progressing?",
];

export function FinanceAssistant() {
  const { language, t } = useLocale();
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [interim, setInterim] = useState("");
  const [spokenLanguage, setSpokenLanguage] = useState<Language | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const appendSpeech = useCallback((spoken: string, detectedLanguage: Language | null) => {
    setQuestion((current) => `${current.trimEnd()}${current.trim() ? " " : ""}${spoken}`);
    setSpokenLanguage(detectedLanguage);
  }, []);
  const speech = useSpeech(appendSpeech, setInterim);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = `${question} ${interim}`.trim();
    if (!text || pending || speech.transcribing) return;
    if (speech.listening) speech.stop();
    setError(null);
    startTransition(async () => {
      const history = messages.map(({ role, content }) => ({ role, content })).slice(-8);
      const result = await askFinanceAssistantAction({ question: text, history, responseLanguage: spokenLanguage ?? language });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setMessages((current) => [
        ...current,
        { id: crypto.randomUUID(), role: "user", content: text },
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: result.answer,
          facts: result.facts,
          suggestions: result.suggestions,
        },
      ]);
      setQuestion("");
      setSpokenLanguage(null);
    });
  }

  return (
    <div className="mx-auto max-w-3xl">
      {messages.length === 0 ? (
        <Card className="mb-4">
          <EmptyState
            icon={<Bot className="size-5" />}
            title={t("Your finances, in context")}
            body={t("Ask about your real accounts, budgets, income, expenses, goals, and repayments. Exact figures are calculated by the app and shown separately.")}
          />
        </Card>
      ) : (
        <div className="mb-4 space-y-4" aria-live="polite">
          {messages.map((message) => (
            <div key={message.id} className={message.role === "user" ? "ml-8 flex justify-end" : "mr-4"}>
              <div className={message.role === "user" ? "max-w-xl rounded-2xl rounded-br-md bg-primary px-4 py-3 text-primary-foreground" : "max-w-2xl"}>
                {message.role === "assistant" && (
                  <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-primary"><Sparkles className="size-3.5" /> {t("Finance assistant")}</p>
                )}
                <p className="whitespace-pre-wrap text-sm leading-relaxed">{message.content}</p>
                {message.facts && message.facts.length > 0 && (
                  <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                    {message.facts.map((fact) => (
                      <li key={fact.id} className="rounded-xl border border-border bg-card px-3 py-2.5">
                        <p className="text-xs text-muted-foreground">{fact.label}</p>
                        <p className="mt-1 text-sm font-semibold">{fact.value}</p>
                      </li>
                    ))}
                  </ul>
                )}
                {message.suggestions && message.suggestions.length > 0 && (
                  <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
                    {message.suggestions.map((suggestion, index) => <li key={`${message.id}-${index}`}>• {suggestion}</li>)}
                  </ul>
                )}
              </div>
            </div>
          ))}
          {pending && <p className="text-sm text-muted-foreground" role="status">{t("Reviewing your financial data…")}</p>}
        </div>
      )}

      {error && <p className="mb-3 rounded-xl bg-danger-soft px-3.5 py-3 text-sm text-danger" role="alert">{error}</p>}

      {messages.length === 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {starters.map((starter) => (
            <button key={starter} type="button" onClick={() => setQuestion(t(starter))} className="rounded-full border border-border bg-card px-3 py-2 text-left text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
              {t(starter)}
            </button>
          ))}
        </div>
      )}

      {speech.error && <p role="alert" className="mb-2 text-sm text-danger">{t(speech.error)}</p>}
      <form onSubmit={submit} className="rounded-2xl border border-border bg-card p-3 shadow-card">
        <label htmlFor="finance-question" className="sr-only">{t("Ask a question about your finances")}</label>
        <Textarea
          id="finance-question"
          value={question + (interim ? `${question ? " " : ""}${interim}` : "")}
          onChange={(event) => { setQuestion(event.target.value); setInterim(""); }}
          placeholder={t("Ask about your spending, balances, budgets, or goals…")}
          maxLength={1000}
          rows={3}
          lang={(spokenLanguage ?? language) === "bn" ? "bn" : "en"}
          disabled={pending || speech.listening || speech.transcribing}
          className="min-h-20 border-0 bg-transparent shadow-none focus:ring-0"
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={speech.listening ? speech.stop : speech.start}
              disabled={speech.supported === false || pending || speech.starting || speech.transcribing}
              aria-pressed={speech.listening}
              aria-label={speech.listening ? t("Stop recording") : t("Start voice input")}
              title={speech.supported === false ? t("Voice input isn't supported in this browser") : speech.listening ? t("Stop recording") : t("Start voice input")}
              className="grid size-10 cursor-pointer place-items-center rounded-xl border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
            >
              {speech.listening ? <MicOff className="size-4 text-danger" /> : <Mic className="size-4" />}
            </button>
            <p className="hidden text-xs text-muted-foreground sm:block">{t("Answers use only verified figures from your account.")}</p>
          </div>
          <Button type="submit" size="sm" disabled={(!question.trim() && !interim) || speech.starting || speech.listening || speech.transcribing} loading={pending}><Send className="size-4" /> {t("Ask")}</Button>
        </div>
        {speech.starting && <p className="mt-2 text-xs text-primary" aria-live="polite">{t("Starting microphone…")}</p>}
        {speech.transcribing && <p className="mt-2 text-xs text-primary" aria-live="polite">{t("Transcribing audio…")}</p>}
        {speech.listening && <p className="mt-2 text-xs text-primary" aria-live="polite">{t("Listening… tap the microphone to stop")}</p>}
        {speech.supported === false && <p className="mt-2 text-xs text-muted-foreground">{t("Voice input isn't supported in this browser. You can type instead.")}</p>}
        <p className="mt-2 text-xs text-muted-foreground">{t("Voice audio and chat messages are sent to the configured AI provider; Finora doesn't save them to your account.")}</p>
      </form>
    </div>
  );
}
