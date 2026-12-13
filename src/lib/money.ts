// Money helpers shared by server and client. Amounts cross the wire as
// decimal strings ("279.00") — never floats — and arithmetic happens on the
// server with Prisma.Decimal.

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

/** Convert Bengali digits (০-৯) to ASCII. */
export function bnToEnDigits(input: string): string {
  return input.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
}

/** Parse user-typed money ("১,২৫০.৫০", "1250") into a canonical "1250.50" string, or null. */
export function parseMoneyInput(input: string): string | null {
  const cleaned = bnToEnDigits(input).replace(/[,\s৳]/g, "").replace(/(?:tk|taka|bdt)$/i, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [int, frac = ""] = cleaned.split(".");
  return `${int.replace(/^0+(?=\d)/, "")}.${frac.padEnd(2, "0")}`;
}

const CURRENCY_SYMBOL: Record<string, string> = { BDT: "৳", USD: "$", EUR: "€", GBP: "£", INR: "₹" };

export function formatMoney(value: string | number, currency = "BDT", opts: { sign?: boolean; compact?: boolean } = {}) {
  const n = typeof value === "number" ? value : Number(value);
  const symbol = CURRENCY_SYMBOL[currency] ?? currency + " ";
  const abs = Math.abs(n);
  const body = opts.compact && abs >= 100000
    ? new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(abs)
    : new Intl.NumberFormat("en-IN", { minimumFractionDigits: abs % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 }).format(abs);
  const sign = n < 0 ? "−" : opts.sign && n > 0 ? "+" : "";
  return `${sign}${symbol}${body}`;
}
