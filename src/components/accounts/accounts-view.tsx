"use client";

import { useState, useTransition } from "react";
import { Archive, ArchiveRestore, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/misc";
import { formatMoney } from "@/lib/money";
import { archiveAccountAction, deleteAccountAction } from "@/app/(app)/actions";
import { useLocale } from "@/components/locale-provider";
import { AccountDialog, type AccountFormInitial } from "./account-dialog";
import { AccountIcon } from "./account-meta";

type Acc = { id: string; name: string; type: string; balance: string; openingBalance: string; archived: boolean };

export function AccountsView({ accounts, total, currency }: { accounts: Acc[]; total: string; currency: string }) {
  const { t } = useLocale();
  const [dialog, setDialog] = useState<AccountFormInitial | null>(null);
  const [pending, start] = useTransition();
  const active = accounts.filter((a) => !a.archived);
  const archived = accounts.filter((a) => a.archived);

  const blank: AccountFormInitial = { name: "", type: "CASH", openingBalance: "0.00" };

  function act(fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) {
    start(async () => {
      const r = await fn();
      if (r.ok) toast.success(ok);
      else toast.error(r.error ?? "Failed");
    });
  }

  return (
    <>
      <Card className="mb-6 overflow-hidden animate-rise">
        <div className="flex items-end justify-between gap-4 bg-ink p-6 text-ink-foreground">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider opacity-60">{t("Combined balance")}</p>
            <p className="num mt-2 text-4xl font-semibold tracking-tight">{formatMoney(total, currency)}</p>
            <p className="mt-1 text-xs opacity-60">{active.length} {t(active.length === 1 ? "active account" : "active accounts")}</p>
          </div>
          <Button variant="brand" onClick={() => setDialog(blank)}><Plus className="size-4" /> {t("Add account")}</Button>
        </div>
      </Card>

      {active.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Wallet className="size-5" />}
            title={t("Add your first account")}
            body={t("Create accounts like Cash, bKash or your bank. The AI matches what you say to these names.")}
            action={<Button onClick={() => setDialog(blank)}><Plus className="size-4" /> {t("Add account")}</Button>}
          />
        </Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {active.map((a, i) => (
            <li key={a.id} style={{ animationDelay: `${i * 40}ms` }} className="animate-rise">
              <AccountCard
                a={a}
                currency={currency}
                pending={pending}
                onEdit={() => setDialog({ id: a.id, name: a.name, type: a.type as AccountFormInitial["type"], openingBalance: a.openingBalance })}
                onArchive={() => act(() => archiveAccountAction(a.id, true), t("Account archived"))}
                onDelete={() => { if (confirm(`${t("Delete")} "${a.name}"? ${t("This can't be undone.")}`)) act(() => deleteAccountAction(a.id), t("Account deleted")); }}
              />
            </li>
          ))}
        </ul>
      )}

      {archived.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-medium text-muted-foreground">{t("Archived")}</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {archived.map((a) => (
              <li key={a.id}>
                <Card className="flex items-center justify-between gap-3 p-4 opacity-70">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{a.name}</p>
                    <p className="num text-xs text-muted-foreground">{formatMoney(a.balance, currency)}</p>
                  </div>
                  <Button variant="secondary" size="sm" disabled={pending} onClick={() => act(() => archiveAccountAction(a.id, false), t("Account restored"))}>
                    <ArchiveRestore className="size-3.5" /> {t("Restore")}
                  </Button>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}

      {dialog && <AccountDialog key={dialog.id ?? "new"} open onOpenChange={(o) => !o && setDialog(null)} initial={dialog} />}
    </>
  );
}

function AccountCard({ a, currency, pending, onEdit, onArchive, onDelete }: { a: Acc; currency: string; pending: boolean; onEdit: () => void; onArchive: () => void; onDelete: () => void }) {
  const { t } = useLocale();
  const negative = Number(a.balance) < 0;
  return (
    <Card className="group p-4 transition-shadow hover:shadow-pop">
      <div className="flex items-start justify-between">
        <div className="grid size-10 place-items-center rounded-xl bg-muted text-foreground/80"><AccountIcon type={a.type} className="size-[18px]" /></div>
        <div className="flex gap-0.5 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
          <button onClick={onEdit} className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`${t("Edit account")} ${a.name}`}><Pencil className="size-4" /></button>
          <button onClick={onArchive} disabled={pending} className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`${t("Archive")} ${a.name}`}><Archive className="size-4" /></button>
          <button onClick={onDelete} disabled={pending} className="rounded-lg p-2 text-muted-foreground hover:bg-danger-soft hover:text-danger" aria-label={`${t("Delete")} ${a.name}`}><Trash2 className="size-4" /></button>
        </div>
      </div>
      <p className="mt-4 text-sm text-muted-foreground">{a.name}</p>
      <p className={`num text-2xl font-semibold tracking-tight ${negative ? "text-danger" : ""}`}>{formatMoney(a.balance, currency)}</p>
    </Card>
  );
}
