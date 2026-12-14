
"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Provider } from "@/lib/data";
import ProviderCard from "@/components/ProviderCard";
import { createClient } from "@/lib/supabase/client";

function mapProvider(row: any): Provider {
  return {
    id: row.id,
    slug: row.slug || row.id,
    name: row.name,
    type: row.provider_type === "home_cook" ? "Home cook" : "Tiffin service",
    locality: row.locality,
    city: row.city,
    pincode: row.pincode,
    meals: row.meal_types || [],
    cuisine: row.cuisine || [],
    price: Number(row.starting_price ?? row.meal_plans?.[0]?.price ?? 0),
    priceBasis: row.price_basis || row.meal_plans?.[0]?.price_basis || "See plans",
    rating: Number(row.avg_rating || 0),
    reviews: Number(row.review_count || 0),
    available: row.is_available,
    capacity: row.capacity_total || undefined,
    delivery: row.delivery_available,
    description: row.description || "",
    timings:
      typeof row.timings === "string"
        ? row.timings
        : row.timings?.schedule || "",
    image:
      row.image_url ||
      "https://images.unsplash.com/photo-1547592180-85f173990554?w=1000",
    menu: Array.isArray(row.menu) ? row.menu : [],
    plans: (row.meal_plans || []).map((p: any) => ({
      id: p.id,
      name: p.name,
      price: Number(p.price),
      period: p.period,
      description: p.description || "",
      basis: p.price_basis || "",
      trialPrice1Day:
        p.trial_price_1_day == null ? null : Number(p.trial_price_1_day),
      trialPrice2Day:
        p.trial_price_2_day == null ? null : Number(p.trial_price_2_day),
    })),
  };
}

function ProvidersContent() {
  const searchParams = useSearchParams();

  const type = searchParams.get("type") === "cook" ? "cook" : "tiffin";
  const q = (searchParams.get("q") || "").toLowerCase();

  const [rows, setRows] = useState<Provider[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let alive = true;

    (async () => {
      const sb = createClient();

      if (!sb) {
        setNotice("Supabase is not configured.");
        setLoading(false);
        return;
      }

      const [
        { data, error },
        {
          data: { user },
        },
      ] = await Promise.all([
        sb
          .from("providers")
          .select("id,name,provider_type,description,locality,city,pincode,cuisine,meal_types,menu,timings,delivery_available,is_available,capacity_total,capacity_booked,is_verified,is_approved,created_at,updated_at,starting_price,price_basis,image_url,meal_plans(*)")
          .eq("is_approved", true)
          .eq("is_verified", true)
          .eq("is_available", true)
          .order("created_at", { ascending: false }),
        sb.auth.getUser(),
      ]);

      if (!alive) return;

      if (error) {
        setNotice(error.message);
      } else {
        setRows((data || []).map(mapProvider));
      }

      if (user) {
        const { data: favs } = await sb
          .from("provider_favorites")
          .select("provider_id")
          .eq("customer_id", user.id);

        if (alive) {
          setFavorites((favs || []).map((x) => x.provider_id));
        }
      }

      if (alive) setLoading(false);
    })();

    return () => {
      alive = false;
    };
  }, []);

  const list = useMemo(
    () =>
      rows.filter(
        (p) =>
          (type === "cook"
            ? p.type === "Home cook"
            : p.type === "Tiffin service") &&
          (!q ||
            [p.name, p.locality, p.city, p.pincode]
              .join(" ")
              .toLowerCase()
              .includes(q))
      ),
    [rows, type, q]
  );

  async function toggleFavorite(id: string) {
    const sb = createClient();
    if (!sb) return;

    const {
      data: { user },
    } = await sb.auth.getUser();

    if (!user) {
      setNotice("Sign in to save providers.");
      return;
    }

    const exists = favorites.includes(id);

    const result = exists
      ? await sb
          .from("provider_favorites")
          .delete()
          .eq("customer_id", user.id)
          .eq("provider_id", id)
      : await sb
          .from("provider_favorites")
          .insert({
            customer_id: user.id,
            provider_id: id,
          });

    if (result.error) {
      setNotice(result.error.message);
      return;
    }

    setFavorites((old) =>
      exists ? old.filter((x) => x !== id) : [...old, id]
    );
  }

  function toggleCompare(id: string) {
    setCompareIds((ids) =>
      ids.includes(id)
        ? ids.filter((x) => x !== id)
        : ids.length >= 3
          ? ids
          : [...ids, id]
    );
  }

  return (
    <main className="container listing-page">
      <div className="listing-top">
        <div>
          <span className="eyebrow dark-eyebrow">MEALMATE DISCOVERY</span>

          <h1>
            {type === "cook" ? "Find a home cook" : "Find tiffin services"}
          </h1>

          <p>
            {type === "cook"
              ? "Browse cooks who visit your kitchen and prepare meals at home."
              : "Browse ready-to-eat meal box providers for daily lunch and dinner."}
          </p>
        </div>

        <div className="category-switch">
          <Link
            className={type === "tiffin" ? "active" : ""}
            href="/providers?type=tiffin"
          >
            🥡 Tiffin services
          </Link>

          <Link
            className={type === "cook" ? "active" : ""}
            href="/providers?type=cook"
          >
            🍳 Home cooks
          </Link>
        </div>
      </div>

      <form action="/providers" className="search-panel">
        <input type="hidden" name="type" value={type} />

        <input
          className="field"
          name="q"
          defaultValue={searchParams.get("q") || ""}
          placeholder="Search locality, PIN code or provider name"
        />

        <button className="btn btn-dark">Search</button>
      </form>

      <div className="discovery-tools">
        <span className="muted">{favorites.length} saved</span>

        {compareIds.length >= 2 && (
          <Link
            className="btn btn-dark"
            href={`/compare?ids=${compareIds.join(",")}`}
          >
            Compare {compareIds.length} selected
          </Link>
        )}

        {compareIds.length === 1 && (
          <span className="muted">
            Select one more provider to compare.
          </span>
        )}
      </div>

      <div className="results-heading">
        <b>
          {loading
            ? "Loading…"
            : `${list.length} ${type === "cook" ? "home cooks" : "tiffin services"}`}
        </b>

        <span>
          {type === "cook"
            ? "Prices are per household; people covered and visits are stated in each plan."
            : "Prices are per person; meals included are stated in each plan."}
        </span>
      </div>

      {notice && (
        <p className="prototype-note" role="status">
          {notice}
        </p>
      )}

      {loading ? (
        <p>Loading verified providers from Supabase…</p>
      ) : list.length ? (
        <div className="grid">
          {list.map((p) => (
            <ProviderCard
              key={p.id}
              p={p}
              favorite={favorites.includes(p.id)}
              onFavorite={() => toggleFavorite(p.id)}
              compared={compareIds.includes(p.id)}
              onCompare={() => toggleCompare(p.id)}
            />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <h2>
            No {type === "cook" ? "home cooks" : "tiffin services"} found
          </h2>

          <p>
            Available listings from verified MealMate providers will appear here.
          </p>

          <Link href="/for-providers">
            Are you a provider? Apply to join →
          </Link>
        </div>
      )}

      <p className="prototype-note">
        Live listings, meal plans and saved providers are loaded from Supabase.
        Listings from verified providers are publicly discoverable when marked available.
      </p>
    </main>
  );
}

export default function Providers() {
  return (
    <Suspense
      fallback={
        <main className="container listing-page">
          <p>Loading providers…</p>
        </main>
      }
    >
      <ProvidersContent />
    </Suspense>
  );
}
