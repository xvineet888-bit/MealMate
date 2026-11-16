import { redirect } from "next/navigation";
import DashboardWorkspace from "./DashboardWorkspace";
import { createClient } from "@/lib/supabase/server";

export default async function DashboardPage() {
  const supabase = await createClient();
  if (!supabase) redirect("/login?setup=required");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard");
  if (!user.email_confirmed_at) redirect("/login?error=unverified");

  const { data: profile, error } = await supabase.from("profiles").select("role,full_name").eq("id", user.id).single();
  if (error || !profile) redirect("/login?error=profile");
  if (profile.role === "customer") {
    const { data: application } = await supabase.from("provider_applications").select("status").eq("user_id", user.id).maybeSingle();
    if (application && application.status !== "rejected") redirect("/provider/pending");
  }
  if (!["customer", "provider", "admin"].includes(profile.role)) redirect("/login?error=role");
  return <DashboardWorkspace role={profile.role as "customer" | "provider" | "admin"} userId={user.id} fullName={profile.full_name} />;
}
