"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { destinations, googleFlightsUrl, regions } from "./data/destinations";

export default function Home() {
  const [month, setMonth] = useState("June 2027");
  const [origin, setOrigin] = useState("");
  const [budget, setBudget] = useState("1500");
  const [region, setRegion] = useState("Anywhere");
  const [query, setQuery] = useState("");

  const visibleDestinations = useMemo(() => destinations.filter((place) => {
    const matchesRegion = region === "Anywhere" || place.region === region;
    const matchesSearch = `${place.name} ${place.country}`.toLowerCase().includes(query.toLowerCase());
    const total = place.airfare + place.stay * 7;
    return matchesRegion && matchesSearch && total <= Number(budget || 0);
  }), [region, query, budget]);

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Elsewhere home"><span className="brand-mark">e</span><span>elsewhere</span></a>
        <nav className="top-nav" aria-label="Main navigation"><a className="active" href="#discover">Discover</a><a href="#how-it-works">How it works</a></nav>
        <button className="profile-button" aria-label="Profile">S</button>
      </header>

      <section className="hero" id="top">
        <div className="hero-image" />
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> LESS SEARCHING. MORE WANDERING.</div>
          <h1>Find your next<br /><em>good month.</em></h1>
          <p>Tell us when you want to go. We’ll find places where the season, the fares, and your budget line up.</p>
          <a className="scroll-link" href="#discover"><span>↓</span> Start exploring</a>
        </div>
        <div className="hero-caption"><span>01 / 04</span><span>Coast of Portugal</span></div>
        <div className="hero-stamp"><span>GO WITH<br />THE SEASON</span><b>✳</b></div>
      </section>

      <section className="discover-section" id="discover">
        <div className="section-heading">
          <div><div className="eyebrow dark"><span className="eyebrow-line" /> YOUR MONTH, OPENED UP</div><h2>Where feels right<br />for <em>{month.split(" ")[0]}?</em></h2></div>
          <p className="section-intro">Good timing changes everything. Start with a month and we’ll surface the places worth putting on your list.</p>
        </div>

        <form className="search-panel" onSubmit={(event) => event.preventDefault()}>
          <label className="field"><span className="field-label">I want to travel in</span><span className="field-control"><span className="field-icon">▦</span><input aria-label="Travel month" value={month} onChange={(event) => setMonth(event.target.value)} /></span></label>
          <label className="field"><span className="field-label">Flying from</span><span className="field-control"><span className="field-icon">⌖</span><input aria-label="Origin airport or city" placeholder="Airport or city" value={origin} onChange={(event) => setOrigin(event.target.value)} /></span></label>
          <label className="field budget-field"><span className="field-label">Total budget per person</span><span className="field-control"><span className="field-icon">$</span><input aria-label="Total budget" inputMode="numeric" value={budget} onChange={(event) => setBudget(event.target.value)} /><span className="budget-suffix">USD</span></span></label>
          <button className="find-button" type="submit">Find my places <span>↗</span></button>
          <div className="panel-footnote"><span>✳</span> Your dates are flexible. We’ll look at the whole month.</div>
        </form>

        <div className="results-bar">
          <div><span className="result-count">{visibleDestinations.length.toString().padStart(2, "0")}</span><span className="result-label"> places to explore</span><span className="sample-note"> · sample suggestions</span></div>
          <div className="filters"><div className="region-tabs" role="group" aria-label="Filter by region">{regions.map((item) => <button key={item} className={region === item ? "selected" : ""} onClick={() => setRegion(item)} type="button">{item}</button>)}</div><label className="search-dest"><span>⌕</span><input aria-label="Search destinations" placeholder="Search places" value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
        </div>

        <div className="cards-grid">
          {visibleDestinations.map((place, index) => <article className="destination-card" key={place.name}>
            <div className="card-photo" style={{ backgroundImage: `url(https://images.unsplash.com/${place.image}?auto=format&fit=crop&w=950&q=85)` }}>
              <Link className="photo-link" href={`/destinations/${place.slug}?month=${encodeURIComponent(month)}&from=${encodeURIComponent(origin)}`} aria-label={`See travel guide for ${place.name}, ${place.country}`} />
              <span className="card-index">0{index + 1}</span><span className="match-pill">✳ {place.score}% match</span><button className="save-button" aria-label={`Save ${place.name}`}>♡</button>
            </div>
            <div className="card-content"><Link className="destination-title destination-title-link" href={`/destinations/${place.slug}?month=${encodeURIComponent(month)}&from=${encodeURIComponent(origin)}`}><div><h3>{place.name} <span>{place.flag}</span></h3><p>{place.country} <span>·</span> {place.tag}</p></div><span className="arrow-circle">↗</span></Link>
              <p className="card-note">{place.note}</p>
              <div className="weather-row"><span className="weather-icon">☀</span><b>{place.weather}</b><span className="weather-divider" /><span>{place.rain}</span></div>
              <div className="cost-row"><div><span className="cost-label">FLIGHT FROM {origin.trim() ? origin.toUpperCase() : "YOUR CITY"}</span><b>${place.airfare}<small> round trip</small></b></div><div className="cost-separator" /><div><span className="cost-label">STAY / NIGHT</span><b>${place.stay}<small> avg.</small></b></div></div>
              <a className="flight-link" href={googleFlightsUrl(origin, `${place.name}, ${place.country}`, month)} target="_blank" rel="noreferrer">Compare flights <span>↗</span></a>
            </div>
          </article>)}
          {visibleDestinations.length === 0 && <div className="empty-state"><span>✳</span><h3>No places match those filters.</h3><p>Try a higher budget or choose another region.</p><button onClick={() => { setBudget("2500"); setRegion("Anywhere"); setQuery(""); }}>Show all places</button></div>}
        </div>
        <p className="data-disclaimer">These are sample suggestions, not a live season ranking. Fares, weather, stays, and holidays are not connected yet.</p>
      </section>

      <section className="how-section" id="how-it-works"><div className="eyebrow dark"><span className="eyebrow-line" /> A BETTER WAY TO PICK</div><div className="how-grid"><h2>Plans should<br />start with <em>possibility.</em></h2><div className="how-step"><span>01</span><h3>Pick your window</h3><p>Choose a month or a date range that works for you.</p></div><div className="how-step"><span>02</span><h3>Set your comfort zone</h3><p>Tell us what you want to spend and what weather you love.</p></div><div className="how-step"><span>03</span><h3>See the whole picture</h3><p>Compare seasonal conditions, fares, local costs, and dates to know.</p></div></div></section>
      <footer><a className="brand" href="#top"><span className="brand-mark">e</span><span>elsewhere</span></a><span>Go where the month takes you.</span><span>Built for curious travelers <b>✳</b></span></footer>
    </main>
  );
}
