"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { googleFlightsUrl, regions, type Destination } from "./data/destinations";
import { parseTravelMonth } from "./lib/travel-month";
import DestinationPhoto from "./components/destination-photo";
import type { MapPlace } from "./components/discover-map";

// Loaded only in the browser, and only when someone opens the map view.
const DiscoverMap = dynamic(() => import("./components/discover-map"), {
  ssr: false,
  loading: () => <div className="discover-map-wrap"><div className="discover-map discover-map-loading">Loading map…</div></div>,
});
type ResultsView = "list" | "map";

type DiscoverPlace = Omit<Destination, "airfare" | "stay"> & Partial<Pick<Destination, "airfare" | "stay">> & {
  stayEstimated?: boolean;
  representativeCity: string;
  gatewayCity?: string;
  averageHighC: number | null;
  averageLowC: number | null;
  averageRainMm: number;
  wetDayPercent: number;
  heavyRainRisk: boolean;
  weatherScore: number;
  weatherAvailable: boolean;
  advisoryLevel?: 1 | 2 | 3 | 4;
  advisoryUrl?: string;
  annualVisitors?: number;
};

const STAY_NIGHTS = 7;
const TOP_PICKS = 12;
const PAGE_SIZE = 24;
// Weather scores bunch near the top, so places within the same 5-point band count as a tie
// and popularity decides. A "Reconsider travel" advisory drops a place two bands.
const rankBand = (place: DiscoverPlace) => Math.floor(Math.min(place.weatherScore, 99) / 5) - (place.advisoryLevel === 3 ? 2 : 0);
const isDoNotTravel = (place: { advisoryLevel?: number }) => place.advisoryLevel === 4;
function compareVisitors(a: DiscoverPlace, b: DiscoverPlace, direction: "popular" | "offbeat") {
  // Places without arrival data go last in both directions.
  if ((a.annualVisitors == null) !== (b.annualVisitors == null)) return a.annualVisitors == null ? 1 : -1;
  if (a.annualVisitors == null || b.annualVisitors == null) return 0;
  return direction === "popular" ? b.annualVisitors - a.annualVisitors : a.annualVisitors - b.annualVisitors;
}
// Flights are only known for a few sample routes, so the budget compares stays alone.
const stayTotal = (place: { stay?: number }) => place.stay != null ? place.stay * STAY_NIGHTS : null;

