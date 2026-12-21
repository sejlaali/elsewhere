import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import CountryCityOptions from "../../components/country-city-options";
import DestinationPhoto from "../../components/destination-photo";
import { destinations } from "../../data/destinations";
import { getWorldRecommendations } from "../../lib/world-recommendations";
import { getCityNames, getPopularCities } from "../../lib/popular-cities";
import { parseTravelMonth } from "../../lib/travel-month";
import { ADVISORY_SOURCE_URL, getTravelAdvisories, type TravelAdvisory } from "../../lib/travel-signals";

type CountryRecord = {
  name?: { common?: string };
  cca2?: string;
  cca3?: string;
  region?: string;
  capital?: string[];
  latlng?: number[];
  flag?: string;
};

type CountryCitiesResponse = { error?: boolean; data?: string[] };
type PageProps = { params: Promise<{ code: string }>; searchParams: Promise<{ month?: string; from?: string }> };

async function getCountryDirectory() {
  const response = await fetch("https://raw.githubusercontent.com/mledoze/countries/master/countries.json", { next: { revalidate: 604800 } });
  return response.ok ? await response.json() as CountryRecord[] : null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { code } = await params;
  const countryName = (await getCountryDirectory().catch(() => null))
    ?.find((record) => record.cca2?.toUpperCase() === code.toUpperCase())?.name?.common;
  return {
    title: `${countryName ?? code.toUpperCase()} travel guide — Elsewhere`,
    description: countryName ? `Choose a city in ${countryName} and explore when to visit.` : "Choose a city and explore when to visit.",
  };
}

export default async function CountryPage({ params, searchParams }: PageProps) {
  const [{ code }, query] = await Promise.all([params, searchParams]);
  const countryCode = code.toUpperCase();
  const countryList = await getCountryDirectory();
  if (!countryList) notFound();
  const country = countryList.find((record) => record.cca2?.toUpperCase() === countryCode);
  const countryName = country?.name?.common;
  if (!country || !countryName) notFound();

  const month = query.month || "June 2027";
  const parsedMonth = parseTravelMonth(month);
  const [citiesResponse, recommendations, advisories] = await Promise.all([
    fetch("https://countriesnow.space/api/v0.1/countries/cities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ country: countryName }),
      next: { revalidate: 604800 },
    }).catch(() => null),
    parsedMonth ? getWorldRecommendations(parsedMonth.year, parsedMonth.month).catch(() => []) : Promise.resolve([]),
    getTravelAdvisories().catch(() => new Map<string, TravelAdvisory>()),
  ]);
  const advisory = country.cca3 ? advisories.get(country.cca3.toUpperCase()) : undefined;

  let cities: string[] = [];
  if (citiesResponse?.ok) {
    const result = await citiesResponse.json() as CountryCitiesResponse;
    if (!result.error && Array.isArray(result.data)) cities = result.data.filter((city) => typeof city === "string" && city.trim().length > 0);
  }
  const capital = country.capital?.[0] ?? countryName;
  const curatedCities = destinations.filter((place) => place.countryCode === countryCode).map((place) => place.name);
  // GeoNames covers countries the CountriesNow list misses, such as Türkiye under its new name.
  const cityOptions = [...new Set([...curatedCities, ...cities, ...getCityNames(countryCode)].map((city) => city.trim()))].sort((a, b) => {
    const aCurated = curatedCities.some((city) => city.toLocaleLowerCase() === a.toLocaleLowerCase());
    const bCurated = curatedCities.some((city) => city.toLocaleLowerCase() === b.toLocaleLowerCase());
    return Number(bCurated) - Number(aCurated) || a.localeCompare(b);
  });
  // Largest cities first, then the capital and any curated guides if they aren't already listed.
  const popularCities = getPopularCities(countryCode).map(({ name, latitude, longitude }) => ({ name, latitude, longitude }));
  const featuredCities = [...new Map([...popularCities.map((city) => city.name), capital, ...curatedCities]
    .map((city) => [city.toLocaleLowerCase(), city])).values()];
  const climate = recommendations.find((place) => place.countryCode === countryCode);
  const climateCity = climate?.representativeCity ?? capital;
  const latitude = climate?.latitude ?? country.latlng?.[0] ?? 0;
  const longitude = climate?.longitude ?? country.latlng?.[1] ?? 0;
  const discoverUrl = `/?${new URLSearchParams({ month })}#discover`;

  return (
    <main className="app-shell season-guide-shell">
      <header className="topbar">
        <Link className="brand" href="/"><span className="brand-mark">e</span><span>elsewhere</span></Link>
        <nav className="top-nav" aria-label="Main navigation"><Link href={discoverUrl}>Discover</Link><Link href="/best-time">Best time to visit</Link><Link href="/#how-it-works">How it works</Link></nav>
        <Link className="profile-button profile-link" href={discoverUrl} aria-label="Back to recommendations">↩</Link>
      </header>

      <section className="country-guide-hero">
        <DestinationPhoto city={climateCity} country={countryName} latitude={latitude} longitude={longitude} fallbackImage={climate?.image} />
        <div className="country-guide-shade" />
        <div className="country-guide-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> YOUR {month.toUpperCase()} COUNTRY GUIDE</div>
          <h1>{country.flag ?? "🌍"} {countryName}</h1>
          <p>Start with the country’s seasonal picture, then choose the city you want to explore. Weather can vary from region to region.</p>
          <div className="country-guide-meta">{country.region ?? "Worldwide"} <span>·</span> City and seasonal guide</div>
        </div>
      </section>

      <section className="country-guide-content">
        {advisory && advisory.level >= 3 ? <div className={`guide-advisory is-level-${advisory.level}`} role="note">
          <b>{advisory.level === 4 ? "US travel advisory: Level 4 — Do not travel" : "US travel advisory: Level 3 — Reconsider travel"}</b>
          {advisory.level === 4
            ? "The US State Department advises against all travel here, so it’s left out of Discover recommendations."
            : "The US State Department advises travelers to reconsider trips here, so it ranks lower in Discover."}{" "}
          Advice differs by nationality and region. <a href={advisory.url} target="_blank" rel="noopener noreferrer">Read the full advisory ↗</a> or check your own government’s guidance (<a href={ADVISORY_SOURCE_URL} target="_blank" rel="noopener noreferrer">all US advisories</a>).
        </div> : null}
        <div className="country-climate-callout">
          <span className="best-month-icon">☂</span>
          <div><small>COUNTRY WEATHER SNAPSHOT · {month.toUpperCase()}</small><b>{climate?.weatherAvailable ? `${climate.averageHighC != null ? `${climate.averageHighC}°C highs · ` : ""}${climate.averageRainMm} mm rain · ${climate.wetDayPercent}% wet days` : "Weather data temporarily unavailable"}</b><p>Climate represented by {climateCity}; use a city below for its own month-by-month guide.</p></div>
        </div>
        <CountryCityOptions cities={cityOptions} featuredCities={featuredCities} knownCities={popularCities} country={countryName} countryCode={countryCode} month={month} origin={query.from ?? ""} />
        <p className="season-source-note">Country weather is based on daytime highs and rainfall at the capital or representative location for the selected month. City guides use historical local climate records. Country and city directory: CountriesNow API. Popular cities: <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">GeoNames</a> (CC BY 4.0).</p>
      </section>
      <footer><Link className="brand" href="/"><span className="brand-mark">e</span><span>elsewhere</span></Link><span>Go where the month takes you.</span><Link href={discoverUrl}>Browse countries ↗</Link></footer>
    </main>
  );
}
