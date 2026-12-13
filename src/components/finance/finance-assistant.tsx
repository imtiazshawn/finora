"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Bot, Send, Sparkles } from "lucide-react";
import { askFinanceAssistantAction } from "@/app/(app)/finance/actions";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/misc";
import { Textarea } from "@/components/ui/input";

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
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = question.trim();
    if (!text || pending) return;
    setError(null);
    startTransition(async () => {
      const history = messages.map(({ role, content }) => ({ role, content })).slice(-8);
      const result = await askFinanceAssistantAction({ question: text, history });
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
    });
  }

  return (
    <div className="mx-auto max-w-3xl">
      {messages.length === 0 ? (
        <Card className="mb-4">
          <EmptyState
            icon={<Bot className="size-5" />}
            title="Your finances, in context"
            body="Ask about your real accounts, budgets, income, expenses, goals, and repayments. Exact figures are calculated by the app and shown separately."
          />
        </Card>
      ) : (
        <div className="mb-4 space-y-4" aria-live="polite">
          {messages.map((message) => (
            <div key={message.id} className={message.role === "user" ? "ml-8 flex justify-end" : "mr-4"}>
              <div className={message.role === "user" ? "max-w-xl rounded-2xl rounded-br-md bg-primary px-4 py-3 text-primary-foreground" : "max-w-2xl"}>
                {message.role === "assistant" && (
                  <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-primary"><Sparkles className="size-3.5" /> Finance assistant</p>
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
          {pending && <p className="text-sm text-muted-foreground" role="status">Reviewing your financial data…</p>}
        </div>
      )}

      {error && <p className="mb-3 rounded-xl bg-danger-soft px-3.5 py-3 text-sm text-danger" role="alert">{error}</p>}

      {messages.length === 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {starters.map((starter) => (
            <button key={starter} type="button" onClick={() => setQuestion(starter)} className="rounded-full border border-border bg-card px-3 py-2 text-left text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
              {starter}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={submit} className="rounded-2xl border border-border bg-card p-3 shadow-card">
        <label htmlFor="finance-question" className="sr-only">Ask a question about your finances</label>
        <Textarea
          id="finance-question"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask about your spending, balances, budgets, or goals…"
          maxLength={1000}
          rows={3}
          disabled={pending}
          className="min-h-20 border-0 bg-transparent shadow-none focus:ring-0"
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">Answers use only verified figures from your account.</p>
          <Button type="submit" size="sm" disabled={!question.trim()} loading={pending}><Send className="size-4" /> Ask</Button>
        </div>
      </form>
    </div>
  );
}