const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function Home() {
  const now = new Date();
  const currentYear = now.getFullYear();
  const defaultTravelYear = currentYear + (now.getMonth() >= 6 ? 1 : 0);
  const [monthName, setMonthName] = useState("June");
  const [year, setYear] = useState(defaultTravelYear);
  const month = `${monthName} ${year}`;
  const [submittedMonth, setSubmittedMonth] = useState(month);
  const [origin, setOrigin] = useState("");
  const originEditedRef = useRef(false);
  const [budget, setBudget] = useState("1500");
  const [region, setRegion] = useState("Anywhere");
  const [query, setQuery] = useState("");
  const [recommendations, setRecommendations] = useState<DiscoverPlace[]>([]);
  const [seasonLoading, setSeasonLoading] = useState(true);
  const [seasonError, setSeasonError] = useState("");
  const [showCount, setShowCount] = useState(TOP_PICKS);
  const [sortBy, setSortBy] = useState("recommended");
  const [view, setView] = useState<ResultsView>("list");
  const router = useRouter();
  const yearOptions = [...new Set([...Array.from({ length: 6 }, (_, index) => currentYear + index), year])].sort((a, b) => a - b);

  // Keep the chosen month and view in the address so Back and shared links return to the same results.
  useEffect(() => {
    const pageParams = new URLSearchParams(window.location.search);
    if (pageParams.get("view") === "map") setView("map");
    const requested = pageParams.get("month");
    const parsed = requested ? parseTravelMonth(requested) : null;
    if (!parsed) return;
    const name = monthNames[parsed.month - 1];
    setMonthName(name);
    setYear(parsed.year);
    setSubmittedMonth(`${name} ${parsed.year}`);
  }, []);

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

  useEffect(() => { setShowCount(TOP_PICKS); }, [region, query, budget, sortBy, submittedMonth]);

  const visibleDestinations = useMemo(() => {
    // When the budget rules out priced places, list the ones we can't price after the ones we can.
    const budgetLimit = Number(budget || 0);
    const budgetIsBinding = recommendations.some((place) => !isDoNotTravel(place) && (stayTotal(place) ?? 0) > budgetLimit);
    return recommendations.filter((place) => {
    const matchesRegion = region === "Anywhere" || place.region === region;
    const matchesSearch = `${place.name} ${place.country} ${place.representativeCity}`.toLowerCase().includes(query.trim().toLowerCase());
    const total = stayTotal(place);
    const weatherIsSuitable = !place.heavyRainRisk;
    return matchesRegion && matchesSearch && (total === null || total <= Number(budget || 0)) && weatherIsSuitable && !isDoNotTravel(place);
  }).sort((a, b) => {
    const totalA = stayTotal(a);
    const totalB = stayTotal(b);
    if (budgetIsBinding && sortBy !== "country" && (totalA === null) !== (totalB === null)) return totalA === null ? 1 : -1;
    if (sortBy === "country") return a.country.localeCompare(b.country);
    if (sortBy === "weather") return b.weatherScore - a.weatherScore || a.country.localeCompare(b.country);
    if (sortBy === "budget") {
      if ((totalA === null) !== (totalB === null)) return totalA === null ? 1 : -1;
      if (totalA !== null && totalB !== null && totalA !== totalB) return totalA - totalB;
      return b.weatherScore - a.weatherScore;
    }
    return rankBand(b) - rankBand(a)
      || compareVisitors(a, b, sortBy === "offbeat" ? "offbeat" : "popular")
      || b.weatherScore - a.weatherScore
      || (totalA ?? Number.MAX_SAFE_INTEGER) - (totalB ?? Number.MAX_SAFE_INTEGER);
  });
  }, [region, query, budget, recommendations, sortBy]);
  const shownDestinations = visibleDestinations.slice(0, showCount);
  const filteredForRain = recommendations.filter((place) => place.heavyRainRisk && !isDoNotTravel(place)).length;
  const hiddenForSafety = recommendations.filter(isDoNotTravel).length;
  const advisoriesAvailable = recommendations.some((place) => place.advisoryLevel != null);
  const searchHits = (place: DiscoverPlace) => Boolean(query.trim()) && (region === "Anywhere" || place.region === region) && `${place.name} ${place.country} ${place.representativeCity}`.toLowerCase().includes(query.trim().toLowerCase());
  const hiddenForRain = recommendations.filter((place) => place.heavyRainRisk && !isDoNotTravel(place) && searchHits(place));
  const searchHiddenForSafety = recommendations.filter((place) => isDoNotTravel(place) && searchHits(place));
  const monthLabel = submittedMonth.split(" ")[0];
  const ranksByPicks = sortBy === "recommended" || sortBy === "offbeat";
  const showingTopPicks = ranksByPicks && view === "list" && showCount <= TOP_PICKS && visibleDestinations.length > TOP_PICKS;
  const weatherUnavailable = recommendations.length > 0 && recommendations.some((place) => !place.weatherAvailable);
  function changeView(next: ResultsView) {
    setView(next);
    const url = new URL(window.location.href);
    if (next === "map") url.searchParams.set("view", "map");
    else url.searchParams.delete("view");
    window.history.replaceState(window.history.state, "", url);
  }

  function destinationGuideUrl(place: DiscoverPlace) {
    const params = new URLSearchParams({ month: submittedMonth, from: origin });
    return `/countries/${place.countryCode.toLowerCase()}?${params.toString()}`;
  }

  const emptyState = <div className="empty-state"><span>✳</span><h3>No places match those filters.</h3><p>{searchHiddenForSafety.length ? `${searchHiddenForSafety.slice(0, 3).map((place) => place.country).join(", ")} ${searchHiddenForSafety.length === 1 ? "is" : "are"} hidden because the US State Department advises against all travel there (Level 4: Do not travel).` : hiddenForRain.length ? `${hiddenForRain.slice(0, 3).map((place) => place.country).join(", ")} ${hiddenForRain.length === 1 ? "is" : "are"} hidden in ${monthLabel} because of a high-rainfall risk. Try another month.` : "Try a higher budget or choose another region."}</p><button onClick={() => { setBudget("2500"); setRegion("Anywhere"); setQuery(""); }}>Show all places</button></div>;
  const mapPlaces: MapPlace[] = visibleDestinations.map((place) => ({
    slug: place.slug,
    country: place.country,
    flag: place.flag,
    latitude: place.latitude,
    longitude: place.longitude,
    averageHighC: place.averageHighC,
    averageRainMm: place.averageRainMm,
    wetDayPercent: place.wetDayPercent,
    weatherAvailable: place.weatherAvailable,
    stay: place.stay,
    advisoryLevel: place.advisoryLevel,
    guideUrl: destinationGuideUrl(place),
  }));
  const showMap = view === "map";

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Elsewhere home"><span className="brand-mark">e</span><span>elsewhere</span></a>
        <nav className="top-nav" aria-label="Main navigation"><a className="active" href="#discover">Discover</a><Link href="/best-time">Best time to visit</Link><a href="#how-it-works">How it works</a></nav>      </header>

      <section className="hero" id="top">
        <div className="hero-image" />
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> LESS SEARCHING. MORE WANDERING.</div>
          <h1>Find your next<br /><em>good month.</em></h1>
          <p>Tell us when you want to go. We’ll find places where the season, the fares, and your budget line up.</p>
          <a className="scroll-link" href="#discover"><span>↓</span> Start exploring</a>
        </div>
        <div className="hero-caption"><span>Cinque Terre, Italy</span></div>
        <div className="hero-stamp"><span>GO WITH<br />THE SEASON</span><b>✳</b></div>
      </section>

      <section className="discover-section" id="discover">
        <div className="section-heading">
          <div><div className="eyebrow dark"><span className="eyebrow-line" /> YOUR MONTH, OPENED UP</div><h2>Where feels right<br />for <em>{submittedMonth.split(" ")[0]}?</em></h2></div>
          <p className="section-intro">Good timing changes everything. Start with a month and we’ll surface the places worth putting on your list.</p>
        </div>

        <form className="search-panel" onSubmit={(event) => {
          event.preventDefault();
          setSubmittedMonth(month);
          const url = new URL(window.location.href);
          url.searchParams.set("month", month);
          window.history.replaceState(window.history.state, "", url);
        }}>
          <label className="field"><span className="field-label">I want to travel in</span><span className="field-control month-year-controls"><span className="field-icon">▦</span><select aria-label="Travel month" value={monthName} onChange={(event) => setMonthName(event.target.value)}>{monthNames.map((name) => <option key={name} value={name}>{name}</option>)}</select><select aria-label="Travel year" value={year} onChange={(event) => setYear(Number(event.target.value))}>{yearOptions.map((value) => <option key={value} value={value}>{value}</option>)}</select></span></label>
          <label className="field"><span className="field-label">Flying from</span><span className="field-control"><span className="field-icon">⌖</span><input aria-label="Origin airport or city" placeholder="Airport or city" value={origin} onChange={(event) => { originEditedRef.current = true; setOrigin(event.target.value); }} /></span></label>
          <label className="field budget-field"><span className="field-label">Stay budget · {STAY_NIGHTS} nights</span><span className="field-control"><span className="field-icon">$</span><input aria-label={`Stay budget for ${STAY_NIGHTS} nights`} inputMode="numeric" value={budget} onChange={(event) => setBudget(event.target.value.replace(/[^0-9]/g, ""))} /><span className="budget-suffix">USD</span></span></label>
          <button className="find-button" type="submit">Find my places <span>↗</span></button>
          <div className="panel-footnote"><span>✳</span> Weather rankings cover country capitals worldwide. Stay prices are estimates from national price levels; flights aren’t included in the budget.</div>
        </form>

        <div className="results-bar">
          <div aria-live="polite">{showingTopPicks && !seasonLoading && !seasonError
            ? <><span className="result-count">{TOP_PICKS}</span><span className="result-label"> {sortBy === "offbeat" ? "off-the-beaten-path picks" : "top picks"} for {monthLabel}</span><span className="sample-note"> · from {visibleDestinations.length} matches within ${Number(budget || 0).toLocaleString()}</span></>
            : <><span className="result-count">{visibleDestinations.length.toString().padStart(2, "0")}</span><span className="result-label"> {visibleDestinations.length === 1 ? "country" : "countries"} to explore</span><span className="sample-note"> · {seasonLoading ? "loading worldwide climate" : seasonError ? "weather data unavailable" : weatherUnavailable ? "weather data temporarily limited" : `budget results updated · $${Number(budget || 0).toLocaleString()} USD`}</span></>}</div>
          <div className="filters"><div className="view-toggle" role="group" aria-label="Results view">{(["list", "map"] as const).map((option) => <button key={option} type="button" aria-pressed={view === option} className={view === option ? "selected" : ""} onClick={() => changeView(option)}>{option === "list" ? "List" : "Map"}</button>)}</div><div className="region-tabs" role="group" aria-label="Filter by region">{regions.map((item) => <button key={item} className={region === item ? "selected" : ""} onClick={() => setRegion(item)} type="button">{item}</button>)}</div><label className="sort-control"><span>Sort</span><select aria-label="Sort results" value={sortBy} onChange={(event) => setSortBy(event.target.value)}><option value="recommended">Recommended</option><option value="offbeat">Off the beaten path</option><option value="weather">Best weather</option><option value="budget">Lowest estimated stay</option><option value="country">Country A–Z</option></select></label><label className="search-dest"><span>⌕</span><input aria-label="Search destinations" placeholder="Search places" value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
        </div>

        {seasonLoading ? <div className="places-loading" role="status" aria-live="polite"><span className="loading-spinner" aria-hidden="true" /><span>Finding places for {submittedMonth}…</span><div className="loading-skeletons" aria-hidden="true"><i /><i /><i /><i /></div></div> : showMap ? <>
          <DiscoverMap places={mapPlaces} monthLabel={monthLabel} topCount={TOP_PICKS} onOpenGuide={(url) => router.push(url)} />
          {visibleDestinations.length === 0 ? <div className="cards-grid">{emptyState}</div> : null}
        </> : <div className="cards-grid">
          {shownDestinations.map((place, index) => <article className="destination-card" key={place.slug}>
            <div className="card-photo">
              <DestinationPhoto city={place.representativeCity} country={place.country} latitude={place.latitude} longitude={place.longitude} fallbackImage={place.image} />
              <Link className="photo-link" href={destinationGuideUrl(place)} aria-label={`See travel guide for ${place.country}`} />
              <span className="card-index">{String(index + 1).padStart(2, "0")}</span>
            </div>
            <div className="card-content"><Link className="destination-title destination-title-link" href={destinationGuideUrl(place)}><div><h3>{place.country} <span>{place.flag}</span></h3><p>{place.region} <span>·</span> Country guide</p></div><span className="arrow-circle">↗</span></Link>
              {place.advisoryLevel === 3 && place.advisoryUrl ? <a className="advisory-badge" href={place.advisoryUrl} target="_blank" rel="noopener noreferrer" title="US State Department travel advisory, Level 3">⚠ Reconsider travel · US advisory <span aria-hidden="true">↗</span></a> : null}
              <p className="card-note">{place.note}</p>
              <div className="weather-row"><span className="weather-icon">☂</span>{place.weatherAvailable ? <>{place.averageHighC != null ? <><b>{place.averageHighC}°C highs</b><span className="weather-divider" /></> : null}<b>{place.averageRainMm} mm rain</b><span className="weather-divider" /><span>{place.wetDayPercent}% wet days</span></> : <span>Rainfall data temporarily unavailable</span>}</div>
              <div className="cost-row">
                <a className="cost-flights" href={googleFlightsUrl(origin, `${place.gatewayCity ?? place.representativeCity}, ${place.country}`, submittedMonth)} target="_blank" rel="noopener noreferrer" aria-label={`Compare flights to ${place.gatewayCity ?? place.representativeCity}, ${place.country}, for a week in ${submittedMonth} on Google Flights (opens in a new tab)`}><span className="cost-label">{place.airfare != null ? "SAMPLE FLIGHT" : "FLIGHTS"}</span>{place.airfare != null ? <b>${place.airfare}<small> round trip ↗</small></b> : <b>Compare fares <span aria-hidden="true">↗</span></b>}</a>
                <div className="cost-separator" />
                <div><span className="cost-label">{place.stay != null ? "EST. STAY / NIGHT" : "STAYS"}</span>{place.stay != null ? <b>~${place.stay}<small> mid-range</small></b> : <b>Check rates</b>}</div>
              </div>
              <Link className="flight-link" href={destinationGuideUrl(place)}>Explore country &amp; cities <span>↗</span></Link>
            </div>
          </article>)}
          {visibleDestinations.length === 0 ? emptyState : null}
        </div>}
        {!seasonLoading && !showMap && visibleDestinations.length > showCount ? <button className="find-button show-more-button" type="button" onClick={() => setShowCount((count) => count <= TOP_PICKS ? PAGE_SIZE + TOP_PICKS : count + PAGE_SIZE)}>{showingTopPicks ? `See all ${visibleDestinations.length} matches` : "Show more places"}</button> : null}
        {seasonLoading || seasonError || weatherUnavailable
          ? <p className="data-disclaimer">{seasonLoading ? "Loading worldwide country capitals and weather patterns…" : seasonError ? `Worldwide weather data is temporarily unavailable. ${seasonError}` : "Showing worldwide destinations while the weather service is rate limited. Rainfall rankings will return when the data service is available."}</p>
          : <details className="data-disclaimer ranking-notes">
            <summary><span>Rankings use last year’s weather, tourist numbers and US travel advisories. Stay prices are estimates. Check your own government’s travel advice.</span> <b>How we rank</b></summary>
            <ul>
              <li>Weather uses last year’s daytime highs and rainfall at each capital, favoring highs of 20–30°C and few wet days. It’s a seasonal signal, not a forecast.{filteredForRain > 0 ? ` ${filteredForRain} place${filteredForRain === 1 ? " is" : "s are"} hidden this month for heavy rain.` : ""}</li>
              <li>When the weather is similar, Recommended puts well-visited places first and Off the beaten path puts less-visited ones first (World Bank tourist arrivals, 2015–2019).</li>
              <li>{advisoriesAvailable ? `Countries with a US State Department “Do not travel” advisory are hidden${hiddenForSafety > 0 ? ` (${hiddenForSafety} right now)` : ""}, and “Reconsider travel” countries rank lower. Advice differs by nationality, so check your own government’s guidance.` : "Travel advisories couldn’t be loaded right now, so no places are hidden for safety. Check official travel advice before booking."}</li>
              <li>Stay prices are rough mid-range estimates from the World Bank’s price level index, not hotel quotes. Flight prices are examples where shown; compare fares for live prices.</li>
            </ul>
          </details>}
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
