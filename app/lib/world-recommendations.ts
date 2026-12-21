import { destinations, type Destination } from "../data/destinations";
import { getGatewayCity } from "./popular-cities";
import { getAnnualVisitors, getTravelAdvisories, type AdvisoryLevel, type TravelAdvisory } from "./travel-signals";

type CountryRecord = {
  name?: { common?: string };
  cca2?: string;
  cca3?: string;
  region?: string;
  capital?: string[];
  latlng?: number[];
  flag?: string;
};

type CapitalFeature = {
  id?: string;
  properties?: { country?: string; city?: string; iso2?: string };
  geometry?: { coordinates?: number[] };
};

type WeatherPoint = {
  daily?: {
    time?: string[];
    temperature_2m_max?: Array<number | null>;
    temperature_2m_min?: Array<number | null>;
    precipitation_sum?: Array<number | null>;
  };
};

export type WorldRecommendation = {
  slug: string;
  name: string;
  country: string;
  representativeCity: string;
  /** Biggest city, used as the flight destination (Istanbul rather than Ankara). */
  gatewayCity: string;
  countryCode: string;
  region: string;
  flag: string;
  latitude: number;
  longitude: number;
  image: string;
  weather: string;
  rain: string;
  airfare?: number;
  stay?: number;
  stayEstimated?: boolean;
  score: number;
  note: string;
  tag: string;
  days: string;
  overview: string;
  highlights: string[];
  localNotes: string[];
  bestFor: string[];
  averageHighC: number | null;
  averageLowC: number | null;
  averageRainMm: number;
  wetDayPercent: number;
  heavyRainRisk: boolean;
  weatherScore: number;
  rainSummary: string;
  weatherAvailable: boolean;
  /** US State Department level, 1 (normal precautions) to 4 (do not travel). */
  advisoryLevel?: AdvisoryLevel;
  advisoryUrl?: string;
  /** International tourist arrivals in a recent pre-pandemic year. */
  annualVisitors?: number;
};

const IMAGE_BY_REGION: Record<string, string> = {
  Europe: "photo-1467269204594-9661b134dd2b",
  Asia: "photo-1493976040374-85c8e12f0c0e",
  Americas: "photo-1518638150340-f706e86654de",
  Africa: "photo-1516026672322-bc52d61a55d5",
  Oceania: "photo-1507699622108-4be3abd695ad",
};

// Estimated mid-range nightly stay, from the World Bank's household price level index
// (US = 100). Hotel rates vary less between countries than everyday prices, so the
// index is softened with an exponent instead of applied linearly. A rough planning
// signal, not hotel data.
const US_MIDRANGE_NIGHTLY_USD = 150;
const PRICE_LEVEL_EXPONENT = 0.6;
const OLDEST_PRICE_LEVEL_YEAR = 2018;

type PriceLevelRow = { countryiso3code?: string; date?: string; value?: number | null };

async function getPriceLevels(): Promise<Map<string, number>> {
  const url = "https://api.worldbank.org/v2/country/all/indicator/PA.NUS.PRVT.PLI?format=json&per_page=20000&mrnev=1";
  const response = await fetch(url, { next: { revalidate: 2592000 } });
  if (!response.ok) return new Map();
  const body = await response.json() as [unknown, PriceLevelRow[] | null] | unknown[];
  const rows = Array.isArray(body) && Array.isArray(body[1]) ? body[1] as PriceLevelRow[] : [];
  return new Map(rows
    .filter((row) => row.countryiso3code && typeof row.value === "number" && row.value > 0 && Number(row.date) >= OLDEST_PRICE_LEVEL_YEAR)
    .map((row) => [row.countryiso3code!.toUpperCase(), row.value as number]));
}

export function estimateNightlyStay(priceLevel: number | undefined) {
  if (!priceLevel) return undefined;
  const nightly = US_MIDRANGE_NIGHTLY_USD * (priceLevel / 100) ** PRICE_LEVEL_EXPONENT;
  return Math.max(20, Math.round(nightly / 5) * 5);
}

function appRegion(region: string | undefined) {
  if (region === "Americas") return "Americas";
  if (region === "Asia" || region === "Europe" || region === "Africa" || region === "Oceania") return region;
  return "Anywhere";
}

