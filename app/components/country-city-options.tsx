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

type KnownCity = { name: string; latitude: number; longitude: number };
type Props = { cities: string[]; featuredCities: string[]; knownCities?: KnownCity[]; country: string; countryCode: string; month: string; origin: string };

export default function CountryCityOptions({ cities, featuredCities, knownCities = [], country, countryCode, month, origin }: Props) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [showCount, setShowCount] = useState(24);
  const [loadingCity, setLoadingCity] = useState("");
  const [error, setError] = useState("");
  const filtered = useMemo(() => {
    if (query.trim().length < 2) return featuredCities;
    const normalize = (value: string) => value.toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+(shi|ku)$/i, "").replace(/[^a-z0-9]/g, "");
    const needle = normalize(query);
    const matches = [...featuredCities, ...cities].filter((city) => normalize(city).includes(needle));
    return [...new Map(matches.map((city) => [normalize(city), city])).values()].sort((a, b) => {
      const aName = normalize(a);
      const bName = normalize(b);
      const aRank = aName === needle ? 0 : aName.startsWith(needle) ? 1 : 2;
      const bRank = bName === needle ? 0 : bName.startsWith(needle) ? 1 : 2;
      return aRank - bRank || a.length - b.length || a.localeCompare(b);
    });
  }, [cities, featuredCities, query]);

  function openGuide(place: { name: string; country: string; countryCode: string; latitude: number; longitude: number }) {
    const params = new URLSearchParams({
      destination: place.name,
      country,
      countryCode: place.countryCode,
      latitude: String(place.latitude),
      longitude: String(place.longitude),
      month,
      from: origin,
    });
    router.push(`/best-time?${params.toString()}`);
  }

  async function openCity(city: string) {
    setLoadingCity(city);
    setError("");
    // Popular cities come with coordinates, so they skip the lookup.
    const known = knownCities.find((option) => option.name.toLocaleLowerCase() === city.toLocaleLowerCase());
    if (known) {
      openGuide({ ...known, country, countryCode });
      return;
    }
    try {
      const normalize = (value: string) => value.toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
      const normalizedCity = normalize(city);
      // Search by the city name first: the geocoder doesn't understand some country names
      // ("Fethiye, Türkiye" finds nothing). Results are filtered to this country either way.
      let place: CityOption | undefined;
      for (const search of [city, `${city}, ${country}`]) {
        const response = await fetch(`/api/places?q=${encodeURIComponent(search)}`);
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "City search is unavailable.");
        const matchingCountry = (body.places as CityOption[]).filter((option) => option.kind === "city" && option.countryCode.toUpperCase() === countryCode.toUpperCase());
        place = matchingCountry.find((option) => normalize(option.name) === normalizedCity)
          ?? matchingCountry.find((option) => normalize(option.name).includes(normalizedCity) || normalizedCity.includes(normalize(option.name)));
        if (place) break;
      }
      if (!place) throw new Error(`We couldn't find coordinates for ${city}. Try it in the destination search.`);
      openGuide(place);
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
