import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Create account" };

export default function RegisterPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
      <p className="mb-8 mt-1.5 text-sm text-muted-foreground">Start tracking in under a minute.</p>
      <AuthForm mode="register" />
    </>
  );
}
