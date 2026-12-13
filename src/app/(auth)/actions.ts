"use server";

import bcrypt from "bcryptjs";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/db/prisma";
import { createSession, destroySession } from "@/server/auth/session";
import { rateLimit } from "@/server/auth/rate-limit";
import { seedDefaultCategories } from "@/server/services/categories";
import { loginSchema, registerSchema } from "@/lib/validators";

export type AuthState = { error?: string; fieldErrors?: Record<string, string>; email?: string; name?: string } | undefined;

// Compared against when the email is unknown so response time doesn't reveal which emails exist.
let dummyHash: string | undefined;
const getDummyHash = () => (dummyHash ??= bcrypt.hashSync("not-a-real-password", 12));

async function clientKey() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? "local").trim();
}

function flatten(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const k = String(i.path[0] ?? "form");
    out[k] ??= i.message;
  }
  return out;
}

export async function loginAction(_: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: flatten(parsed.error.issues), email: String(formData.get("email") ?? "") };
  const { email, password } = parsed.data;

  if (!rateLimit(`login:${await clientKey()}:${email}`, 8, 10 * 60_000)) {
    return { error: "Too many attempts. Please wait a few minutes and try again.", email };
  }

  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, passwordHash: true } });
  const ok = await bcrypt.compare(password, user?.passwordHash ?? getDummyHash());
  if (!user || !ok) return { error: "Incorrect email or password.", email };

  await createSession(user.id);
  redirect("/dashboard");
}

export async function registerAction(_: AuthState, formData: FormData): Promise<AuthState> {
  const raw = Object.fromEntries(formData);
  const parsed = registerSchema.safeParse(raw);
  const echo = { email: String(raw.email ?? ""), name: String(raw.name ?? "") };
  if (!parsed.success) return { fieldErrors: flatten(parsed.error.issues), ...echo };

  if (!rateLimit(`register:${await clientKey()}`, 10, 60 * 60_000)) {
    return { error: "Too many sign-ups from this network. Try again later.", ...echo };
  }

  const { name, email, password } = parsed.data;
  try {
    const user = await prisma.user.create({
      data: { name, email, passwordHash: await bcrypt.hash(password, 12) },
      select: { id: true },
    });
    await seedDefaultCategories(user.id);
    await createSession(user.id);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { fieldErrors: { email: "An account with this email already exists." }, ...echo };
    }
    throw e;
  }
  redirect("/dashboard");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}
