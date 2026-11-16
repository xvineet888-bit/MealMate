"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Mode = "login" | "customer-signup" | "forgot" | "update-password";

const strongPassword = (value: string) => value.length >= 12 && /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value) && /[^A-Za-z0-9]/.test(value);

export default function AuthForm({ mode, initialNotice = "" }: { mode: Mode; initialNotice?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(initialNotice);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(""); setError("");
    const supabase = createClient();
    if (!supabase) { setError("Supabase is not configured yet. Add your project URL and publishable/anon key to .env.local, then restart the server."); setBusy(false); return; }
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") || "").trim().toLowerCase();
    const password = String(form.get("password") || "");
    try {
      const requestedNext = new URLSearchParams(window.location.search).get("next");
      const destination = requestedNext?.startsWith("/") && !requestedNext.startsWith("//")
        ? requestedNext
        : "/";

      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.replace(destination);
        router.refresh();
        return;
      }
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/callback?next=/update-password` });
        if (error) throw error;
        setMessage("If an account exists for this email, a password reset link has been sent."); return;
      }
      if (mode === "update-password") {
        if (!strongPassword(password)) throw new Error("Use at least 12 characters with uppercase, lowercase, a number, and a symbol.");
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setMessage("Your password has been updated. You can now continue to your dashboard.");
        router.replace("/dashboard"); router.refresh(); return;
      }
      const fullName = String(form.get("full_name") || "").trim();
      const phone = String(form.get("phone") || "").trim();
      if (!strongPassword(password)) throw new Error("Use at least 12 characters with uppercase, lowercase, a number, and a symbol.");

      // Every account is created as a customer. Provider applications are
      // submitted later from the signed-in account at /provider/apply.
      const metadata: Record<string, string> = {
        full_name: fullName,
        phone,
        requested_role: "customer"
      };
      const callbackNext = encodeURIComponent(destination);
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: metadata,
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${callbackNext}`
        }
      });
      if (error) throw error;
      if (data.session) {
        router.replace(destination);
        router.refresh();
        return;
      }
      setMessage("Check your email to verify your account. After verification, you'll continue where you left off.");
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong. Please try again."); }
    finally { setBusy(false); }
  }

  const isSignup = mode === "customer-signup";
  const title = mode === "login" ? "Welcome back" : mode === "customer-signup" ? "Create your account" : mode === "forgot" ? "Reset your password" : "Choose a new password";
  const description = mode === "login" ? "Sign in to MealMate to discover meals, manage bookings, or apply to list your service." : mode === "customer-signup" ? "Create one MealMate account to discover meals and, whenever you're ready, apply to become a provider." : mode === "forgot" ? "We'll email you a secure password reset link if the account exists." : "Use a strong password you have not used elsewhere.";

  return <main className="container auth-page"><section className="auth-card"><span className="pill">MEALMATE ACCOUNT</span><h1>{title}</h1><p className="muted">{description}</p>
    <form onSubmit={submit} className="auth-form">
      {isSignup && <label>Full name<input className="field" name="full_name" autoComplete="name" minLength={2} maxLength={80} required /></label>}
      {mode !== "update-password" && <label>Email address<input className="field" name="email" type="email" autoComplete="email" maxLength={254} required /></label>}
      {isSignup && <label>Phone number<input className="field" name="phone" type="tel" autoComplete="tel" maxLength={20} required /></label>}

      {mode !== "forgot" && <label>Password<div className="password-wrap"><input className="field" name="password" type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "login" ? 1 : 12} required /><button type="button" className="password-toggle" onClick={() => setShowPassword(v => !v)}>{showPassword ? "Hide" : "Show"}</button></div>{mode !== "login" && <small className="muted">At least 12 characters, including uppercase, lowercase, number, and symbol.</small>}</label>}
      {error && <p className="auth-error" role="alert">{error}</p>}{message && <p className="auth-success" role="status">{message}</p>}
      <button className="btn btn-dark auth-submit" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Log in" : mode === "customer-signup" ? "Create account" : mode === "forgot" ? "Send reset link" : "Update password"}</button>
    </form>
    <div className="auth-links">{mode === "login" && <><Link href="/forgot-password">Forgot password?</Link><span>New to MealMate? <Link href="/signup" onClick={(event) => { const next = new URLSearchParams(window.location.search).get("next"); if (next?.startsWith("/") && !next.startsWith("//")) { event.preventDefault(); router.push(`/signup?next=${encodeURIComponent(next)}`); } }}>Create account</Link></span></>}{mode === "customer-signup" && <span>Already registered? <Link href="/login" onClick={(event) => { const next = new URLSearchParams(window.location.search).get("next"); if (next?.startsWith("/") && !next.startsWith("//")) { event.preventDefault(); router.push(`/login?next=${encodeURIComponent(next)}`); } }}>Log in</Link></span>}{mode === "forgot" && <Link href="/login">Back to login</Link>}{mode === "update-password" && <Link href="/login">Back to login</Link>}</div>
    <p className="auth-security-note">MealMate will never ask you to share your password or one-time verification code.</p>
  </section></main>;
}
