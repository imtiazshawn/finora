"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, CircleDollarSign, CreditCard, Pause, Play, Plus } from "lucide-react";
import {
  createDebtAction,
  recordDebtPaymentAction,
  setDebtActiveAction,
} from "@/app/(app)/finance/actions";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/misc";
import { Input, Label, Select } from "@/components/ui/input";
import { formatMoney } from "@/lib/money";
import { useLocale } from "@/components/locale-provider";

type Account = { id: string; name: string };
type Debt = {
  id: string;
  name: string;
  lender: string;
  originalAmount: string;
  outstandingAmount: string;
  paidAmount: string;
  progressPercent: number;
  monthlyPayment: string | null;
  dueDay: number | null;
  nextDue: string | null;
  active: boolean;
  account: Account;
  payments: { id: string; amount: string; paidAt: string }[];
};
type DebtPlan = {
  debts: Debt[];
  totalOutstanding: string;
  monthlyCommitments: string;
  averageMonthlyIncome: string;
  averageMonthlyExpenses: string;
  availableAfterCommitments: string;
  affordabilityKnown: boolean;
};

export function DebtManager({
  plan,
  accounts,
  today,
  currency,
}: {
  plan: DebtPlan;
  accounts: Account[];
  today: string;
  currency: string;
}) {
  const router = useRouter();
  const { t, language } = useLocale();
  const [name, setName] = useState("");
  const [lender, setLender] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [originalAmount, setOriginalAmount] = useState("");
  const [outstandingAmount, setOutstandingAmount] = useState("");
  const [monthlyPayment, setMonthlyPayment] = useState("");
  const [dueDay, setDueDay] = useState("");
  const [reviewCreate, setReviewCreate] = useState(false);
  const [paymentDebt, setPaymentDebt] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentAccount, setPaymentAccount] = useState(accounts[0]?.id ?? "");
  const [paymentDate, setPaymentDate] = useState(today);
  const [reviewPayment, setReviewPayment] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function prepareDebt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setReviewCreate(true);
  }

  function create() {
    startTransition(async () => {
      const result = await createDebtAction({
        name, lender, accountId, originalAmount, outstandingAmount,
        monthlyPayment, dueDay: dueDay ? Number(dueDay) : undefined, startDate: today,
      });
      if (!result.ok) {
        setError(result.error);
        setReviewCreate(false);
        return;
      }
      setName(""); setLender(""); setOriginalAmount(""); setOutstandingAmount("");
      setMonthlyPayment(""); setDueDay(""); setReviewCreate(false);
      router.refresh();
    });
  }

  function openPayment(debt: Debt) {
    setPaymentDebt(debt.id);
    setPaymentAmount(debt.monthlyPayment ?? debt.outstandingAmount);
    setPaymentAccount(accounts[0]?.id ?? "");
    setPaymentDate(today);
    setReviewPayment(false);
    setError(null);
  }

  function recordPayment() {
    if (!paymentDebt) return;
    startTransition(async () => {
      const result = await recordDebtPaymentAction({ debtId: paymentDebt, accountId: paymentAccount, amount: paymentAmount, paidAt: paymentDate });
      if (!result.ok) {
        setError(result.error);
        setReviewPayment(false);
        return;
      }
      setPaymentDebt(null);
      setReviewPayment(false);
      router.refresh();
    });
  }

  function toggleActive(debt: Debt) {
    if (confirmStatus !== debt.id) {
      setConfirmStatus(debt.id);
      return;
    }
    startTransition(async () => {
      const result = await setDebtActiveAction(debt.id, !debt.active);
      if (!result.ok) setError(result.error);
      else {
        setConfirmStatus(null);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4"><p className="text-xs text-muted-foreground">{t("Outstanding")}</p><p className="mt-1 text-xl font-semibold">{formatMoney(plan.totalOutstanding, currency)}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">{t("Monthly EMI commitments")}</p><p className="mt-1 text-xl font-semibold">{formatMoney(plan.monthlyCommitments, currency)}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">{t("After average expenses & EMIs")}</p><p className={`mt-1 text-xl font-semibold ${plan.availableAfterCommitments.startsWith("-") ? "text-danger" : ""}`}>{plan.affordabilityKnown ? formatMoney(plan.availableAfterCommitments, currency) : t("Not enough data")}</p></Card>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">{t("Affordability uses the previous three full months of recorded income and expenses. Repayments are recorded as expenses and reduce the principal balance; interest and fees are not calculated.")}</p>

      {plan.debts.length === 0 ? (
        <Card><EmptyState icon={<CreditCard className="size-5" />} title={t("No debts tracked")} body={t("Add a loan or borrowed balance to see the repayment progress and EMI schedule.")} /></Card>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {plan.debts.map((debt) => (
            <Card key={debt.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{debt.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{debt.lender} · {t("Pay from")} {debt.account.name}{debt.nextDue ? ` · ${t("Due")} ${debt.nextDue}` : ""}</p>
                </div>
                {debt.outstandingAmount !== "0.00" ? (
                  <button type="button" onClick={() => toggleActive(debt)} className="cursor-pointer rounded-lg p-2 text-muted-foreground hover:bg-muted" aria-label={`${confirmStatus === debt.id ? "Confirm" : debt.active ? "Pause" : "Resume"} ${debt.name}`}>
                    {confirmStatus === debt.id ? <Check className="size-4" /> : debt.active ? <Pause className="size-4" /> : <Play className="size-4" />}
                  </button>
                ) : <span className="rounded-full bg-success-soft px-2.5 py-1 text-xs font-medium text-success">{t("Paid")}</span>}
              </div>
              <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm text-muted-foreground">{t("Remaining")} <strong className="num text-lg text-foreground">{formatMoney(debt.outstandingAmount, currency)}</strong></p>
                <p className="text-xs text-muted-foreground">{t("of")} {formatMoney(debt.originalAmount, currency)}</p>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`${debt.name} repaid`} aria-valuenow={debt.progressPercent} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-primary" style={{ width: `${debt.progressPercent}%` }} />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{language === "bn" ? `${debt.progressPercent}% পরিশোধিত · ${formatMoney(debt.paidAmount, currency)} পরিশোধ হয়েছে` : `${debt.progressPercent}% repaid · ${formatMoney(debt.paidAmount, currency)} paid`}</p>
              {debt.monthlyPayment && <p className="mt-2 text-sm">{t("Monthly installment")}: <strong>{formatMoney(debt.monthlyPayment, currency)}</strong></p>}
              {confirmStatus === debt.id && <p className="mt-2 text-xs text-muted-foreground">{t("Press again to confirm")} {t(debt.active ? "pausing" : "resuming")} {t("this debt.")}</p>}

              {debt.active && (
                <div className="mt-4 border-t border-border pt-3">
                  {paymentDebt !== debt.id ? (
                    <Button size="sm" variant="secondary" onClick={() => openPayment(debt)} disabled={!accounts.length}><CircleDollarSign className="size-4" /> {t("Record repayment")}</Button>
                  ) : (
                    <form onSubmit={(event) => { event.preventDefault(); setReviewPayment(true); }} className="grid gap-3 sm:grid-cols-2">
                      <div><Label htmlFor={`payment-${debt.id}`}>{t("Principal repayment")}</Label><Input id={`payment-${debt.id}`} type="number" min="0.01" step="0.01" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} required disabled={reviewPayment} /></div>
                      <div><Label htmlFor={`payment-account-${debt.id}`}>{t("Paid from")}</Label><Select id={`payment-account-${debt.id}`} value={paymentAccount} onChange={(event) => setPaymentAccount(event.target.value)} disabled={reviewPayment}>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</Select></div>
                      <div><Label htmlFor={`payment-date-${debt.id}`}>{t("Payment date")}</Label><Input id={`payment-date-${debt.id}`} type="date" max={today} value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} required disabled={reviewPayment} /></div>
                      {!reviewPayment ? (
                        <div className="flex items-end gap-2"><Button type="submit" size="sm">{t("Review payment")}</Button><Button type="button" size="sm" variant="ghost" onClick={() => setPaymentDebt(null)}>{t("Cancel")}</Button></div>
                      ) : (
                        <div className="flex items-end gap-2"><Button type="button" size="sm" onClick={recordPayment} loading={pending}>{t("Confirm repayment")}</Button><Button type="button" size="sm" variant="ghost" onClick={() => setReviewPayment(false)}>{t("Edit")}</Button></div>
                      )}
                      {reviewPayment && <p className="text-xs text-muted-foreground sm:col-span-2">{t("This will create an expense transaction and reduce this debt's outstanding principal.")}</p>}
                    </form>
                  )}
                  {debt.payments.length > 0 && (
                    <div className="mt-3 space-y-1">
                      <p className="text-xs font-medium text-muted-foreground">{t("Recent repayments")}</p>
                      {debt.payments.map((payment) => <p key={payment.id} className="flex justify-between text-xs text-muted-foreground"><span>{payment.paidAt}</span><span>{formatMoney(payment.amount, currency)}</span></p>)}
                    </div>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <Card className="p-4 sm:p-5">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold"><Plus className="size-4 text-primary" /> {t("Add debt or EMI")}</h2>
        <form onSubmit={prepareDebt} className="grid gap-3 sm:grid-cols-2">
          <div><Label htmlFor="debt-name">{t("Debt name")}</Label><Input id="debt-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder={t("Car loan, borrowed from…")} required disabled={reviewCreate} /></div>
          <div><Label htmlFor="debt-lender">{t("Lender")}</Label><Input id="debt-lender" value={lender} onChange={(event) => setLender(event.target.value)} maxLength={80} required disabled={reviewCreate} /></div>
          <div><Label htmlFor="debt-original">{t("Original amount")}</Label><Input id="debt-original" type="number" min="0.01" step="0.01" value={originalAmount} onChange={(event) => setOriginalAmount(event.target.value)} required disabled={reviewCreate} /></div>
          <div><Label htmlFor="debt-outstanding">{t("Outstanding principal")}</Label><Input id="debt-outstanding" type="number" min="0.01" step="0.01" value={outstandingAmount} onChange={(event) => setOutstandingAmount(event.target.value)} required disabled={reviewCreate} /></div>
          <div><Label htmlFor="debt-installment">{t("Monthly installment (optional)")}</Label><Input id="debt-installment" type="number" min="0.01" step="0.01" value={monthlyPayment} onChange={(event) => setMonthlyPayment(event.target.value)} disabled={reviewCreate} /></div>
          <div><Label htmlFor="debt-day">{t("Payment due day (1–28)")}</Label><Input id="debt-day" type="number" min="1" max="28" value={dueDay} onChange={(event) => setDueDay(event.target.value)} disabled={reviewCreate} /></div>
          <div><Label htmlFor="debt-account">{t("Account for repayments")}</Label><Select id="debt-account" value={accountId} onChange={(event) => setAccountId(event.target.value)} required disabled={!accounts.length || reviewCreate}>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</Select></div>
          {!reviewCreate ? (
            <div className="flex items-end sm:justify-end"><Button type="submit" disabled={!accounts.length}>{t("Review debt")}</Button></div>
          ) : (
            <div className="flex items-end gap-2 sm:justify-end"><Button type="button" variant="secondary" onClick={() => setReviewCreate(false)}>{t("Edit")}</Button><Button type="button" onClick={create} loading={pending}>{t("Confirm & add debt")}</Button></div>
          )}
        </form>
        {reviewCreate && <p className="mt-3 rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">{language === "bn" ? <>পর্যালোচনা: {name || "ঋণ"} · বকেয়া {outstandingAmount || "—"} · {monthlyPayment ? `মাসিক কিস্তি ${monthlyPayment}` : "কিস্তির সময়সূচি নেই"}।</> : <>Review: {name || "Debt"} · outstanding {outstandingAmount || "—"} · {monthlyPayment ? `monthly EMI ${monthlyPayment}` : "no EMI schedule"}.</>}</p>}
        {error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}
      </Card>
    </div>
  );
}
