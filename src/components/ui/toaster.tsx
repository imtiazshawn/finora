"use client";
import { Toaster as Sonner } from "sonner";
import { useTheme } from "next-themes";

export function Toaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Sonner
      theme={(resolvedTheme as "light" | "dark") ?? "light"}
      position="top-center"
      offset={{ top: 12 }}
      toastOptions={{ classNames: { toast: "!rounded-2xl !border-border !shadow-pop !font-sans" } }}
    />
  );
}
