import { Mic } from "lucide-react";
import { Logo } from "@/components/layout/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-ink p-12 text-ink-foreground lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-32 -top-32 size-[28rem] rounded-full bg-primary/40 blur-3xl" aria-hidden />
        <div className="absolute -bottom-40 -left-24 size-[26rem] rounded-full bg-success/25 blur-3xl" aria-hidden />
        <Logo className="relative text-ink-foreground" />
        <div className="relative max-w-md">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs backdrop-blur">
            <Mic className="size-3.5" /> Bangla · Banglish · English
          </div>
          <p className="text-[2rem] font-semibold leading-[1.2] tracking-tight">
            Just say what you spent.
            <br />
            <span className="opacity-60">We&apos;ll do the bookkeeping.</span>
          </p>
          <p className="mt-6 rounded-2xl bg-white/[0.07] p-4 text-[15px] leading-relaxed backdrop-blur" lang="bn">
            “আজকে ৩০ টাকা ক্যাশ দিয়ে গাড়ি ভাড়া দিয়েছি, বিকাশ দিয়ে ২৭৯ টাকার মুরগি কিনেছি।”
          </p>
          <p className="mt-3 text-sm opacity-60">Reviewed by you before anything is saved.</p>
        </div>
        <p className="relative text-xs opacity-50">Your data stays yours. Balances are computed by the server, never by AI.</p>
      </section>
      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm animate-rise">
          <Logo className="mb-10 lg:hidden" />
          {children}
        </div>
      </section>
    </main>
  );
}
