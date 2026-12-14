"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type CityOption = {
  name: string;
  country: string;
  countryCode: string;
  latitude: number;
  longitude: number;
  kind: "city" | "country";
};

type Props = { cities: string[]; country: string; countryCode: string; month: string };

export default function CountryCityOptions({ cities, country, countryCode, month }: Props) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [showCount, setShowCount] = useState(24);
  const [loadingCity, setLoadingCity] = useState("");
  const [error, setError] = useState("");
  const filtered = useMemo(() => cities.filter((city) => city.toLocaleLowerCase().includes(query.toLocaleLowerCase())), [cities, query]);

  async function openCity(city: string) {
    setLoadingCity(city);
    setError("");
    try {
      const response = await fetch(`/api/places?q=${encodeURIComponent(`${city}, ${country}`)}`);
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "City search is unavailable.");
      const options = body.places as CityOption[];
      const matchingCountry = options.filter((place) => place.kind === "city" && place.countryCode.toUpperCase() === countryCode.toUpperCase());
      const normalize = (value: string) => value.toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
      const normalizedCity = normalize(city);
      const place = matchingCountry.find((option) => normalize(option.name) === normalizedCity)
        ?? matchingCountry.find((option) => normalize(option.name).includes(normalizedCity) || normalizedCity.includes(normalize(option.name)));
      if (!place) throw new Error(`We couldn't find coordinates for ${city}. Try it in the destination search.`);
      const params = new URLSearchParams({
        destination: place.name,
        country: place.country,
        countryCode: place.countryCode,
        latitude: String(place.latitude),
        longitude: String(place.longitude),
        month,
      });
      router.push(`/best-time?${params.toString()}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "City search is unavailable.");
      setLoadingCity("");
    }
  }

  return (
    <section className="country-city-section">
      <div className="country-city-heading">
        <div><div className="eyebrow dark"><span className="eyebrow-line" /> CHOOSE A CITY</div><h2>Where in <em>{country}?</em></h2></div>
        <label className="country-city-search"><span>⌕</span><input aria-label={`Search cities in ${country}`} placeholder="Filter cities" value={query} onChange={(event) => { setQuery(event.target.value); setShowCount(24); }} /></label>
      </div>
      {error ? <p className="season-error" role="alert">{error}</p> : null}
      {filtered.length ? <div className="country-city-grid">{filtered.slice(0, showCount).map((city) => <button key={city} type="button" className="country-city-option" disabled={Boolean(loadingCity)} onClick={() => void openCity(city)}><span><b>{city}</b><small>View seasons and typical weather</small></span><span>{loadingCity === city ? <i className="loading-spinner" aria-label="Loading" /> : "↗"}</span></button>)}</div> : <p className="country-city-empty">No city names match that search.</p>}
      {filtered.length > showCount ? <button className="find-button show-more-button" type="button" onClick={() => setShowCount((count) => count + 24)}>Show more cities</button> : null}
    </section>
  );
}
