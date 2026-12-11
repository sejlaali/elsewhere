"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { destinations, googleFlightsUrl, regions } from "./data/destinations";
import { parseTravelMonth } from "./lib/travel-month";
import type { SeasonalRecommendation } from "./lib/seasonal-data";

export default function Home() {
  const [month, setMonth] = useState("June 2027");
  const [submittedMonth, setSubmittedMonth] = useState("June 2027");
  const [origin, setOrigin] = useState("");
  const [originEstimated, setOriginEstimated] = useState(false);
  const originEditedRef = useRef(false);
  const [budget, setBudget] = useState("1500");
  const [region, setRegion] = useState("Anywhere");
  const [query, setQuery] = useState("");
  const [seasonBySlug, setSeasonBySlug] = useState<Record<string, SeasonalRecommendation>>({});
  const [seasonLoading, setSeasonLoading] = useState(true);
  const [seasonError, setSeasonError] = useState("");

  useEffect(() => {
    let current = true;
    fetch("/api/origin")
      .then((response) => response.json())
      .then((data: { origin?: string }) => {
        if (current && !originEditedRef.current && data.origin) {
          setOrigin(data.origin);
          setOriginEstimated(true);
        }
      })
      .catch(() => undefined);
    return () => { current = false; };
  }, []);

  useEffect(() => {
    const parsed = parseTravelMonth(submittedMonth);
    if (!parsed) {
      setSeasonError("Enter a month such as June 2027 to load weather and holiday data.");
      setSeasonLoading(false);
      return;
    }

    const monthKey = `${parsed.year}-${String(parsed.month).padStart(2, "0")}`;
    let current = true;
    setSeasonLoading(true);
    setSeasonError("");
    fetch(`/api/recommendations?month=${monthKey}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Season data is unavailable.");
        return body.recommendations as SeasonalRecommendation[];
      })
      .then((recommendations) => {
        if (!current) return;
        setSeasonBySlug(Object.fromEntries(recommendations.map((recommendation) => [recommendation.slug, recommendation])));
      })
      .catch((error: unknown) => {
        if (!current) return;
        setSeasonError(error instanceof Error ? error.message : "Season data is unavailable.");
        setSeasonBySlug({});
      })
      .finally(() => { if (current) setSeasonLoading(false); });

    return () => { current = false; };
  }, [submittedMonth]);

  const visibleDestinations = useMemo(() => destinations.filter((place) => {
    const matchesRegion = region === "Anywhere" || place.region === region;
    const matchesSearch = `${place.name} ${place.country}`.toLowerCase().includes(query.toLowerCase());
    const total = place.airfare + place.stay * 7;
    const season = seasonBySlug[place.slug];
    const weatherIsSuitable = !season || !season.heavyRainRisk;
    return matchesRegion && matchesSearch && total <= Number(budget || 0) && weatherIsSuitable;
  }).sort((a, b) => (seasonBySlug[b.slug]?.weatherScore ?? b.score) - (seasonBySlug[a.slug]?.weatherScore ?? a.score)), [region, query, budget, seasonBySlug]);
  const filteredForRain = Object.values(seasonBySlug).filter((season) => season.heavyRainRisk).length;

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Elsewhere home"><span className="brand-mark">e</span><span>elsewhere</span></a>
        <nav className="top-nav" aria-label="Main navigation"><a className="active" href="#discover">Discover</a><Link href="/best-time">Best time to visit</Link><a href="#how-it-works">How it works</a></nav>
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

        <form className="search-panel" onSubmit={(event) => { event.preventDefault(); setSubmittedMonth(month); }}>
          <label className="field"><span className="field-label">I want to travel in</span><span className="field-control"><span className="field-icon">▦</span><input aria-label="Travel month" value={month} onChange={(event) => setMonth(event.target.value)} /></span></label>
          <label className="field"><span className="field-label">Flying from</span><span className="field-control"><span className="field-icon">⌖</span><input aria-label="Origin airport or city" placeholder="Airport or city" value={origin} onChange={(event) => { originEditedRef.current = true; setOriginEstimated(false); setOrigin(event.target.value); }} /></span>{originEstimated ? <span className="field-hint">Estimated from your IP · edit anytime</span> : null}</label>
          <label className="field budget-field"><span className="field-label">Total budget per person</span><span className="field-control"><span className="field-icon">$</span><input aria-label="Total budget" inputMode="numeric" value={budget} onChange={(event) => setBudget(event.target.value)} /><span className="budget-suffix">USD</span></span></label>
          <button className="find-button" type="submit">Find my places <span>↗</span></button>
          <div className="panel-footnote"><span>✳</span> Weather and holidays use live APIs. The budget filter still uses example prices.</div>
        </form>

        <div className="results-bar">
          <div><span className="result-count">{visibleDestinations.length.toString().padStart(2, "0")}</span><span className="result-label"> places to explore</span><span className="sample-note"> · {seasonError ? "weather data unavailable" : "ranked by weather fit"}</span></div>
          <div className="filters"><div className="region-tabs" role="group" aria-label="Filter by region">{regions.map((item) => <button key={item} className={region === item ? "selected" : ""} onClick={() => setRegion(item)} type="button">{item}</button>)}</div><label className="search-dest"><span>⌕</span><input aria-label="Search destinations" placeholder="Search places" value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
        </div>

        <div className="cards-grid">
          {visibleDestinations.map((place, index) => <article className="destination-card" key={place.name}>
            <div className="card-photo" style={{ backgroundImage: `url(https://images.unsplash.com/${place.image}?auto=format&fit=crop&w=950&q=85)` }}>
              <Link className="photo-link" href={`/destinations/${place.slug}?month=${encodeURIComponent(month)}&from=${encodeURIComponent(origin)}`} aria-label={`See travel guide for ${place.name}, ${place.country}`} />
              <span className="card-index">0{index + 1}</span><span className="match-pill">✳ {seasonBySlug[place.slug] ? `${seasonBySlug[place.slug].weatherScore}% weather fit` : `${place.score}% sample fit`}</span><button className="save-button" aria-label={`Save ${place.name}`}>♡</button>
            </div>
            <div className="card-content"><Link className="destination-title destination-title-link" href={`/destinations/${place.slug}?month=${encodeURIComponent(month)}&from=${encodeURIComponent(origin)}`}><div><h3>{place.name} <span>{place.flag}</span></h3><p>{place.country} <span>·</span> {place.tag}</p></div><span className="arrow-circle">↗</span></Link>
              <p className="card-note">{place.note}</p>
              <div className="weather-row"><span className="weather-icon">☀</span><b>{seasonBySlug[place.slug] ? `${seasonBySlug[place.slug].averageLowC}–${seasonBySlug[place.slug].averageHighC}°C` : place.weather}</b><span className="weather-divider" /><span>{seasonBySlug[place.slug]?.rainSummary ?? place.rain}</span></div>
              {seasonBySlug[place.slug]?.holidays.length ? <p className="holiday-note">Dates to note: {seasonBySlug[place.slug].holidays.slice(0, 2).map((holiday) => `${holiday.name} · ${holiday.date.slice(8, 10)}`).join("; ")}</p> : null}
              <div className="cost-row"><div><span className="cost-label">FLIGHT FROM {origin.trim() ? origin.toUpperCase() : "YOUR CITY"}</span><b>${place.airfare}<small> round trip</small></b></div><div className="cost-separator" /><div><span className="cost-label">STAY / NIGHT</span><b>${place.stay}<small> avg.</small></b></div></div>
              <a className="flight-link" href={googleFlightsUrl(origin, `${place.name}, ${place.country}`, month)} target="_blank" rel="noreferrer">Compare flights <span>↗</span></a>
            </div>
          </article>)}
          {visibleDestinations.length === 0 && <div className="empty-state"><span>✳</span><h3>No places match those filters.</h3><p>Try a higher budget or choose another region.</p><button onClick={() => { setBudget("2500"); setRegion("Anywhere"); setQuery(""); }}>Show all places</button></div>}
        </div>
        <p className="data-disclaimer">{seasonLoading ? "Loading 10-year climate patterns and public holidays…" : seasonError ? `Live weather data is temporarily unavailable. ${seasonError}` : "Climate fit uses 2016–2025 historical weather; national holidays come from Nager.Date. High-rainfall months are filtered out. Flight and stay prices, including the budget filter, remain examples until Skyscanner partner API access is available."}{filteredForRain > 0 && !seasonError ? ` ${filteredForRain} destination${filteredForRain === 1 ? " was" : "s were"} filtered out for high-rainfall risk.` : ""}</p>
      </section>

      <section className="season-guide-promo" id="season-guide">
        <div><div className="eyebrow"><span className="eyebrow-line" /> HAVE A PLACE IN MIND?</div><h2>See how it changes<br /><em>through the year.</em></h2><p>Search a city or country for its best months, typical weather, rain seasons, and national holidays.</p></div>
        <Link className="season-guide-link" href="/best-time">Explore the year <span>↗</span></Link>
      </section>

      <section className="how-section" id="how-it-works"><div className="eyebrow dark"><span className="eyebrow-line" /> A BETTER WAY TO PICK</div><div className="how-grid"><h2>Plans should<br />start with <em>possibility.</em></h2><div className="how-step"><span>01</span><h3>Pick your window</h3><p>Choose a month or a date range that works for you.</p></div><div className="how-step"><span>02</span><h3>Set your comfort zone</h3><p>Tell us what you want to spend and what weather you love.</p></div><div className="how-step"><span>03</span><h3>See the whole picture</h3><p>Compare seasonal conditions, fares, local costs, and dates to know.</p></div></div></section>
      <footer><a className="brand" href="#top"><span className="brand-mark">e</span><span>elsewhere</span></a><span>Go where the month takes you.</span><span>Built for curious travelers <b>✳</b></span></footer>
    </main>
  );
}
