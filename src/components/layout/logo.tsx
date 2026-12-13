import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <rect width="32" height="32" rx="9" fill="currentColor" opacity="0.12" />
      <path d="M10 8.5v15M10 16.5l8.5-8M12.8 14l6.2 9.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="22.5" cy="9.5" r="2" fill="currentColor" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5 text-foreground", className)}>
      <LogoMark />
      <span className="text-[17px] font-semibold tracking-tight">Finora</span>
    </div>
  );
}
