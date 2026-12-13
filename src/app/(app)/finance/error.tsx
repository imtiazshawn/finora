"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";

export default function FinanceError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error("[finance page]", error);
  }, [error]);

  return (
    <Card className="mx-auto max-w-lg p-6 text-center">
      <span className="mx-auto grid size-11 place-items-center rounded-2xl bg-danger-soft text-danger">
        <AlertTriangle className="size-5" />
      </span>
      <h2 className="mt-4 font-semibold">Financial tools couldn&apos;t load</h2>
      <p className="mt-1 text-sm text-muted-foreground">Your financial data is unchanged. Check your connection and try again.</p>
      <Button className="mt-4" onClick={retry}>Try again</Button>
    </Card>
  );
}
