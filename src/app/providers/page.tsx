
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
    plans: (row.meal_plans || []).filter((p:any)=>p.is_active).map((p: any) => ({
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

  const [filtersOpen,setFiltersOpen]=useState(false);
  const [rows, setRows] = useState<Provider[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [cuisine,setCuisine]=useState(""),[meal,setMeal]=useState(""),[delivery,setDelivery]=useState(false),[rating,setRating]=useState(""),[budget,setBudget]=useState(""),[sort,setSort]=useState("new"),[savedOnly,setSavedOnly]=useState(false),[page,setPage]=useState(1);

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
        const ratings=await sb.rpc("provider_rating_summary");
        if(!alive)return;
        if(ratings.error)setNotice("Ratings are temporarily unavailable.");
        const stats=new Map((ratings.data||[]).map((x:any)=>[x.provider_id,x]));
        setRows((data || []).map((r:any)=>mapProvider({...r,...(stats.get(r.id)||{})})));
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

  const filterCount=[cuisine,meal,budget,rating,delivery,savedOnly,sort!=="new"].filter(Boolean).length;
  const category=rows.filter(p=>p.type===(type==="cook"?"Home cook":"Tiffin service"));
  const cuisines=[...new Set(category.flatMap(p=>p.cuisine))].sort();
  const meals=[...new Set(category.flatMap(p=>p.meals))].sort();
  const list=useMemo(()=>{
    const result=rows.filter(p=>p.type===(type==="cook"?"Home cook":"Tiffin service") &&
      (!q||[p.name,p.locality,p.city,p.pincode,...p.cuisine].join(" ").toLowerCase().includes(q)) &&
      (!cuisine||p.cuisine.includes(cuisine))&&(!meal||p.meals.includes(meal))&&(!delivery||p.delivery)&&
      (!rating||(p.reviews>0&&p.rating>=Number(rating)))&&(!budget||p.price<=Number(budget))&&(!savedOnly||favorites.includes(p.id)));
    if(sort==="rating")result.sort((a,b)=>b.rating-a.rating||b.reviews-a.reviews);
    if(sort==="price")result.sort((a,b)=>a.price-b.price);
    return result;
  },[rows,type,q,cuisine,meal,delivery,rating,budget,savedOnly,favorites,sort]);
  useEffect(()=>{setPage(1)},[type,q,cuisine,meal,delivery,rating,budget,savedOnly,sort]);
  useEffect(()=>{setCuisine("");setMeal("");setDelivery(false);setBudget("")},[type]);
  const pageSize=9, totalPages=Math.max(1,Math.ceil(list.length/pageSize)),currentPage=Math.min(page,totalPages);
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

      <div style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap"}}>
      <form action="/providers" className="search-panel" style={{flex:"1 1 320px",margin:0,maxWidth:"none"}}>
        <input type="hidden" name="type" value={type} />

        <input
          className="field"
          name="q"
          defaultValue={searchParams.get("q") || ""}
          placeholder="Search locality, PIN code or provider name"
        />

        <button className="btn btn-dark">Search</button>
      </form>
      <button type="button" className="btn btn-outline" aria-expanded={filtersOpen} aria-controls="discovery-filters" onClick={()=>setFiltersOpen(v=>!v)}>{filtersOpen?"Hide filters":"Filters"}{filterCount?` (${filterCount})`:""}</button>
      </div>

      {filtersOpen&&<div id="discovery-filters" className="v2-discovery-filters">
        <label>Cuisine<select className="field" value={cuisine} onChange={e=>setCuisine(e.target.value)}><option value="">All cuisines</option>{cuisines.map(x=><option key={x}>{x}</option>)}</select></label>
        <label>Meal<select className="field" value={meal} onChange={e=>setMeal(e.target.value)}><option value="">Any meal</option>{meals.map(x=><option key={x}>{x}</option>)}</select></label>
        <label>Maximum starting price<input className="field" type="number" min="0" placeholder="Any price" value={budget} onChange={e=>setBudget(e.target.value)}/></label>
        <label>Rating<select className="field" value={rating} onChange={e=>setRating(e.target.value)}><option value="">Any rating</option><option value="4">4+ stars</option><option value="4.5">4.5+ stars</option></select></label>
        <label>Sort<select className="field" value={sort} onChange={e=>setSort(e.target.value)}><option value="new">Newest</option><option value="rating">Highest rated</option><option value="price">Starting price: low to high</option></select></label>
        <div className="v2-filter-options">{type==="tiffin"&&<label><input type="checkbox" checked={delivery} onChange={e=>setDelivery(e.target.checked)}/> Delivery only</label>}<label><input type="checkbox" checked={savedOnly} onChange={e=>setSavedOnly(e.target.checked)}/> Saved only</label><button className="mini-action" onClick={()=>{setCuisine("");setMeal("");setBudget("");setRating("");setSort("new");setDelivery(false);setSavedOnly(false)}}>Reset filters</button></div>
      <small className="muted" style={{gridColumn:"1/-1"}}>Starting prices may use different billing units. Check each plan for the exact price basis.</small>
      </div>}
      <div style={{display:"flex",gap:12,alignItems:"center",flexWrap:"wrap",margin:"12px 0"}}>
        <button type="button" className="mini-action" aria-pressed={savedOnly} onClick={()=>setSavedOnly(v=>!v)}>{savedOnly?"Showing saved":"Saved"} ({favorites.length})</button>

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
        <p>Loading verified providers…</p>
      ) : list.length ? (
        <div className="grid">
          {list.slice((currentPage-1)*pageSize,currentPage*pageSize).map((p) => (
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

      {totalPages>1&&<div className="v2-page-controls"><button className="btn btn-outline" disabled={currentPage===1} onClick={()=>setPage(currentPage-1)}>Previous</button><span>Page {currentPage} of {totalPages}</span><button className="btn btn-outline" disabled={currentPage===totalPages} onClick={()=>setPage(currentPage+1)}>Next</button></div>}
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
