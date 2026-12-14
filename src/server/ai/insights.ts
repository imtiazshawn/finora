import "server-only";
import { z } from "zod";
import { todayIn } from "@/lib/dates";
import { AppError } from "@/server/services/errors";
import { getInsightFacts } from "@/server/services/analytics";
import { aiJson } from "./ai-json";
import type { Language } from "@/lib/i18n";

const insightsSchema = z.object({
  insights: z
    .array(
      z.object({
        title: z.string().min(1).max(80),
        body: z.string().min(1).max(320),
        tone: z.enum(["positive", "neutral", "warning"]).catch("neutral"),
      }),
    )
    .min(1)
    .max(5),
});
export type Insight = z.infer<typeof insightsSchema>["insights"][number];

export async function generateInsights(userId: string, timezone: string, language: Language = "en"): Promise<Insight[]> {
  const facts = await getInsightFacts(userId, todayIn(timezone));
  if (!facts.enoughData) throw new AppError("Add a few more expenses and I'll have something useful to say.");

  const raw = await aiJson(
    [
      {
        role: "system",
        content: `You are a concise, friendly personal-finance coach. You are given FACTS about the user's spending, already computed and exact. Write 3 or 4 short insights. Write all insight titles and bodies in ${language === "bn" ? "Bangla (বাংলা script)" : "English"}.
Rules:
- Use ONLY the numbers in FACTS. Never calculate new totals, never invent figures, never mention anything not present.
- Amounts are in BDT (৳). Write amounts like ৳1,250.
- Each insight: a title (max 6 words) and a body (1-2 sentences, plain language, specific, actionable when sensible).
- Tone: "positive" for good news, "warning" for overspending signals, otherwise "neutral". No judgement, no shaming.
- Do not give investment, tax or legal advice.
Return ONLY JSON: {"insights":[{"title":"...","body":"...","tone":"positive|neutral|warning"}]}`,
      },
      { role: "user", content: `FACTS:\n${JSON.stringify(facts)}` },
    ],
    { temperature: 0.3, maxTokens: 900 },
  );
  const parsed = insightsSchema.safeParse(raw);
  if (!parsed.success) throw new AppError("I couldn't put the insights together. Please try again.");
  return parsed.data.insights;
}
