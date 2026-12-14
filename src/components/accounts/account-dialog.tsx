"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { FieldError, Input, Label, Select } from "@/components/ui/input";
import { createAccountAction, updateAccountAction } from "@/app/(app)/actions";
import { useLocale } from "@/components/locale-provider";
import { ACCOUNT_PRESETS, ACCOUNT_TYPES, type AccountTypeValue } from "./account-meta";

export type AccountFormInitial = { id?: string; name: string; type: AccountTypeValue; openingBalance: string };

export function AccountDialog({ open, onOpenChange, initial }: { open: boolean; onOpenChange: (o: boolean) => void; initial: AccountFormInitial }) {
  const { t } = useLocale();
  const editing = Boolean(initial.id);
  const [name, setName] = useState(initial.name);
  const [type, setType] = useState<AccountTypeValue>(initial.type);
  const [opening, setOpening] = useState(initial.openingBalance === "0.00" ? "" : initial.openingBalance);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    start(async () => {
      const payload = { name, type, openingBalance: opening || "0" };
      const res = editing ? await updateAccountAction(initial.id!, payload) : await createAccountAction(payload);
      if (!res.ok) return setError(res.error);
      toast.success(t(editing ? "Account updated" : "Account added"));
      onOpenChange(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t(editing ? "Edit account" : "New account")} description={editing ? undefined : t("Where your money lives — Cash, bKash, a bank…")}>
        <form onSubmit={submit} className="space-y-4">
          {!editing && (
            <div className="flex flex-wrap gap-2">
              {ACCOUNT_PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => { setName(p.name); setType(p.type); }}
                  className="rounded-full border border-border bg-card px-3 py-1.5 text-[13px] font-medium transition-colors hover:bg-muted"
                >
                  {p.name}
                </button>
              ))}
            </div>
          )}
          <div>
            <Label htmlFor="acc-name">{t("Name")}</Label>
            <Input id="acc-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={t("e.g. bKash personal")} required autoFocus={!editing} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="acc-type">{t("Type")}</Label>
              <Select id="acc-type" value={type} onChange={(e) => setType(e.target.value as AccountTypeValue)}>
                {ACCOUNT_TYPES.map((option) => <option key={option.value} value={option.value}>{t(option.label)}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="acc-open">{t(editing ? "Opening balance" : "Current balance")}</Label>
              <Input id="acc-open" inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="0" className="num" />
            </div>
          </div>
          {editing && <p className="text-xs text-muted-foreground">{t("Changing the opening balance shifts the current balance by the same amount.")}</p>}
          <FieldError>{error ? t(error) : undefined}</FieldError>
          <Button type="submit" size="lg" className="w-full" loading={pending}>{t(editing ? "Save changes" : "Add account")}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
