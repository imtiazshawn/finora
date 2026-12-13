"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Input, Select } from "@/components/ui/input";

export function TransactionFilters({ accounts, categories }: { accounts: { id: string; name: string }[]; categories: { id: string; name: string }[] }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function update(key: string, value: string) {
    const next = new URLSearchParams(sp.toString());
    if (value) next.set(key, value); else next.delete(key);
    router.replace(`/transactions?${next.toString()}`);
  }
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className="mb-5 grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search" value={q} placeholder="Search descriptions" aria-label="Search" className="pl-9"
          onChange={(e) => { setQ(e.target.value); clearTimeout(timer.current); const v = e.target.value; timer.current = setTimeout(() => update("q", v.trim()), 350); }}
        />
      </div>
      <Select aria-label="Type" value={sp.get("type") ?? ""} onChange={(e) => update("type", e.target.value)}>
        <option value="">All types</option><option value="EXPENSE">Expenses</option><option value="INCOME">Income</option><option value="TRANSFER">Transfers</option>
      </Select>
      <Select aria-label="Account" value={sp.get("account") ?? ""} onChange={(e) => update("account", e.target.value)}>
        <option value="">All accounts</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </Select>
      <Select aria-label="Category" value={sp.get("category") ?? ""} onChange={(e) => update("category", e.target.value)}>
        <option value="">All categories</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </Select>
    </div>
  );
}
