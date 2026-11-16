import Link from "next/link";

export default function ForProviders() {
  return (
    <main className="container auth-page">
      <section className="auth-card">
        <span className="pill">FOR PROVIDERS</span>
        <h1>Bring your meal service to MealMate</h1>
        <p className="muted">
          Apply to list your tiffin service or home-cooking service on
          MealMate. Our admin team will review your application.
        </p>
        <div className="auth-links">
          <Link className="btn btn-dark" href="/provider/apply">
            Apply to become a provider
          </Link>
          <Link href="/">Back to home</Link>
        </div>
      </section>
    </main>
  );
}
