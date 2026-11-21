
import AuthForm from "@/components/auth/AuthForm";

type LoginPageProps = {
  searchParams: Promise<{
    error?: string;
    setup?: string;
  }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;

  const notice =
    params.setup === "required"
      ? "Authentication is not configured yet. Set up your Supabase project and environment variables first."
      : params.error === "unverified"
        ? "Please verify your email using the link we sent before signing in."
        : params.error === "callback"
          ? "That verification or reset link is invalid or expired. Request a fresh link and try again."
          : params.error === "profile"
            ? "Your account profile could not be loaded. Contact the MealMate administrator."
            : "";

  return <AuthForm mode="login" initialNotice={notice} />;
}
