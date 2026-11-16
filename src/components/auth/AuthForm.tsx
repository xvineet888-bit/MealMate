"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Mode = "login" | "customer-signup" | "provider-signup" | "forgot" | "update-password";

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
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.replace("/dashboard"); router.refresh(); return;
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
      const metadata: Record<string, string> = { full_name: fullName, phone, requested_role: mode === "provider-signup" ? "provider" : "customer" };
      if (mode === "provider-signup") {
        metadata.business_name = String(form.get("business_name") || "").trim();
        metadata.provider_type = String(form.get("provider_type") || "tiffin_service");
        metadata.locality = String(form.get("locality") || "").trim();
        metadata.city = String(form.get("city") || "").trim();
        metadata.pincode = String(form.get("pincode") || "").trim();
        metadata.description = String(form.get("description") || "").trim();
        if (!/^\d{6}$/.test(metadata.pincode)) throw new Error("Enter a valid 6-digit PIN code.");
      }
      const { data, error } = await supabase.auth.signUp({ email, password, options: { data: metadata, emailRedirectTo: `${window.location.origin}/auth/callback?next=${mode === "provider-signup" ? "/provider/pending" : "/dashboard"}` } });
      if (error) throw error;
      if (data.session) { router.replace(mode === "provider-signup" ? "/provider/pending" : "/dashboard"); router.refresh(); return; }
      setMessage(mode === "provider-signup" ? "Check your email to verify your account. Your provider application will be reviewed by MealMate before provider tools are enabled." : "Check your email to verify your account before signing in.");
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong. Please try again."); }
    finally { setBusy(false); }
  }

  const isSignup = mode === "customer-signup" || mode === "provider-signup";
  const title = mode === "login" ? "Welcome back" : mode === "customer-signup" ? "Create your customer account" : mode === "provider-signup" ? "Apply as a MealMate provider" : mode === "forgot" ? "Reset your password" : "Choose a new password";
  const description = mode === "login" ? "Customers, verified providers, and admins use the same secure sign-in. MealMate detects your approved role and opens the correct dashboard." : mode === "provider-signup" ? "Create an account and submit your service for initial provider verification." : mode === "customer-signup" ? "Discover local meal providers and manage your bookings." : mode === "forgot" ? "We'll email you a secure password reset link if the account exists." : "Use a strong password you have not used elsewhere.";

  return <main className="container auth-page"><section className="auth-card"><span className="pill">MEALMATE ACCOUNT</span><h1>{title}</h1><p className="muted">{description}</p>
    <form onSubmit={submit} className="auth-form">
      {isSignup && <label>Full name<input className="field" name="full_name" autoComplete="name" minLength={2} maxLength={80} required /></label>}
      {mode !== "update-password" && <label>Email address<input className="field" name="email" type="email" autoComplete="email" maxLength={254} required /></label>}
      {isSignup && <label>Phone number<input className="field" name="phone" type="tel" autoComplete="tel" maxLength={20} required /></label>}
      {mode === "provider-signup" && <>
        <label>Business / service name<input className="field" name="business_name" minLength={2} maxLength={100} required /></label>
        <label>Service type<select className="field" name="provider_type" defaultValue="tiffin_service"><option value="tiffin_service">Tiffin service</option><option value="home_cook">Home cook</option></select></label>
        <div className="auth-grid"><label>Locality<input className="field" name="locality" maxLength={80} required /></label><label>City<input className="field" name="city" maxLength={80} required /></label></div>
        <label>PIN code<input className="field" name="pincode" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required /></label>
        <label>About your service<textarea className="field" name="description" rows={3} maxLength={1000} required /></label>
      </>}
      {mode !== "forgot" && <label>Password<div className="password-wrap"><input className="field" name="password" type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "login" ? 1 : 12} required /><button type="button" className="password-toggle" onClick={() => setShowPassword(v => !v)}>{showPassword ? "Hide" : "Show"}</button></div>{mode !== "login" && <small className="muted">At least 12 characters, including uppercase, lowercase, number, and symbol.</small>}</label>}
      {error && <p className="auth-error" role="alert">{error}</p>}{message && <p className="auth-success" role="status">{message}</p>}
      <button className="btn btn-dark auth-submit" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Log in" : mode === "customer-signup" ? "Create account" : mode === "provider-signup" ? "Submit provider application" : mode === "forgot" ? "Send reset link" : "Update password"}</button>
    </form>
    <div className="auth-links">{mode === "login" && <><Link href="/forgot-password">Forgot password?</Link><span>New to MealMate? <Link href="/signup">Create account</Link></span></>}{mode === "customer-signup" && <span>Already registered? <Link href="/login">Log in</Link></span>}{mode === "provider-signup" && <span>Already registered? <Link href="/login">Log in</Link></span>}{mode === "forgot" && <Link href="/login">Back to login</Link>}{mode === "update-password" && <Link href="/login">Back to login</Link>}</div>
    <p className="auth-security-note">MealMate will never ask you to share your password or one-time verification code.</p>
  </section></main>;
}
