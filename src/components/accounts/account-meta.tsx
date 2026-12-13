import { Banknote, Building2, CreditCard, Smartphone, Wallet } from "lucide-react";

export const ACCOUNT_TYPES = [
  { value: "CASH", label: "Cash", icon: Banknote },
  { value: "BANK", label: "Bank", icon: Building2 },
  { value: "MOBILE_WALLET", label: "Mobile wallet", icon: Smartphone },
  { value: "CARD", label: "Card", icon: CreditCard },
  { value: "OTHER", label: "Other", icon: Wallet },
] as const;

export type AccountTypeValue = (typeof ACCOUNT_TYPES)[number]["value"];

export function AccountIcon({ type, className }: { type: string; className?: string }) {
  const Icon = ACCOUNT_TYPES.find((t) => t.value === type)?.icon ?? Wallet;
  return <Icon className={className} />;
}

export const ACCOUNT_PRESETS: { name: string; type: AccountTypeValue }[] = [
  { name: "Cash", type: "CASH" },
  { name: "bKash", type: "MOBILE_WALLET" },
  { name: "Nagad", type: "MOBILE_WALLET" },
  { name: "Rocket", type: "MOBILE_WALLET" },
  { name: "Bank", type: "BANK" },
];
