import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import CountryCityOptions from "../../components/country-city-options";
import DestinationPhoto from "../../components/destination-photo";
import { destinations } from "../../data/destinations";
import { getWorldRecommendations } from "../../lib/world-recommendations";
import { parseTravelMonth } from "../../lib/travel-month";

type CountryRecord = {
  name?: { common?: string };
  cca2?: string;
  region?: string;
  capital?: string[];
  latlng?: number[];
  flag?: string;
};

type CountryCitiesResponse = { error?: boolean; data?: string[] };
type PageProps = { params: Promise<{ code: string }>; searchParams: Promise<{ month?: string; from?: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { code } = await params;
  return { title: `${code.toUpperCase()} country guide — Elsewhere`, description: "Choose a city and explore when to visit." };
}

export default async function CountryPage({ params, searchParams }: PageProps) {
  const [{ code }, query] = await Promise.all([params, searchParams]);
  const countryCode = code.toUpperCase();
  const directoryResponse = await fetch("https://raw.githubusercontent.com/mledoze/countries/master/countries.json", { next: { revalidate: 604800 } });
  if (!directoryResponse.ok) notFound();
  const countryList = await directoryResponse.json() as CountryRecord[];
  const country = countryList.find((record) => record.cca2?.toUpperCase() === countryCode);
  const countryName = country?.name?.common;
  if (!country || !countryName) notFound();

  const month = query.month || "June 2027";
  const parsedMonth = parseTravelMonth(month);
  const [citiesResponse, recommendations] = await Promise.all([
    fetch("https://countriesnow.space/api/v0.1/countries/cities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ country: countryName }),
      next: { revalidate: 604800 },
    }).catch(() => null),
    parsedMonth ? getWorldRecommendations(parsedMonth.year, parsedMonth.month).catch(() => []) : Promise.resolve([]),
  ]);

  let cities: string[] = [];
  if (citiesResponse?.ok) {
    const result = await citiesResponse.json() as CountryCitiesResponse;
    if (!result.error && Array.isArray(result.data)) cities = result.data.filter((city) => typeof city === "string" && city.trim().length > 0);
  }
  const capital = country.capital?.[0] ?? countryName;
  const curatedCities = destinations.filter((place) => place.countryCode === countryCode).map((place) => place.name);
  const cityOptions = [...new Set([...curatedCities, ...cities].map((city) => city.trim()))].sort((a, b) => {
    const aCurated = curatedCities.some((city) => city.toLocaleLowerCase() === a.toLocaleLowerCase());
    const bCurated = curatedCities.some((city) => city.toLocaleLowerCase() === b.toLocaleLowerCase());
    return Number(bCurated) - Number(aCurated) || a.localeCompare(b);
  });
  const climate = recommendations.find((place) => place.countryCode === countryCode);
  const climateCity = climate?.representativeCity ?? capital;
  const latitude = climate?.latitude ?? country.latlng?.[0] ?? 0;
  const longitude = climate?.longitude ?? country.latlng?.[1] ?? 0;

  return (
    <main className="app-shell season-guide-shell">
      <header className="topbar">
        <Link className="brand" href="/"><span className="brand-mark">e</span><span>elsewhere</span></Link>
        <nav className="top-nav" aria-label="Main navigation"><Link href="/#discover">Discover</Link><Link href="/best-time">Best time to visit</Link><Link href="/#how-it-works">How it works</Link></nav>
        <Link className="profile-button profile-link" href="/#discover" aria-label="Back to recommendations">↩</Link>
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
        <div className="country-climate-callout">
          <span className="best-month-icon">☂</span>
          <div><small>COUNTRY WEATHER SNAPSHOT · {month.toUpperCase()}</small><b>{climate?.weatherAvailable ? `${climate.averageRainMm} mm rain · ${climate.wetDayPercent}% wet days` : "Rainfall data temporarily unavailable"}</b><p>Climate represented by {climateCity}; use a city below for its own month-by-month guide.</p></div>
        </div>
        <CountryCityOptions cities={cityOptions} featuredCities={[...new Set([capital, ...curatedCities])]} country={countryName} countryCode={countryCode} month={month} origin={query.from ?? ""} />
        <p className="season-source-note">Country weather is based on rainfall at the capital or representative location for the selected month. City guides use historical local climate records. Country and city directory: CountriesNow API.</p>
      </section>
      <footer><Link className="brand" href="/"><span className="brand-mark">e</span><span>elsewhere</span></Link><span>Go where the month takes you.</span><Link href="/#discover">Browse countries ↗</Link></footer>
    </main>
  );
}
