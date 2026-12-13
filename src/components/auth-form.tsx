"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { loginAction, registerAction } from "@/app/(auth)/actions";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const [state, action, pending] = useActionState(mode === "login" ? loginAction : registerAction, undefined);
  const isLogin = mode === "login";
  return (
    <form action={action} className="space-y-4" noValidate>
      {state?.error && <div role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm text-danger">{state.error}</div>}
      {!isLogin && (
        <div>
          <Label htmlFor="name">Your name</Label>
          <Input id="name" name="name" autoComplete="name" defaultValue={state?.name} placeholder="Rahim Uddin" required />
          <FieldError>{state?.fieldErrors?.name}</FieldError>
        </div>
      )}
      <div>
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" defaultValue={state?.email} placeholder="you@example.com" required />
        <FieldError>{state?.fieldErrors?.email}</FieldError>
      </div>
      <div>
        <Label htmlFor="password">Password</Label>
        <Input id="password" name="password" type="password" autoComplete={isLogin ? "current-password" : "new-password"} placeholder={isLogin ? "Your password" : "At least 8 characters"} required />
        <FieldError>{state?.fieldErrors?.password}</FieldError>
      </div>
      <Button type="submit" size="lg" className="w-full" loading={pending}>{isLogin ? "Sign in" : "Create account"}</Button>
      <p className="text-center text-sm text-muted-foreground">
        {isLogin ? "New here? " : "Already have an account? "}
        <Link href={isLogin ? "/register" : "/login"} className="font-medium text-foreground underline-offset-4 hover:underline">
          {isLogin ? "Create an account" : "Sign in"}
        </Link>
      </p>
    </form>
  );
}
