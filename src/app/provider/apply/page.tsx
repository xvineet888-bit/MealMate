"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Application = { status: string; admin_note: string | null; business_name: string };

export default function ProviderApplyPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [application, setApplication] = useState<Application | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      const supabase = createClient();
      if (!supabase) { if (active) { setError("MealMate authentication is not configured."); setLoading(false); } return; }
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) { router.replace("/login?next=%2Fprovider%2Fapply"); return; }
      const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", user.id).single();
      if (profileError) { if (active) { setError(profileError.message); setLoading(false); } return; }
      if (profile.role === "provider" || profile.role === "admin") { router.replace("/dashboard"); return; }
      const { data: existing, error: existingError } = await supabase.from("provider_applications").select("status,admin_note,business_name").eq("user_id", user.id).maybeSingle();
      if (!active) return;
      if (existingError) setError(existingError.message);
      if (existing) setApplication(existing as Application);
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, [router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const supabase = createClient();
    if (!supabase) { setError("MealMate authentication is not configured."); setBusy(false); return; }
    const form = new FormData(event.currentTarget);
    const businessName = String(form.get("business_name") || "").trim();
    const locality = String(form.get("locality") || "").trim();
    const city = String(form.get("city") || "").trim();
    const pincode = String(form.get("pincode") || "").trim();
    const description = String(form.get("description") || "").trim();
    const providerType = String(form.get("provider_type") || "tiffin_service");
    if (businessName.length < 2 || locality.length < 2 || city.length < 2 || !/^\d{6}$/.test(pincode)) {
      setError("Enter a valid service name, locality, city, and 6-digit PIN code."); setBusy(false); return;
    }
    const { error: submitError } = await supabase.rpc("submit_provider_application", {
      p_business_name: businessName,
      p_provider_type: providerType,
      p_locality: locality,
      p_city: city,
      p_pincode: pincode,
      p_description: description || null
    });
    if (submitError) setError(submitError.message);
    else setApplication({ status: "pending", admin_note: null, business_name: businessName });
    setBusy(false);
  }

  if (loading) return <main className="container auth-page"><section className="auth-card"><p className="muted">Checking your MealMate account…</p></section></main>;

  return (
    <main className="container auth-page">
      <section className="auth-card">
        <span className="pill">PROVIDER APPLICATION</span>
        <h1>List your service on MealMate</h1>
        {application ? (
          <>
            <div className="dashboard-notice">Application status: <strong>{application.status}</strong></div>
            <p className="muted">{application.business_name}</p>
            <p>{application.status === "pending" ? "Your application has been sent to the MealMate admin team for review." : application.status === "approved" ? "Your application is approved. You can manage your provider service from your dashboard." : "Your application was rejected. Please contact MealMate support if you need clarification."}</p>
            {application.admin_note && <p className="muted">Admin note: {application.admin_note}</p>}
            <button className="btn btn-dark" onClick={() => router.push(application.status === "approved" ? "/dashboard" : "/")}>
              {application.status === "approved" ? "Open dashboard" : "Back to home"}
            </button>
          </>
        ) : (
          <>
            <p className="muted">Use your existing MealMate account. Your application will be reviewed by our admin team before provider access is enabled.</p>
            <form onSubmit={submit} className="auth-form">
              <label>Business / service name<input className="field" name="business_name" minLength={2} maxLength={100} required /></label>
              <label>Service type<select className="field" name="provider_type" defaultValue="tiffin_service"><option value="tiffin_service">Tiffin service</option><option value="home_cook">Home cook</option></select></label>
              <label>Locality<input className="field" name="locality" minLength={2} maxLength={80} required /></label>
              <label>City<input className="field" name="city" minLength={2} maxLength={80} required /></label>
              <label>PIN code<input className="field" name="pincode" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required /></label>
              <label>About your service<textarea className="field" name="description" rows={4} maxLength={1000} /></label>
              {error && <p className="auth-error" role="alert">{error}</p>}
              <button className="btn btn-dark auth-submit" type="submit" disabled={busy}>{busy ? "Submitting…" : "Submit provider application"}</button>
            </form>
          </>
        )}
        {!application && <div className="auth-links"><a href="/">Back to home</a></div>}
      </section>
    </main>
  );
}