function toWorldPlace(country: CountryRecord, capitalFeature?: CapitalFeature) {
  const name = country.name?.common?.trim();
  const countryCode = country.cca2?.toUpperCase();
  const capital = capitalFeature?.properties?.city?.trim() || country.capital?.[0]?.trim();
  const capitalCoordinates = capitalFeature?.geometry?.coordinates;
  const coordinates = capitalCoordinates && capitalCoordinates.length >= 2
    ? [capitalCoordinates[1], capitalCoordinates[0]]
    : country.latlng;
  if (!name || !countryCode || !coordinates || coordinates.length < 2) return null;
  // Antarctica and the sub-Antarctic islands have no regular tourism or commercial flights.
  if (country.region === "Antarctic") return null;
  const [latitude, longitude] = coordinates;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const region = appRegion(country.region);
  const seed = destinations.find((place) =>
    place.countryCode === countryCode && place.name.toLocaleLowerCase() === (capital ?? "").toLocaleLowerCase(),
  );
  return {
    slug: `country-${countryCode.toLowerCase()}`,
    name,
    country: name,
    representativeCity: capital || name,
    gatewayCity: getGatewayCity(countryCode) ?? capital ?? name,
    countryCode,
    countryCode3: country.cca3?.toUpperCase(),
    region,
    flag: country.flag ?? "🌍",
    latitude,
    longitude,
    image: seed?.image ?? IMAGE_BY_REGION[region] ?? IMAGE_BY_REGION.Europe,
    weather: seed?.weather ?? "",
    rain: seed?.rain ?? "",
    score: seed?.score ?? 0,
    note: "Country weather is represented by its capital; conditions vary by region.",
    tag: "Country guide",
    days: seed?.days ?? "7 days",
    overview: seed?.overview ?? `Explore ${capital ? `${capital}, the capital of ` : ""}${name}. This guide uses historical climate patterns to help you choose when to visit.`,
    highlights: seed?.highlights ?? [`Explore ${capital || name}`, "Check local events and opening days", "Compare routes and nearby stays"],
    localNotes: seed?.localNotes ?? ["Climate information is based on the capital or representative country location.", "Check local guidance and transport before booking."],
    bestFor: seed?.bestFor ?? ["Culture", "Food", "City exploring"],
    _hasSamplePrices: Boolean(seed),
  };
}

function average(values: Array<number | null | undefined>) {
  const numbers = values.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  return numbers.length ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length : null;
}

function monthlyMetrics(point: WeatherPoint, month: number) {
  const daily = point.daily;
  const dates = daily?.time ?? [];
  const precipitation = daily?.precipitation_sum ?? [];
  const selected = dates.map((date, index) => ({ date, index })).filter(({ date }) => date.slice(5, 7) === String(month).padStart(2, "0"));
  const averageRainMm = selected.reduce((sum, { index }) => sum + (precipitation[index] ?? 0), 0);
  const wetDayPercent = selected.length ? Math.round(selected.filter(({ index }) => (precipitation[index] ?? 0) >= 5).length / selected.length * 100) : 0;
  const heavyRainRisk = averageRainMm >= 180 || wetDayPercent >= 45;
  const averageHighC = average(selected.map(({ index }) => daily?.temperature_2m_max?.[index]));
  const averageLowC = average(selected.map(({ index }) => daily?.temperature_2m_min?.[index]));
  // Same comfort curve as the best-time guide: daytime highs of 20–30°C score best.
  const temperatureScore = averageHighC === null
    ? 50
    : averageHighC < 20
      ? Math.max(0, 100 - (20 - averageHighC) * 5)
      : averageHighC > 30
        ? Math.max(0, 100 - (averageHighC - 30) * 6)
        : 100;
  const rainScore = 100 - Math.min(90, wetDayPercent * 0.9 + averageRainMm / 5);
  const weatherScore = Math.max(0, Math.round(temperatureScore * 0.6 + rainScore * 0.4 - (heavyRainRisk ? 12 : 0)));
  return {
    averageHighC: averageHighC === null ? null : Math.round(averageHighC),
    averageLowC: averageLowC === null ? null : Math.round(averageLowC),
    averageRainMm: Math.round(averageRainMm),
    wetDayPercent,
    heavyRainRisk,
    weatherScore,
    rainSummary: heavyRainRisk ? "High-rainfall signal" : wetDayPercent >= 25 ? "Rainy days in 2025" : "Lower rainfall in 2025",
  };
}

