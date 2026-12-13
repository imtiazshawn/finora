# Finora — AI expense tracker (PWA)

Speak or type expenses in Bangla, Banglish or English; review; save. Next.js 16 (App Router) · TypeScript strict · Tailwind 4 · Prisma 7 + PostgreSQL · Groq · Recharts · Zod · pnpm.

## Setup
```bash
pnpm install
cp .env.example .env        # set DATABASE_URL, GROQ_API_KEY, AUTH_SECRET (openssl rand -base64 32)
pnpm db:migrate             # prisma migrate deploy
pnpm dev
```
Run `pnpm test` (needs DATABASE_URL) for ledger + AI-pipeline tests.

## Architecture
- `src/server/services` — all money logic (Prisma.Decimal, atomic `$transaction`s, idempotency keys, user-scoped queries).
- `src/server/ai` — Groq client, extraction + deterministic account matcher, insights. The model only extracts; the server matches accounts, validates with Zod, and computes every number.
- `src/app/(app)` — dashboard, activity, accounts, add (voice/text/manual + review), settings. `src/proxy.ts` gates routes; `requireUser()` is the real check.
- PWA: `app/manifest.ts`, `public/sw.js` (static assets + offline page only; no financial data cached).

## Notes
- Voice uses the browser Web Speech API (Chrome/Edge/Android). Other browsers fall back to text.
- Bangla "নগদ" means both "cash" and the Nagad wallet; if both accounts exist it is left for you to choose.
- Login limiter is in-memory (per instance); use a shared store if you scale out.
