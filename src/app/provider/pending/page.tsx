import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
export default async function ProviderPendingPage() {
  const supabase = await createClient(); if (!supabase) redirect("/login?setup=required");
  const { data: { user } } = await supabase.auth.getUser(); if (!user) redirect("/login"); if (!user.email_confirmed_at) redirect("/login?error=unverified");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role === "provider") redirect("/dashboard");
  const { data: application } = await supabase.from("provider_applications").select("business_name,status,admin_note").eq("user_id", user.id).maybeSingle();
  return <main className="container auth-page"><section className="auth-card"><span className="pill">PROVIDER VERIFICATION</span><h1>Application status</h1><p className="muted">{application?.business_name || "Your provider verification request"}</p><div className="dashboard-notice">Status: <strong>{application?.status || "Awaiting submission"}</strong></div><p>{application?.status === "rejected" ? "Your provider verification was not approved. Please contact MealMate support for clarification." : application?.status === "approved" ? "Your provider account is verified. You can now publish and manage your own listings." : "Your provider details are awaiting initial verification. Once verified, you can publish and manage your own listings without individual listing approval."}</p>{application?.admin_note && <p className="muted">Admin note: {application.admin_note}</p>}<Link className="btn btn-dark" href="/">Back to homepage</Link></section></main>;
}