export async function getWorldRecommendations(year: number, month: number): Promise<WorldRecommendation[]> {
  const [countriesResponse, capitalsResponse, priceLevels, advisories, visitors] = await Promise.all([
    fetch("https://raw.githubusercontent.com/mledoze/countries/master/countries.json", { next: { revalidate: 604800 } }),
    fetch("https://raw.githubusercontent.com/Stefie/geojson-world/master/capitals.geojson", { next: { revalidate: 604800 } }),
    getPriceLevels().catch(() => new Map<string, number>()),
    getTravelAdvisories().catch(() => new Map<string, TravelAdvisory>()),
    getAnnualVisitors().catch(() => new Map<string, number>()),
  ]);
  if (!countriesResponse.ok) throw new Error(`Country directory returned ${countriesResponse.status}`);
  if (!capitalsResponse.ok) throw new Error(`Capital directory returned ${capitalsResponse.status}`);
  const countries = await countriesResponse.json() as CountryRecord[];
  const capitalGeoJSON = await capitalsResponse.json() as { features?: CapitalFeature[] };
  const capitalsByCode = new Map((capitalGeoJSON.features ?? []).map((feature) => [feature.properties?.iso2?.toUpperCase(), feature]));
  const places = countries.map((country) => toWorldPlace(country, capitalsByCode.get(country.cca2?.toUpperCase() ?? "")))
    .filter((place): place is NonNullable<typeof place> => Boolean(place));
  if (!places.length) throw new Error("The country directory returned no usable locations.");

  // A single previous-year monthly rainfall pass covers the full country list while staying within the free API's daily quota.
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const weatherYear = Math.min(year - 1, 2025);
  const weatherUrl = new URL(process.env.OPEN_METEO_API_KEY
    ? "https://customer-archive-api.open-meteo.com/v1/archive"
    : "https://archive-api.open-meteo.com/v1/archive");
  const datePrefix = `${weatherYear}-${String(month).padStart(2, "0")}`;
  weatherUrl.search = new URLSearchParams({
    latitude: places.map((place) => place.latitude).join(","),
    longitude: places.map((place) => place.longitude).join(","),
    start_date: `${datePrefix}-01`,
    end_date: `${datePrefix}-${daysInMonth}`,
    daily: "temperature_2m_max,temperature_2m_min,precipitation_sum",
    timezone: "UTC",
    ...(process.env.OPEN_METEO_API_KEY ? { apikey: process.env.OPEN_METEO_API_KEY } : {}),
  }).toString();
  const weatherResponse = await fetch(weatherUrl, { next: { revalidate: 2592000 } });
  const weatherAvailable = weatherResponse.ok;
  const rawWeather = weatherAvailable ? await weatherResponse.json() as WeatherPoint | WeatherPoint[] : [];
  const weatherPoints = Array.isArray(rawWeather) ? rawWeather : [rawWeather];

  const recommendations = places.map((place, index) => {
    const metrics = weatherAvailable
      ? monthlyMetrics(weatherPoints[index] ?? {}, month)
      : {
          averageHighC: null,
          averageLowC: null,
          averageRainMm: 0,
          wetDayPercent: 0,
          heavyRainRisk: false,
          weatherScore: 0,
          rainSummary: "Rainfall data temporarily unavailable",
        };
    const matchedSeed = destinations.find((seed) =>
      seed.countryCode === place.countryCode && seed.name.toLocaleLowerCase() === place.representativeCity.toLocaleLowerCase(),
    );
    return {
      ...place,
      ...(matchedSeed ? { airfare: matchedSeed.airfare } : {}),
      ...(() => {
        const stay = estimateNightlyStay(place.countryCode3 ? priceLevels.get(place.countryCode3) : undefined);
        return stay ? { stay, stayEstimated: true } : {};
      })(),
      ...(() => {
        const advisory = place.countryCode3 ? advisories.get(place.countryCode3) : undefined;
        return advisory ? { advisoryLevel: advisory.level, advisoryUrl: advisory.url } : {};
      })(),
      ...(() => {
        const count = place.countryCode3 ? visitors.get(place.countryCode3) : undefined;
        return count ? { annualVisitors: count } : {};
      })(),
      weather: metrics.averageHighC === null ? "" : `${metrics.averageLowC}–${metrics.averageHighC}°C`,
      rain: metrics.rainSummary,
      ...metrics,
      score: metrics.weatherScore,
      weatherAvailable,
    } as WorldRecommendation;
  });

  return recommendations.sort((a, b) => b.weatherScore - a.weatherScore || a.country.localeCompare(b.country));
}

