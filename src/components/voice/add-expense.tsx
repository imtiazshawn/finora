"use client";

import { useCallback, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Check, Keyboard, Mic, MicOff, Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/locale-provider";
import { bengaliDigits } from "@/lib/i18n";
import { parseExpensesAction } from "@/app/(app)/add/actions";
import { saveTransactionsAction } from "@/app/(app)/actions";
import { DraftRow, draftProblems, type AccountOpt, type CategoryOpt, type Draft } from "@/components/transactions/draft-row";
import { useSpeech } from "./use-speech";

const EXAMPLES = [
  "আজকে ৩০ টাকা ক্যাশ দিয়ে গাড়ি ভাড়া দিয়েছি, বিকাশ দিয়ে ২৭৯ টাকার মুরগি কিনেছি",
  "gotkal bkash e 500 taka bill dilam, cash e 120 taka chaa nasta",
  "Paid 450 for lunch from cash and received 25000 salary in bank",
];

type Mode = "ai" | "manual";

function blankDraft(today: string, accounts: AccountOpt[]): Draft {
  return {
    clientId: `m-${Math.random().toString(36).slice(2, 8)}`,
    type: "EXPENSE", amount: "", description: "", categoryId: null,
    accountId: accounts.length === 1 ? accounts[0].id : null, toAccountId: null, date: today,
  };
}

export function AddExpense({ accounts, categories, today }: { accounts: AccountOpt[]; categories: CategoryOpt[]; today: string }) {
  const router = useRouter();
  const { language, t } = useLocale();
  const [mode, setMode] = useState<Mode>("ai");
  const [text, setText] = useState("");
  const [interim, setInterim] = useState("");
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [parsing, startParsing] = useTransition();
  const [saving, startSaving] = useTransition();
  // One key per review session: a double-tap or retry of the same batch can never save twice.
  const keyRef = useRef<string>("");
  const textRef = useRef<HTMLTextAreaElement>(null);

  const appendFinal = useCallback((t: string) => setText((prev) => (prev ? prev.replace(/\s+$/, "") + " " : "") + t), []);
  const speech = useSpeech(appendFinal, setInterim);

  function extract(source = text) {
    const value = source.trim();
    if (!value) return setParseError(t("Say or type what you spent first."));
    if (speech.listening) speech.stop();
    setParseError(null);
    startParsing(async () => {
      const res = await parseExpensesAction(value);
      if (!res.ok) return setParseError(t(res.error));
      keyRef.current = crypto.randomUUID();
      setShowErrors(false);
      setDrafts(res.drafts);
    });
  }

  function startManual() {
    keyRef.current = crypto.randomUUID();
    setDrafts([blankDraft(today, accounts)]);
    setShowErrors(false);
  }

  function save() {
    if (!drafts) return;
    if (drafts.some((d) => draftProblems(d).length > 0)) {
      setShowErrors(true);
      toast.error(t("Fix the highlighted fields first"));
      return;
    }
    startSaving(async () => {
      const res = await saveTransactionsAction({
        idempotencyKey: keyRef.current,
        transactions: drafts.map((d) => ({
          type: d.type, amount: d.amount, description: d.description, categoryId: d.categoryId,
          accountId: d.accountId, toAccountId: d.toAccountId, date: d.date,
        })),
      });
      if (res.ok) {
        toast.success(drafts.length === 1
          ? t("Transaction saved")
          : language === "bn"
            ? `${bengaliDigits(String(drafts.length), language)}টি লেনদেন সংরক্ষিত হয়েছে`
            : `${drafts.length} transactions saved`);
        router.push("/dashboard");
      } else if (res.duplicate) {
        toast.info(t("Already saved"));
        router.push("/dashboard");
      } else toast.error(res.error);
    });
  }

  const updateDraft = (i: number) => (d: Draft) => setDrafts((all) => all && all.map((x, j) => (j === i ? d : x)));
  const removeDraft = (i: number) => setDrafts((all) => (all ? all.filter((_, j) => j !== i) : all));
  const readyCount = useMemo(() => (drafts ?? []).filter((d) => draftProblems(d).length === 0).length, [drafts]);

  // ───────── Review screen ─────────
  if (drafts) {
    return (
      <div className="animate-rise">
        <button onClick={() => setDrafts(null)} className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> {t("Back")}
        </button>
        <div className="mb-5">
          <h2 className="text-xl font-semibold tracking-tight">{t(mode === "ai" ? "Review before saving" : "New transaction")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(mode === "ai" ? "Nothing is saved yet. Check each row — you can edit, add or remove anything." : "Fill in the details and save.")}
          </p>
        </div>
        <div className="space-y-3">
          {drafts.map((d, i) => (
            <div key={d.clientId} style={{ animationDelay: `${i * 50}ms` }} className="animate-rise">
              <DraftRow draft={d} onChange={updateDraft(i)} onRemove={drafts.length > 1 ? () => removeDraft(i) : undefined} accounts={accounts} categories={categories} showErrors={showErrors} />
            </div>
          ))}
        </div>
        <button
          onClick={() => setDrafts((all) => [...(all ?? []), blankDraft(today, accounts)])}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-input py-3 text-sm font-medium text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
        >
          <Plus className="size-4" /> {t("Add another")}
        </button>
        <div className="sticky bottom-[5.5rem] z-10 mt-5 md:bottom-4">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card/90 p-3 shadow-pop backdrop-blur-xl">
            <p className="pl-2 text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">{bengaliDigits(String(readyCount), language)}</span> {t("of")} {bengaliDigits(String(drafts.length), language)} {t("ready")}
            </p>
            <Button size="lg" onClick={save} loading={saving} disabled={drafts.length === 0}>
              <Check className="size-4" /> {t("Confirm & save")}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // ───────── Capture screen ─────────
  return (
    <div className="animate-rise">
      <Segmented<Mode> value={mode} onChange={(m) => { setMode(m); setParseError(null); }} options={[{ value: "ai", label: t("Speak or type") }, { value: "manual", label: t("Manual") }]} className="mb-6 w-full sm:w-auto" />

      {mode === "manual" ? (
        <div className="rounded-2xl border border-border bg-card p-6 text-center shadow-card">
          <p className="text-sm text-muted-foreground">{t("Prefer to fill the fields yourself?")}</p>
          <Button className="mt-4" size="lg" onClick={startManual}><Keyboard className="size-4" /> {t("Enter a transaction")}</Button>
        </div>
      ) : (
        <div>
          <div className="flex flex-col items-center py-4">
            <div className="relative">
              {speech.listening && <span className="absolute inset-0 rounded-full animate-pulse-ring" aria-hidden />}
              <button
                type="button"
                onClick={speech.listening ? speech.stop : speech.start}
                disabled={speech.supported === false || parsing || speech.starting || speech.transcribing}
                aria-pressed={speech.listening}
                aria-label={t(speech.listening ? "Stop recording" : "Start recording")}
                className={cn(
                  "relative grid size-28 place-items-center rounded-full text-white shadow-pop transition-all duration-200 active:scale-95 disabled:opacity-40",
                  speech.listening ? "bg-danger" : "bg-gradient-to-br from-primary to-[#7c3aed] hover:scale-105",
                )}
              >
                {speech.listening ? <MicOff className="size-10" /> : <Mic className="size-10" />}
              </button>
            </div>
            <p className="mt-4 text-sm font-medium" aria-live="polite">
              {speech.transcribing ? t("Transcribing audio…") : speech.starting ? t("Starting microphone…") : speech.listening ? t("Listening… tap to stop") : speech.supported === false ? t("Voice isn't available here") : t("Tap and speak")}
            </p>
            {speech.supported === false && <p className="mt-3 max-w-sm text-center text-xs text-muted-foreground">{t("Your browser doesn't support audio recording for voice input. Type below instead.")}</p>}
            {speech.error && <p role="alert" className="mt-3 max-w-sm text-center text-xs text-danger">{t(speech.error)}</p>}
            <p className="mt-3 max-w-sm text-center text-xs text-muted-foreground">{t("Audio is sent to the configured AI provider for transcription. Finora doesn't save the audio; only entries you confirm are recorded.")}</p>
          </div>

          <div className="relative">
            <Textarea
              ref={textRef}
              value={text + (interim ? (text ? " " : "") + interim : "")}
              onChange={(e) => { setText(e.target.value); setInterim(""); }}
              placeholder={t("Or type here — in Bangla, Banglish or English…")}
              rows={4}
              maxLength={1500}
              lang={language === "bn" ? "bn" : "en"}
              className={cn("text-base", interim && "text-muted-foreground")}
              aria-label={t("Describe your expenses")}
            />
          </div>

          {parseError && <p role="alert" className="mt-3 rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm text-danger">{parseError}</p>}

          <Button size="lg" className="mt-4 w-full" onClick={() => extract()} loading={parsing} disabled={(!text.trim() && !interim) || speech.starting || speech.listening || speech.transcribing}>
            {!parsing && <Sparkles className="size-4" />} {parsing ? t("Reading your note…") : t("Extract transactions")}
          </Button>

          <div className="mt-8">
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">{t("Try saying")}</p>
            <ul className="space-y-2">
              {EXAMPLES.map((ex) => (
                <li key={ex}>
                  <button type="button" onClick={() => { setText(ex); textRef.current?.focus(); }} className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-left text-[13px] leading-relaxed text-muted-foreground transition-colors hover:border-input hover:text-foreground">
                    “{ex}”
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
