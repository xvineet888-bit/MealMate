"use client";

type Row = Record<string, any>;
const money = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const dateValue = (value: unknown) => {
  if (!value) return null;
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d;
};

export default function ProviderAnalytics({ bookings, subscriptions, providerId, providerName }: { bookings: Row[]; subscriptions: Row[]; providerId: string; providerName: string }) {
  const relevantBookings = bookings.filter(b => String(b.providerId) === String(providerId) || (b.provider && b.provider === providerName));
  const relevantSubs = subscriptions.filter(s => String(s.providerId) === String(providerId) || (s.provider && s.provider === providerName));
  const accepted = relevantBookings.filter(b => b.status === "Accepted" || b.status === "Completed").length;
  const pending = relevantBookings.filter(b => !b.status || b.status === "Requested").length;
  const rejected = relevantBookings.filter(b => b.status === "Rejected").length;
  const activeSubs = relevantSubs.filter(s => s.status === "Active");
  const monthlyValue = activeSubs.reduce((sum, s) => sum + (Number(s.price || 0) / (s.period === "year" ? 12 : 1)), 0);
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, index) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const count = relevantBookings.filter(b => {
      const created = dateValue(b.createdAt || b.date);
      return created && created.getFullYear() === d.getFullYear() && created.getMonth() === d.getMonth();
    }).length;
    return { label: d.toLocaleDateString("en-IN", { month: "short" }), key, count };
  });
  const max = Math.max(1, ...months.map(m => m.count));
  const completed = relevantBookings.filter(b => b.status === "Completed").length;
  return <section className="dashboard-block analytics-section">
    <div className="block-title-row"><div><h3>Provider analytics</h3><p className="muted">Performance summary for {providerName || "this listing"}.</p></div><span className="pill">SUPABASE DATA</span></div>
    <div className="analytics-grid">
      <article className="analytics-card"><span>Total requests</span><strong>{relevantBookings.length}</strong><small>All trial requests</small></article>
      <article className="analytics-card"><span>Accepted / completed</span><strong>{accepted}</strong><small>{completed} completed trials</small></article>
      <article className="analytics-card"><span>Pending requests</span><strong>{pending}</strong><small>{rejected} rejected</small></article>
      <article className="analytics-card"><span>Active subscriptions</span><strong>{activeSubs.length}</strong><small>Current subscriptions</small></article>
      <article className="analytics-card analytics-revenue"><span>Estimated monthly recurring value</span><strong>{money(monthlyValue)}</strong><small>Active plans only; yearly plans divided by 12. Not actual earnings.</small></article>
    </div>
    <div className="analytics-chart-wrap"><div className="block-title-row"><div><h4>Trial requests over six months</h4><p className="muted">Based on each request's saved creation date.</p></div><b>{relevantBookings.length} total</b></div>
      <div className="analytics-bars" role="img" aria-label="Trial requests over the last six months">{months.map(m=><div className="analytics-bar-column" key={m.key}><span className="analytics-bar-count">{m.count}</span><div className="analytics-bar-track"><div className="analytics-bar" style={{height:`${Math.max(m.count ? 8 : 2, (m.count / max) * 100)}%`}}/></div><small>{m.label}</small></div>)}</div>
      {relevantBookings.length === 0 && <p className="muted analytics-empty">No booking data yet. Submit trial requests to populate this chart.</p>}
    </div>
    <p className="dashboard-footnote">Analytics are calculated from Supabase booking and subscription records. Revenue is an estimated subscription value, not verified payments or provider profit.</p>
  </section>;
}
