"use client";

import { AlertCircle, ArrowRight, Trash2 } from "lucide-react";
import { Input, Label, Select } from "@/components/ui/input";
import { Segmented } from "@/components/ui/misc";
import { parseMoneyInput } from "@/lib/money";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/locale-provider";

export type TxType = "EXPENSE" | "INCOME" | "TRANSFER";

export type Draft = {
  clientId: string;
  type: TxType;
  amount: string;
  description: string;
  categoryId: string | null;
  accountId: string | null;
  toAccountId: string | null;
  date: string;
  sourceText?: string;
  issues?: string[];
  accountCandidates?: string[];
};

export type AccountOpt = { id: string; name: string };
export type CategoryOpt = { id: string; name: string; kind: "EXPENSE" | "INCOME" };

/** UI-side completeness check. The server re-validates everything. */
export function draftProblems(d: Draft): string[] {
  const p: string[] = [];
  const amt = parseMoneyInput(d.amount);
  if (!amt || Number(amt) <= 0) p.push("Enter an amount");
  if (!d.accountId) p.push(d.type === "TRANSFER" ? "Choose the source account" : "Choose an account");
  if (d.type === "TRANSFER") {
    if (!d.toAccountId) p.push("Choose the destination account");
    else if (d.toAccountId === d.accountId) p.push("Accounts must be different");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) p.push("Pick a date");
  return p;
}

const TYPE_OPTIONS = [
  { value: "EXPENSE", label: "Expense" },
  { value: "INCOME", label: "Income" },
  { value: "TRANSFER", label: "Transfer" },
] as const;

const accent: Record<TxType, string> = { EXPENSE: "bg-danger", INCOME: "bg-success", TRANSFER: "bg-primary" };

export function DraftRow({
  draft, onChange, onRemove, accounts, categories, showErrors, bare,
}: {
  draft: Draft;
  onChange: (d: Draft) => void;
  onRemove?: () => void;
  accounts: AccountOpt[];
  categories: CategoryOpt[];
  showErrors?: boolean;
  bare?: boolean;
}) {
  const { t } = useLocale();
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => onChange({ ...draft, [k]: v });
  const kindCats = categories.filter((c) => c.kind === (draft.type === "INCOME" ? "INCOME" : "EXPENSE"));
  const id = draft.clientId;
  const problems = showErrors ? draftProblems(draft) : [];
  const accountMissing = !draft.accountId;
  const candidateIds = new Set(draft.accountCandidates ?? []);
  const sortedAccounts = candidateIds.size ? [...accounts].sort((a, b) => Number(candidateIds.has(b.id)) - Number(candidateIds.has(a.id))) : accounts;

  const body = (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-3">
        <Segmented
          value={draft.type}
          options={TYPE_OPTIONS.map((option) => ({ ...option, label: t(option.label) }))}
          onChange={(t) => onChange({ ...draft, type: t, categoryId: null, toAccountId: t === "TRANSFER" ? draft.toAccountId : null })}
        />
        {onRemove && (
          <button type="button" onClick={onRemove} className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-danger-soft hover:text-danger" aria-label={t("Remove this transaction")}>
            <Trash2 className="size-4" />
          </button>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-[9rem_1fr]">
        <div>
          <Label htmlFor={`${id}-amt`}>{t("Amount (৳)")}</Label>
          <Input
            id={`${id}-amt`}
            inputMode="decimal"
            value={draft.amount}
            onChange={(e) => set("amount", e.target.value)}
            placeholder="0"
            className={cn("num text-base font-semibold", problems.includes("Enter an amount") && "border-danger")}
            aria-invalid={problems.includes("Enter an amount")}
          />
        </div>
        <div>
          <Label htmlFor={`${id}-desc`}>{t("Description")}</Label>
          <Input id={`${id}-desc`} value={draft.description} onChange={(e) => set("description", e.target.value)} placeholder="e.g. Bus fare" maxLength={200} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {draft.type !== "TRANSFER" && (
          <div>
            <Label htmlFor={`${id}-cat`}>{t("Category")}</Label>
            <Select id={`${id}-cat`} value={draft.categoryId ?? ""} onChange={(e) => set("categoryId", e.target.value || null)}>
              <option value="">{t("Uncategorized")}</option>
              {kindCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
        )}
        <div className={cn(draft.type === "TRANSFER" && "sm:col-span-2")}>
          {draft.type === "TRANSFER" ? (
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
              <div>
                <Label htmlFor={`${id}-acc`}>{t("From")}</Label>
                <Select id={`${id}-acc`} value={draft.accountId ?? ""} onChange={(e) => set("accountId", e.target.value || null)} className={cn(accountMissing && "border-warning")}>
                  <option value="">{t("Choose…")}</option>
                  {sortedAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </Select>
              </div>
              <ArrowRight className="mb-3 size-4 text-muted-foreground" aria-hidden />
              <div>
                <Label htmlFor={`${id}-to`}>{t("To")}</Label>
                <Select id={`${id}-to`} value={draft.toAccountId ?? ""} onChange={(e) => set("toAccountId", e.target.value || null)} className={cn(!draft.toAccountId && "border-warning")}>
                  <option value="">{t("Choose…")}</option>
                  {sortedAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </Select>
              </div>
            </div>
          ) : (
            <>
              <Label htmlFor={`${id}-acc`}>{t(draft.type === "INCOME" ? "Received in" : "Paid from")}</Label>
              <Select id={`${id}-acc`} value={draft.accountId ?? ""} onChange={(e) => set("accountId", e.target.value || null)} className={cn(accountMissing && "border-warning bg-warning/5")}>
                <option value="">{t("Choose account…")}</option>
                {sortedAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}{candidateIds.has(a.id) ? "  ← possible" : ""}</option>)}
              </Select>
            </>
          )}
        </div>
        <div>
          <Label htmlFor={`${id}-date`}>{t("Date")}</Label>
          <Input id={`${id}-date`} type="date" value={draft.date} onChange={(e) => set("date", e.target.value)} />
        </div>
      </div>

      {draft.sourceText && <p className="rounded-lg bg-muted px-3 py-2 text-xs leading-relaxed text-muted-foreground" lang="bn">“{draft.sourceText}”</p>}

      {(draft.issues?.length ?? 0) > 0 && (
        <ul className="space-y-1">
          {draft.issues!.map((m) => (
            <li key={m} className="flex items-start gap-1.5 text-xs text-warning"><AlertCircle className="mt-px size-3.5 shrink-0" /> {t(m)}</li>
          ))}
        </ul>
      )}
      {problems.length > 0 && <p role="alert" className="text-xs text-danger">{problems.map(t).join(" · ")}</p>}
    </div>
  );

  if (bare) return body;
  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-4 pl-5 shadow-card">
      <span className={cn("absolute inset-y-0 left-0 w-1", accent[draft.type])} aria-hidden />
      {body}
    </div>
  );
}
