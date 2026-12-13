
"use client";

import { useEffect, useMemo, useState } from "react";
import { Provider, Plan } from "@/lib/data";
import { createClient } from "@/lib/supabase/client";

const money = (n: number) =>
  `₹${Number(n || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

export default function TrialForm({
  provider,
}: {
  provider: Provider;
}) {
  const [done, setDone] = useState(false);
  const [planId, setPlanId] = useState(provider.plans[0]?.id || "");
  const [people, setPeople] = useState(
    provider.type === "Home cook" ? 2 : 1
  );
  const [days, setDays] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [role, setRole] = useState<string | null>(null);
  const [checkingRole, setCheckingRole] = useState(true);

  useEffect(() => {
    let alive = true;

    async function checkRole() {
      const supabase = createClient();

      if (!supabase) {
        if (alive) setCheckingRole(false);
        return;
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!alive) return;

      if (!user) {
        setRole(null);
        setCheckingRole(false);
        return;
      }

      const { data, error } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();

      if (!alive) return;

      if (error) {
        setRole(null);
      } else {
        setRole(data?.role || null);
      }

      setCheckingRole(false);
    }

    checkRole();

    return () => {
      alive = false;
    };
  }, []);

  const plan =
    provider.plans.find((p) => p.id === planId) ||
    provider.plans[0];

  const trialUnitPrice = plan
    ? days === 1
      ? plan.trialPrice1Day
      : plan.trialPrice2Day
    : null;

  const estimate = useMemo(() => {
    if (!plan || trialUnitPrice == null) return 0;

    return (
      Number(trialUnitPrice) *
      (/per person/i.test(plan.basis) ? people : 1)
    );
  }, [plan, trialUnitPrice, people]);

  const trialPriceConfigured =
    trialUnitPrice !== null && trialUnitPrice !== undefined;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const form = e.currentTarget;

    setError("");

    if (role === "provider" || role === "admin") {
      setError("Trial bookings are available only to customer accounts.");
      return;
    }

    if (!plan) {
      setError("This provider has not added a plan yet.");
      return;
    }

    if (!trialPriceConfigured) {
      setError(
        "The provider has not configured this trial duration yet. Please contact the provider."
      );
      return;
    }

    const supabase = createClient();

    if (!supabase) {
      setError("Supabase is not configured. Please try again after setup.");
      return;
    }

    setBusy(true);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("Please sign in before requesting a trial.");
      setBusy(false);
      return;
    }

    // Verify the current role again before inserting.
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || !profile || profile.role !== "customer") {
      setError(
        "Trial bookings are available only to customer accounts."
      );
      setBusy(false);
      return;
    }

    const f = new FormData(form);

    const { error: dbError } = await supabase
      .from("trial_bookings")
      .insert({
        customer_id: user.id,
        provider_id: provider.id,
        plan_id: plan.id,
        trial_days: days,
        meal_type: String(f.get("meal") || ""),
        preferred_start_date: String(f.get("date") || ""),
        customer_name: String(f.get("name") || "").trim(),
        customer_phone: String(f.get("phone") || "").trim(),
        people_count: people,
        notes: String(f.get("notes") || "").trim() || null,
      });

    setBusy(false);

    if (dbError) {
      setError(
        dbError.message.includes("JWT")
          ? "Your session expired. Please sign in again."
          : "We couldn't submit your trial request. Please try again."
      );
      return;
    }

    setDone(true);
  }

  if (checkingRole) {
    return <p className="muted">Checking account permissions...</p>;
  }

  if (role === "provider") {
    return (
      <div className="dashboard-notice">
        <b>Provider account detected</b>
        <p>
          Trial bookings are available exclusively to customer accounts.
          Providers cannot book trials, including from their own listings.
        </p>
      </div>
    );
  }

  if (role === "admin") {
    return (
      <div className="dashboard-notice">
        <b>Admin account detected</b>
        <p>
          Trial bookings are reserved for customer accounts.
          Please use a separate customer account to request a trial.
        </p>
      </div>
    );
  }

  if (done) {
    return (
      <div className="dashboard-notice">
        <b>Trial request submitted!</b>
        <p>
          Your request is saved in Supabase and will appear in your
          customer dashboard. The provider will review your request.
          The displayed charge was set by the provider; no payment has
          been collected.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} style={{ display: "grid", gap: 10 }}>
      <label className="muted">
        Your name
        <input className="field" name="name" required maxLength={70} />
      </label>

      <label className="muted">
        Phone
        <input
          className="field"
          name="phone"
          required
          pattern="[0-9+ -]{10,15}"
          title="Enter a valid phone number"
        />
      </label>

      <label className="muted">
        Choose a plan
        <select
          className="field"
          value={planId}
          onChange={(e) => setPlanId(e.target.value)}
          required
        >
          {provider.plans.map((p: Plan) => (
            <option key={p.id} value={p.id}>
              {p.name} — {money(p.price)}/{p.period}
            </option>
          ))}
        </select>
      </label>

      {plan && (
        <div className="listing-plan-box" style={{ padding: 12 }}>
          <b>{plan.name}</b>

          <span className="muted" style={{ fontSize: 12 }}>
            {plan.basis}
          </span>

          <span className="muted" style={{ fontSize: 12 }}>
            {plan.description}
          </span>

          <span className="muted" style={{ fontSize: 12 }}>
            1-day trial:{" "}
            {plan.trialPrice1Day == null
              ? "Not set"
              : money(plan.trialPrice1Day)}
            {/per person/i.test(plan.basis) ? " per person" : " total"}
            {" · "}
            2-day trial:{" "}
            {plan.trialPrice2Day == null
              ? "Not set"
              : money(plan.trialPrice2Day)}
            {/per person/i.test(plan.basis) ? " per person" : " total"}
          </span>
        </div>
      )}

      <label className="muted">
        Trial duration
        <select
          className="field"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          <option value={1}>1 day</option>
          <option value={2}>2 days</option>
        </select>
      </label>

      <label className="muted">
        Number of people
        <input
          className="field"
          type="number"
          min="1"
          max="20"
          value={people}
          onChange={(e) =>
            setPeople(
              Math.max(1, Math.min(20, Number(e.target.value) || 1))
            )
          }
          required
        />
      </label>

      <label className="muted">
        Meal / service required
        <select className="field" name="meal" required>
          {provider.meals.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>

      <label className="muted">
        Preferred start date
        <input
          className="field"
          name="date"
          type="date"
          required
          min={new Date().toISOString().slice(0, 10)}
        />
      </label>

      <label className="muted">
        Additional instructions (optional)
        <textarea className="field" name="notes" rows={2} maxLength={300} />
      </label>

      <div className="listing-plan-box" style={{ padding: 12 }}>
        <span className="muted" style={{ fontSize: 12 }}>
          Provider-set trial charge
        </span>

        <strong style={{ fontSize: 24 }}>
          {trialPriceConfigured ? money(estimate) : "Not configured"}
        </strong>

        <span className="muted" style={{ fontSize: 11 }}>
          {trialPriceConfigured
            ? "Provider-set trial charge. No payment is collected."
            : "The provider has not set a charge for this duration yet."}
        </span>
      </div>

      {error && (
        <p role="alert" style={{ color: "#ffab95" }}>
          {error}
        </p>
      )}

      <div className="trial-submit-box">
        <div>
          <b style={{ display: "block", color: "#ffb38e", fontSize: 14 }}>
            Ready to try this service?
          </b>
          <p>Send your request to the provider. You can review the details before any payment is made.</p>
        </div>
        <button
          className="btn primary"
          type="submit"
          disabled={busy || !trialPriceConfigured}
        >
          {busy ? "Submitting…" : "Send trial request"}
        </button>
      </div>
    </form>
  );
}
