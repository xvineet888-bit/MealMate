import Link from "next/link";

export default function Home(){
  return <main>
    <section className="hero"><div className="container hero-grid">
      <div className="hero-copy"><span className="eyebrow">GOOD FOOD. YOUR ROUTINE. YOUR CHOICE.</span>
        <h1>Find your kind<br/>of <em>everyday meal.</em></h1>
        <p>Looking for ready-made meal boxes or someone to cook in your kitchen? Choose the service you actually need, compare clear prices, and try it before subscribing.</p>
        <div className="hero-actions"><Link className="btn btn-light" href="/providers?type=tiffin">Explore tiffin services <span>→</span></Link><Link className="text-link" href="/providers?type=cook">Looking for a home cook? →</Link></div>
        <div className="hero-notes"><span>✓ Clear monthly pricing</span><span>✓ Paid trial options</span><span>✓ Local providers</span></div>
      </div>
      <div className="hero-photo-wrap"><img className="hero-photo" src="https://images.unsplash.com/photo-1547592180-85f173990554?w=1100" alt="A colorful home-style Indian meal"/><div className="photo-note"><b>Everyday food, made easier.</b><span>Discover · Try · Subscribe</span></div></div>
    </div></section>
    <section className="container service-section"><div className="section-intro"><span className="eyebrow dark-eyebrow">TWO SERVICES. NO CONFUSION.</span><h2>What are you looking for?</h2><p>Choose how you want your meals. We keep the options separate so you can compare like for like.</p></div>
      <div className="service-grid">
        <article className="service-card tiffin-card"><div className="service-icon">🥡</div><span className="service-kicker">READY-TO-EAT MEALS</span><h3>Tiffin services</h3><p>Get freshly prepared meal boxes delivered or supplied for your lunch and dinner. Compare prices per person and per meal.</p><ul><li>Daily lunch or dinner tiffins</li><li>Monthly meal subscriptions</li><li>Per-person pricing</li></ul><Link className="btn btn-dark" href="/providers?type=tiffin">Find tiffin services <span>→</span></Link></article>
        <article className="service-card cook-card"><div className="service-icon">🍳</div><span className="service-kicker">COOKING IN YOUR KITCHEN</span><h3>Hire a home cook</h3><p>Find a cook who visits your home and prepares meals in your kitchen. Compare visit schedules and household coverage.</p><ul><li>Morning, evening, or both visits</li><li>Monthly cooking arrangements</li><li>Household-size pricing stated clearly</li></ul><Link className="btn btn-dark" href="/providers?type=cook">Find home cooks <span>→</span></Link></article>
      </div>
    </section>
    <section className="how-section"><div className="container how-inner"><div><span className="eyebrow">A SIMPLE WAY TO GET STARTED</span><h2>Discover. Try. Subscribe.</h2></div><div className="steps"><div><b>01</b><strong>Discover</strong><span>Explore services in your locality.</span></div><div><b>02</b><strong>Try</strong><span>Book a paid one- or two-day trial.</span></div><div><b>03</b><strong>Subscribe</strong><span>Choose a regular plan when it suits you.</span></div></div></div></section>
    <section className="provider-cta"><div className="container cta-inner"><div><span className="eyebrow">FOR LOCAL FOOD PROVIDERS</span><h2>Offer meals or home-cooking services?</h2><p>Create a profile and let people nearby discover your service.</p></div><Link className="btn btn-light" href="/for-providers">List your service →</Link></div></section>
  </main>
}
