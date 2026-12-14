"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeftRight, ArrowDownLeft, ArrowUpRight, Receipt, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/misc";
import { formatMoney } from "@/lib/money";
import { relativeDayLabel } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/locale-provider";
import { deleteTransactionAction, loadTransactionsAction, updateTransactionAction } from "@/app/(app)/actions";
import { DraftRow, draftProblems, type AccountOpt, type CategoryOpt, type Draft } from "./draft-row";
import type { SerializedTransaction } from "@/server/services/transactions";
import type { TransactionFilters } from "@/server/services/transactions";

type Props = {
  initial: SerializedTransaction[];
  nextCursor: string | null;
  filters?: TransactionFilters;
  accounts: AccountOpt[];
  categories: CategoryOpt[];
  currency: string;
  today: string;
  emptyHint?: boolean;
};

export function TransactionList({ initial, nextCursor, filters = {}, accounts, categories, currency, today, emptyHint }: Props) {
  const { language, t } = useLocale();
  const [items, setItems] = useState(initial);
  const [cursor, setCursor] = useState(nextCursor);
  const [editing, setEditing] = useState<SerializedTransaction | null>(null);
  const [loading, startLoading] = useTransition();

  // Re-sync when the server sends fresh data (after a mutation / filter change).
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) { setSeen(initial); setItems(initial); setCursor(nextCursor); }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={<Receipt className="size-5" />}
        title={t("No transactions yet")}
        body={emptyHint ? t("Tap the mic and tell me what you spent.") : t("Nothing matches these filters.")}
        action={emptyHint ? <Button asChild><Link href="/add">{t("Add your first")}</Link></Button> : undefined}
      />
    );
  }

  const groups: { day: string; rows: SerializedTransaction[] }[] = [];
  for (const t of items) {
    const last = groups[groups.length - 1];
    if (last?.day === t.date) last.rows.push(t); else groups.push({ day: t.date, rows: [t] });
  }

  return (
    <>
      <div className="space-y-5">
        {groups.map((g) => (
          <section key={g.day}>
            <h3 className="mb-1.5 px-1 text-xs font-medium text-muted-foreground">{relativeDayLabel(g.day, today, language === "bn" ? "bn-BD" : "en-GB")}</h3>
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-card">
              {g.rows.map((t) => <Row key={t.id} t={t} currency={currency} onClick={() => setEditing(t)} />)}
            </ul>
          </section>
        ))}
      </div>
      {cursor && (
        <Button variant="secondary" className="mx-auto mt-5 flex" loading={loading}
          onClick={() => startLoading(async () => {
            const r = await loadTransactionsAction(filters, cursor);
            setItems((p) => [...p, ...r.items]); setCursor(r.nextCursor);
          })}>{t("Load more")}</Button>
      )}
      {editing && <EditDialog key={editing.id} t={editing} accounts={accounts} categories={categories} onClose={() => setEditing(null)} />}
    </>
  );
}

function Row({ t: transaction, currency, onClick }: { t: SerializedTransaction; currency: string; onClick: () => void }) {
  const { t } = useLocale();
  const Icon = transaction.type === "INCOME" ? ArrowDownLeft : transaction.type === "TRANSFER" ? ArrowLeftRight : ArrowUpRight;
  const title = transaction.description || transaction.category?.name || (transaction.type === "TRANSFER" ? t("Transfer") : t("Transaction"));
  const meta = transaction.type === "TRANSFER" ? `${transaction.account.name} → ${transaction.toAccount?.name}` : [transaction.category?.name, transaction.account.name].filter(Boolean).join(" · ");
  return (
    <li>
      <button onClick={onClick} className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-muted/60 active:bg-muted">
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl",
          transaction.type === "INCOME" ? "bg-success-soft text-success" : transaction.type === "EXPENSE" ? "bg-muted text-foreground/70" : "bg-primary/10 text-primary")}>
          <Icon className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{title}</span>
          <span className="block truncate text-xs text-muted-foreground">{meta}</span>
        </span>
        <span className={cn("num shrink-0 text-sm font-semibold", transaction.type === "INCOME" && "text-success")}>
          {transaction.type === "EXPENSE" ? "−" : transaction.type === "INCOME" ? "+" : ""}{formatMoney(transaction.amount, currency)}
        </span>
      </button>
    </li>
  );
}

function EditDialog({ t, accounts, categories, onClose }: { t: SerializedTransaction; accounts: AccountOpt[]; categories: CategoryOpt[]; onClose: () => void }) {
  const { t: translate } = useLocale();
  const [d, setD] = useState<Draft>({
    clientId: t.id, type: t.type, amount: t.amount, description: t.description, categoryId: t.category?.id ?? null,
    accountId: t.account.id, toAccountId: t.toAccount?.id ?? null, date: t.date,
  });
  const [show, setShow] = useState(false);
  const [pending, start] = useTransition();
  // The account may be archived and so absent from the picker; keep it selectable.
  const accs = [...accounts];
  for (const a of [t.account, t.toAccount]) if (a && !accs.some((x) => x.id === a.id)) accs.push({ id: a.id, name: `${a.name} (archived)` });

  const save = () => {
    if (draftProblems(d).length) return setShow(true);
    start(async () => {
      const r = await updateTransactionAction(t.id, { type: d.type, amount: d.amount, description: d.description, categoryId: d.categoryId, accountId: d.accountId, toAccountId: d.toAccountId, date: d.date });
      if (r.ok) { toast.success(translate("Transaction updated")); onClose(); } else toast.error(translate(r.error));
    });
  };
  const del = () => {
    if (!confirm(translate("Delete this transaction? The account balance will be restored."))) return;
    start(async () => {
      const r = await deleteTransactionAction(t.id);
      if (r.ok) { toast.success(translate("Transaction deleted")); onClose(); } else toast.error(translate(r.error));
    });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={translate("Edit transaction")} description={translate("Balances adjust automatically.")}>
        <DraftRow bare draft={d} onChange={setD} accounts={accs} categories={categories} showErrors={show} />
        <div className="mt-5 flex gap-2">
          <Button variant="danger" size="lg" onClick={del} disabled={pending} aria-label={translate("Delete transaction")}><Trash2 className="size-4" /></Button>
          <Button size="lg" className="flex-1" onClick={save} loading={pending}>{translate("Save changes")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
