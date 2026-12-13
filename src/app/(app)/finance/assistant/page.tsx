import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { FinanceAssistant } from "@/components/finance/finance-assistant";

export const metadata: Metadata = { title: "AI assistant" };

export default function FinanceAssistantPage() {
  return (
    <div>
      <PageHeader title="AI financial assistant" subtitle="Ask in plain language. The assistant explains your verified figures; calculations stay on the server." />
      <FinanceAssistant />
    </div>
  );
}
