"use client";

import Link from "next/link";
import { Provider } from "@/lib/data";

export default function ProviderCard({
  p,
  favorite = false,
  onFavorite,
  onCompare,
  compared = false,
}: {
  p: Provider;
  favorite?: boolean;
  onFavorite?: () => void;
  onCompare?: () => void;
  compared?: boolean;
}) {
  const unit = p.priceBasis.toLowerCase().includes("month")
    ? "/ month"
    : p.type === "Home cook"
      ? "/ month"
      : "/ meal";

  return (
    <article className="card provider-card">
      <div className="mm-card-image">
        <img src={p.image} alt={p.name} loading="lazy" />
        <span className="mm-card-type">{p.type}</span>
        <button
          className={`icon-action mm-favorite ${favorite ? "is-favorite" : ""}`}
          type="button"
          onClick={onFavorite}
          aria-pressed={favorite}
          aria-label={favorite ? "Remove from saved providers" : "Save provider"}
        >
          {favorite ? "\u2665" : "\u2661"}
        </button>
      </div>

      <div className="mm-card-body">
        <div className="mm-card-meta">
          <span>{p.reviews ? `\u2605 ${p.rating} (${p.reviews})` : "New listing"}</span>
        </div>

        <h3>{p.name}</h3>

        <p className="mm-location">
          {p.locality}, {p.city}
        </p>

        <p className="mm-description">{p.description}</p>

        <div className="mm-card-bottom">
          <div className="mm-price">
            <small>Starting from</small>
            <strong>
              {"\u20B9"}{p.price.toLocaleString("en-IN")}
              <span>{unit}</span>
            </strong>
            <small>{p.priceBasis}</small>
          </div>

          <Link className="mm-details-button" href={`/providers/${p.slug}`}>
            View details <span>{"\u2192"}</span>
          </Link>

          <label className="compare-check">
            <input
              type="checkbox"
              checked={compared}
              onChange={onCompare}
            />
            Add to comparison
          </label>
        </div>
      </div>
    </article>
  );
}
