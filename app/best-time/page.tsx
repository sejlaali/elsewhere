"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { googleFlightsUrl } from "../data/destinations";

type PlaceOption = {
  id: string;
  name: string;
  detail: string;
  country: string;
  countryCode: string;
  latitude: number;
  longitude: number;
  kind: "city" | "country";
};

type SeasonMonth = {
  month: number;
  monthName: string;
  averageHighC: number;
  averageLowC: number;
  averageRainMm: number;
  wetDayPercent: number;
  heavyRainRisk: boolean;
  score: number;
  expectations: string;
  bestTime: boolean;
  holidays: Array<{ date: string; name: string }>;
};

type Seasonality = {
  destination: string;
  holidayYear: number;
  weatherYears: string;
  bestMonths: string[];
  months: SeasonMonth[];
  holidayDataAvailable: boolean;
};

export default function BestTimePage() {
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<PlaceOption[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<PlaceOption | null>(null);
  const [year, setYear] = useState("2027");
  const [origin, setOrigin] = useState("");
  const [requestedFlightMonth, setRequestedFlightMonth] = useState<string | null>(null);
  const [seasonality, setSeasonality] = useState<Seasonality | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const flightMonth = requestedFlightMonth ?? seasonality?.bestMonths[0] ?? "June";
  const currentYear = new Date().getFullYear();
  const yearOptions = [...new Set([...Array.from({ length: 6 }, (_, index) => currentYear + index), Number(year)])].sort((a, b) => a - b);
  const discoverUrl = requestedFlightMonth ? `/?${new URLSearchParams({ month: `${requestedFlightMonth} ${year}` })}#discover` : "/#discover";

  useEffect(() => {
    if (query.trim().length < 2 || selectedPlace) {
      setPlaces([]);
      setSearchLoading(false);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const response = await fetch(`/api/places?q=${encodeURIComponent(query.trim())}`, { signal: controller.signal });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Location search is unavailable.");
        setPlaces(body.places as PlaceOption[]);
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Location search is unavailable.");
      } finally {
        if (!controller.signal.aborted) setSearchLoading(false);
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, selectedPlace]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const destination = params.get("destination");
    const countryCode = params.get("countryCode")?.toUpperCase() ?? "";
    // Older links can have a blank country name; the country code is enough to load the guide.
    const country = params.get("country") || (() => {
      try { return /^[A-Z]{2}$/.test(countryCode) ? new Intl.DisplayNames(["en"], { type: "region" }).of(countryCode) ?? "" : ""; } catch { return ""; }
    })();
    const requestedOrigin = params.get("from");
    const latitude = Number(params.get("latitude"));
    const longitude = Number(params.get("longitude"));
    if (!destination || !countryCode || !params.get("latitude") || !params.get("longitude") || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return;

    const place: PlaceOption = {
      id: `country-${countryCode}`,
      name: destination,
      detail: country ? `Capital city, ${country}` : "",
      country,
      countryCode,
      latitude,
      longitude,
      kind: "city",
    };
    const requestedYear = params.get("month")?.match(/\b(20\d{2})\b/)?.[1] ?? "2027";
    const requestedMonth = params.get("month")?.match(/^([A-Za-z]+)/)?.[1];
    setQuery(destination);
    if (requestedOrigin) setOrigin(requestedOrigin);
    if (requestedMonth) setRequestedFlightMonth(requestedMonth);
    setSelectedPlace(place);
    setYear(requestedYear);
    setLoading(true);
    const seasonParams = new URLSearchParams({
      name: destination,
      countryCode,
      latitude: String(latitude),
      longitude: String(longitude),
      year: requestedYear,
    });
    fetch(`/api/seasonality?${seasonParams}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Season data is unavailable.");
        setSeasonality(body as Seasonality);
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Season data is unavailable."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (origin) return;
    fetch("/api/origin")
      .then((response) => response.json())
      .then((data: { origin?: string }) => { if (data.origin) setOrigin(data.origin); })
      .catch(() => undefined);
  }, [origin]);

  async function showSeasonality(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPlace) return;
    setLoading(true);
    setError("");
    setSeasonality(null);
    const params = new URLSearchParams({
      name: selectedPlace.name,
      countryCode: selectedPlace.countryCode,
      latitude: String(selectedPlace.latitude),
      longitude: String(selectedPlace.longitude),
      year,
    });
    try {
      const response = await fetch(`/api/seasonality?${params}`);
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Season data is unavailable.");
      setSeasonality(body as Seasonality);
      // Keep the address in step with the place on screen, so refresh and shared links show it.
      const pageParams = new URLSearchParams(window.location.search);
      pageParams.set("destination", selectedPlace.name);
      pageParams.set("country", selectedPlace.country);
      pageParams.set("countryCode", selectedPlace.countryCode);
      pageParams.set("latitude", String(selectedPlace.latitude));
      pageParams.set("longitude", String(selectedPlace.longitude));
      pageParams.set("month", `${flightMonth} ${year}`);
      if (origin) pageParams.set("from", origin);
      window.history.replaceState(window.history.state, "", `${window.location.pathname}?${pageParams}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Season data is unavailable.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="app-shell season-guide-shell">
      <header className="topbar">
        <Link className="brand" href="/"><span className="brand-mark">e</span><span>elsewhere</span></Link>
        <nav className="top-nav" aria-label="Main navigation"><Link href={discoverUrl}>Discover</Link><Link className="active" href="/best-time">Best time to visit</Link><Link href="/#how-it-works">How it works</Link></nav>
        <Link className="profile-button profile-link" href={discoverUrl} aria-label="Back to recommendations">↗</Link>
      </header>

      <section className="season-guide-hero">
        <div className="eyebrow"><span className="eyebrow-line" /> THE YEAR, MONTH BY MONTH</div>
        <h1>When should you<br /><em>go there?</em></h1>
        <p>Search a city or country for the best months to visit, typical weather, rain patterns, and national holidays to plan around.</p>
      </section>

      <section className="season-guide-content">
        <form className="season-search" onSubmit={showSeasonality}>
          <label className="field season-search-field">
            <span className="field-label">Where do you want to go?</span>
            <span className="field-control"><span className="field-icon">⌕</span><input aria-label="Search city or country" autoComplete="off" placeholder="Search a city or country" value={query} onChange={(event) => { setQuery(event.target.value); setSelectedPlace(null); setSeasonality(null); setError(""); }} /></span>
            {searchLoading ? <span className="field-hint">Searching destinations…</span> : null}
            {places.length ? <span className="place-options" role="listbox" aria-label="Matching destinations">{places.map((place) => <button className="place-option" type="button" role="option" key={place.id} onClick={() => { setSelectedPlace(place); setQuery(place.name); setPlaces([]); setSeasonality(null); }}><span><b>{place.name}</b><small>{place.detail}</small></span><span className="place-kind">{place.kind}</span></button>)}</span> : null}
            {query.trim().length >= 2 && !searchLoading && !places.length && !selectedPlace && !error ? <span className="field-hint">No matches yet. Try a city name with its country.</span> : null}
          </label>
          <label className="field year-field"><span className="field-label">Public holiday year</span><span className="field-control"><select aria-label="Public holiday year" value={year} onChange={(event) => setYear(event.target.value)}>{yearOptions.map((value) => <option key={value} value={value}>{value}</option>)}</select></span></label>
          <button className="find-button" type="submit" disabled={!selectedPlace || loading}>{loading ? "Loading…" : "Explore the year"}<span>↗</span></button>
          <div className="panel-footnote"><span>✳</span> Climate uses the 2016–2025 historical record; holidays use the selected year.</div>
        </form>

        {error ? <p className="season-error" role="alert">{error}</p> : null}
        {selectedPlace ? <section className="season-flight-card" aria-label="Compare flights">
          <div><span className="fact-label">FLIGHTS TO {selectedPlace.country.toUpperCase()}</span><h2>{selectedPlace.name}</h2><p>Compare fares from {origin || "your preferred airport"} in {flightMonth} {year}.</p></div>
          <a className="find-button season-flight-link" href={googleFlightsUrl(origin, `${selectedPlace.name}, ${selectedPlace.country}`, `${flightMonth} ${year}`)} target="_blank" rel="noopener noreferrer">Open Google Flights <span>↗</span></a>
        </section> : null}
        {seasonality ? <section className="year-results" aria-live="polite">
          <div className="year-results-heading">
            <div><div className="eyebrow dark"><span className="eyebrow-line" /> YOUR YEAR IN {seasonality.destination.toUpperCase()}</div><h2>Find your <em>sweet spot.</em></h2></div>
            <p>Based on ten years of daily weather patterns. These are climate averages, not a forecast.</p>
          </div>
          <div className="best-month-callout"><span className="best-month-icon">✳</span><div><small>TOP WEATHER-FIT MONTHS</small><b>{seasonality.bestMonths.join(" · ")}</b><p>Ranked for comfortable daytime temperatures and lower rainfall.</p></div></div>
          <div className="season-month-grid">{seasonality.months.map((month) => <article key={month.month} className={`season-month-card${month.bestTime ? " is-best-month" : ""}${month.heavyRainRisk ? " is-rain-risk" : ""}`}>
            <div className="season-month-top"><h3>{month.monthName}</h3>{month.bestTime ? <span className="best-badge">Best time</span> : null}</div>
            <div className="month-temp">{month.averageLowC}° <span>→</span> {month.averageHighC}°C</div>
            <p className="month-expectations">{month.expectations}</p>
            <div className="month-stats"><span>{month.averageRainMm} mm rain</span><span>{month.wetDayPercent}% wet days</span></div>
            {month.holidays.length ? <p className="month-holiday">Dates to know: {month.holidays.map((holiday) => `${holiday.name} (${holiday.date.slice(8)})`).join(" · ")}</p> : null}
          </article>)}</div>
          <p className="season-source-note">Weather source: Open-Meteo Historical Weather API ({seasonality.weatherYears}). Holiday source: Nager.Date API v4 for {seasonality.holidayYear}.{selectedPlace?.kind === "country" ? ` Country climate is represented by ${selectedPlace.detail.replace("Country climate represented by ", "")}.` : ""}</p>
        </section> : null}
        {!seasonality && !loading ? <div className="season-guide-empty"><span>✳</span><h2>Pick a place to see its seasons.</h2><p>We’ll show the months that fit best, plus what weather and public holidays to expect across the rest of the year.</p></div> : null}
      </section>
      <footer><Link className="brand" href="/"><span className="brand-mark">e</span><span>elsewhere</span></Link><span>Go where the month takes you.</span><Link href={discoverUrl}>Browse recommendations ↗</Link></footer>
    </main>
  );
}
