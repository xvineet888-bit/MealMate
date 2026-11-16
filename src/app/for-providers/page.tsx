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
          <Link
  href="/provider/apply"
  className="btn btn-dark"
  style={{
    backgroundColor: "#172554",
    color: "#ffffff",
    border: "1px solid #172554",
  }}
>
  Apply to become a provider
</Link>
      
        </div>
      </section>
    </main>
  );
}
