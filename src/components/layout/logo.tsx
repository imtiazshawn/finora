import Image from "next/image";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn("relative size-10 shrink-0 overflow-hidden", className)}>
      <Image
        src="/finora_logo.png"
        alt="Finora"
        width={88}
        height={88}
        className="absolute left-1/2 top-1/2 size-[88px] max-w-none -translate-x-1/2 -translate-y-1/2"
      />
    </div>
  );
}
