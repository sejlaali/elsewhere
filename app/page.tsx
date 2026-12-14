"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { destinations, googleFlightsUrl, regions, type Destination } from "./data/destinations";
import { parseTravelMonth } from "./lib/travel-month";

type DiscoverPlace = Omit<Destination, "airfare" | "stay"> & Partial<Pick<Destination, "airfare" | "stay">> & {
  averageHighC: number;
  averageLowC: number;
  averageRainMm: number;
  wetDayPercent: number;
  heavyRainRisk: boolean;
  weatherScore: number;
  weatherAvailable: boolean;
};

export default function Home() {
  const [month, setMonth] = useState("June 2027");
  const [submittedMonth, setSubmittedMonth] = useState("June 2027");
  const [origin, setOrigin] = useState("");
  const originEditedRef = useRef(false);
  const [budget, setBudget] = useState("1500");
  const [region, setRegion] = useState("Anywhere");
  const [query, setQuery] = useState("");
  const [recommendations, setRecommendations] = useState<DiscoverPlace[]>([]);
  const [seasonLoading, setSeasonLoading] = useState(true);
  const [seasonError, setSeasonError] = useState("");
  const [showCount, setShowCount] = useState(24);
  const [viewMode, setViewMode] = useState<"list" | "map">("list");

  useEffect(() => {
    let current = true;
    fetch("/api/origin")
      .then((response) => response.json())
      .then((data: { origin?: string }) => {
        if (current && !originEditedRef.current && data.origin) {
          setOrigin(data.origin);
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
        return body.recommendations as DiscoverPlace[];
      })
      .then((recommendations) => {
        if (!current) return;
        setRecommendations(recommendations);
      })
      .catch((error: unknown) => {
        if (!current) return;
        setSeasonError(error instanceof Error ? error.message : "Season data is unavailable.");
        setRecommendations([]);
      })
      .finally(() => { if (current) setSeasonLoading(false); });

    return () => { current = false; };
  }, [submittedMonth]);

  useEffect(() => { setShowCount(24); }, [region, query, budget]);

  const visibleDestinations = useMemo(() => recommendations.filter((place) => {
    const matchesRegion = region === "Anywhere" || place.region === region;
    const matchesSearch = `${place.name} ${place.country}`.toLowerCase().includes(query.toLowerCase());
    const total = place.airfare != null && place.stay != null ? place.airfare + place.stay * 7 : null;
    const weatherIsSuitable = !place.heavyRainRisk;
    return matchesRegion && matchesSearch && (total === null || total <= Number(budget || 0)) && weatherIsSuitable;
  }).sort((a, b) => b.weatherScore - a.weatherScore), [region, query, budget, recommendations]);
  const shownDestinations = visibleDestinations.slice(0, showCount);
  const filteredForRain = recommendations.filter((place) => place.heavyRainRisk).length;
  const weatherUnavailable = recommendations.length > 0 && recommendations.some((place) => !place.weatherAvailable);
  const seedSlugs = new Set(destinations.map((place) => place.slug));

  function destinationGuideUrl(place: DiscoverPlace) {
    if (seedSlugs.has(place.slug)) return `/destinations/${place.slug}?month=${encodeURIComponent(month)}&from=${encodeURIComponent(origin)}`;
    const params = new URLSearchParams({
      destination: place.name,
      country: place.country,
      countryCode: place.countryCode,
      latitude: String(place.latitude),
      longitude: String(place.longitude),
      month,
      from: origin,
    });
    return `/best-time?${params.toString()}`;
  }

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
          <label className="field"><span className="field-label">Flying from</span><span className="field-control"><span className="field-icon">⌖</span><input aria-label="Origin airport or city" placeholder="Airport or city" value={origin} onChange={(event) => { originEditedRef.current = true; setOrigin(event.target.value); }} /></span></label>
          <label className="field budget-field"><span className="field-label">Total budget per person</span><span className="field-control"><span className="field-icon">$</span><input aria-label="Total budget" inputMode="numeric" value={budget} onChange={(event) => setBudget(event.target.value)} /><span className="budget-suffix">USD</span></span></label>
          <button className="find-button" type="submit">Find my places <span>↗</span></button>
          <div className="panel-footnote"><span>✳</span> Weather rankings cover country capitals worldwide. Budget filtering applies where sample flight and stay prices are available.</div>
        </form>

        <div className="results-bar">
          <div><span className="result-count">{visibleDestinations.length.toString().padStart(2, "0")}</span><span className="result-label"> places to explore</span><span className="sample-note"> · {seasonLoading ? "loading worldwide climate" : seasonError ? "weather data unavailable" : weatherUnavailable ? "weather data temporarily limited" : "ranked by rainfall signal"}</span></div>
          <div className="filters"><div className="view-toggle" role="group" aria-label="Places view"><button type="button" aria-pressed={viewMode === "list"} className={viewMode === "list" ? "selected" : ""} onClick={() => setViewMode("list")}>List</button><button type="button" aria-pressed={viewMode === "map"} className={viewMode === "map" ? "selected" : ""} onClick={() => setViewMode("map")}>Map</button></div><div className="region-tabs" role="group" aria-label="Filter by region">{regions.map((item) => <button key={item} className={region === item ? "selected" : ""} onClick={() => setRegion(item)} type="button">{item}</button>)}</div><label className="search-dest"><span>⌕</span><input aria-label="Search destinations" placeholder="Search places" value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
        </div>

        {seasonLoading ? <div className="places-loading" role="status" aria-live="polite"><span className="loading-spinner" aria-hidden="true" /><span>Finding places for {submittedMonth}…</span><div className="loading-skeletons" aria-hidden="true"><i /><i /><i /><i /></div></div> : viewMode === "map" ? <div className="places-map-wrap"><svg className="places-map" viewBox="0 0 1000 500" role="group" aria-label="Map of matching destinations">
          <rect width="1000" height="500" rx="14" className="map-water" />
          <g className="map-graticule"><path d="M0 125H1000M0 250H1000M0 375H1000M250 0V500M500 0V500M750 0V500" /></g>
          <g className="map-land">
            <path d="M78 93 122 63 194 62 235 82 259 113 246 142 222 152 211 177 185 194 169 234 147 253 132 226 126 190 105 171 96 138 77 119Z" />
            <path d="M224 258 251 268 274 301 281 345 266 393 247 425 232 397 224 359 208 328 211 290Z" />
            <path d="M421 83 459 67 492 77 509 98 489 113 455 109 433 102Z" />
            <path d="M470 127 503 119 534 137 551 172 541 216 526 259 512 302 488 329 468 300 461 262 444 221 448 180 434 150Z" />
            <path d="M502 85 552 67 615 70 663 91 710 99 738 119 781 120 821 143 850 169 832 193 794 187 772 205 730 202 698 186 660 183 628 165 592 164 564 146 532 142Z" />
            <path d="M548 182 573 181 600 202 610 236 594 260 575 246 562 220Z" />
            <path d="M763 279 806 266 846 279 868 302 856 333 825 347 791 336 770 312Z" />
            <path d="M875 390 904 378 927 391 921 414 894 422 876 409Z" />
            <path d="M140 42 180 30 216 39 204 51 163 55Z" />
            <path d="M705 244 722 239 733 251 724 265 709 261Z" />
          </g>
          <g className="map-markers">{visibleDestinations.map((place) => {
            const x = ((place.longitude + 180) / 360) * 1000;
            const y = ((90 - place.latitude) / 180) * 500;
            return <a key={place.slug} href={destinationGuideUrl(place)} className="map-marker" aria-label={`${place.name}, ${place.country}`}><title>{place.name}, {place.country}{place.weatherAvailable ? ` · ${place.averageRainMm} mm rain` : " · weather check pending"}</title><circle cx={x} cy={y} r="5" /><circle cx={x} cy={y} r="11" className="map-marker-halo" /></a>;
          })}</g>
        </svg><div className="map-legend"><span><i /> {visibleDestinations.length} destinations shown</span><span>Choose a marker to open its travel guide</span></div></div> : <div className="cards-grid">
          {shownDestinations.map((place, index) => <article className="destination-card" key={place.slug}>
            <div className="card-photo" style={{ backgroundImage: `url(https://images.unsplash.com/${place.image}?auto=format&fit=crop&w=950&q=85)` }}>
              <Link className="photo-link" href={destinationGuideUrl(place)} aria-label={`See travel guide for ${place.name}, ${place.country}`} />
              <span className="card-index">{String(index + 1).padStart(2, "0")}</span><span className="match-pill">{place.weatherAvailable ? `✳ ${place.weatherScore}% rain fit` : "Weather check pending"}</span><button className="save-button" aria-label={`Save ${place.name}`}>♡</button>
            </div>
            <div className="card-content"><Link className="destination-title destination-title-link" href={destinationGuideUrl(place)}><div><h3>{place.name} <span>{place.flag}</span></h3><p>{place.country} <span>·</span> {place.tag}</p></div><span className="arrow-circle">↗</span></Link>
              <p className="card-note">{place.note}</p>
              <div className="weather-row"><span className="weather-icon">☂</span>{place.weatherAvailable ? <><b>{place.averageRainMm} mm rain</b><span className="weather-divider" /><span>{place.wetDayPercent}% wet days in sample</span></> : <span>Rainfall data temporarily unavailable</span>}</div>
              <div className="cost-row">{place.airfare != null && place.stay != null ? <><div><span className="cost-label">FLIGHT FROM {origin.trim() ? origin.toUpperCase() : "YOUR CITY"}</span><b>${place.airfare}<small> round trip</small></b></div><div className="cost-separator" /><div><span className="cost-label">STAY / NIGHT</span><b>${place.stay}<small> avg.</small></b></div></> : <><div><span className="cost-label">FLIGHT FROM {origin.trim() ? origin.toUpperCase() : "YOUR CITY"}</span><b>Compare fares</b></div><div className="cost-separator" /><div><span className="cost-label">STAYS</span><b>Check rates</b></div></>}</div>
              <a className="flight-link" href={googleFlightsUrl(origin, `${place.name}, ${place.country}`, month)} target="_blank" rel="noreferrer">Compare flights <span>↗</span></a>
            </div>
          </article>)}
          {!seasonLoading && visibleDestinations.length === 0 && <div className="empty-state"><span>✳</span><h3>No places match those filters.</h3><p>Try a higher budget or choose another region.</p><button onClick={() => { setBudget("2500"); setRegion("Anywhere"); setQuery(""); }}>Show all places</button></div>}
        </div>}
        {!seasonLoading && viewMode === "list" && visibleDestinations.length > showCount ? <button className="find-button show-more-button" type="button" onClick={() => setShowCount((count) => count + 24)}>Show more places</button> : null}
        <p className="data-disclaimer">{seasonLoading ? "Loading worldwide country capitals and rainfall patterns…" : seasonError ? `Worldwide weather data is temporarily unavailable. ${seasonError}` : weatherUnavailable ? "Showing worldwide destinations while the weather service is rate limited. Rainfall rankings will return when the data service is available." : "Rain ranking uses the prior available year's rainfall at each capital or representative location. It is a seasonal signal, not a multi-year normal or a forecast. High-rainfall months are filtered out. Flight and stay prices remain examples where shown; compare fares for other destinations."}{filteredForRain > 0 && !seasonError && !weatherUnavailable ? ` ${filteredForRain} destination${filteredForRain === 1 ? " was" : "s were"} filtered out for high-rainfall risk.` : ""}</p>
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
