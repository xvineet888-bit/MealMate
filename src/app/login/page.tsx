import AuthForm from "@/components/auth/AuthForm";
export default function LoginPage({ searchParams }: { searchParams?: { error?: string; setup?: string } }) {
  const notice = searchParams?.setup === "required" ? "Authentication is not configured yet. Set up your Supabase project and environment variables first." : searchParams?.error === "unverified" ? "Please verify your email using the link we sent before signing in." : searchParams?.error === "callback" ? "That verification or reset link is invalid or expired. Request a fresh link and try again." : searchParams?.error === "profile" ? "Your account profile could not be loaded. Contact the MealMate administrator." : "";
  return <AuthForm mode="login" initialNotice={notice} />;
}
