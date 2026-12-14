import { destinations, type Destination } from "../data/destinations";

type CountryRecord = {
  name?: { common?: string };
  cca2?: string;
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
  score: number;
  note: string;
  tag: string;
  days: string;
  overview: string;
  highlights: string[];
  localNotes: string[];
  bestFor: string[];
  averageHighC: number;
  averageLowC: number;
  averageRainMm: number;
  wetDayPercent: number;
  heavyRainRisk: boolean;
  weatherScore: number;
  rainSummary: string;
  weatherAvailable: boolean;
};

const IMAGE_BY_REGION: Record<string, string> = {
  Europe: "photo-1467269204594-9661b134dd2b",
  Asia: "photo-1493976040374-85c8e12f0c0e",
  Americas: "photo-1518638150340-f706e86654de",
  Africa: "photo-1516026672322-bc52d61a55d5",
  Oceania: "photo-1507699622108-4be3abd695ad",
};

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
  const [latitude, longitude] = coordinates;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const region = appRegion(country.region);
  const seed = destinations.find((place) =>
    place.countryCode === countryCode && place.name.toLocaleLowerCase() === (capital ?? "").toLocaleLowerCase(),
  );
  return {
    ...(seed ?? {}),
    slug: seed?.slug ?? `country-${countryCode.toLowerCase()}`,
    name: capital || name,
    country: name,
    countryCode,
    region,
    flag: country.flag ?? "🌍",
    latitude,
    longitude,
    image: seed?.image ?? IMAGE_BY_REGION[region] ?? IMAGE_BY_REGION.Europe,
    weather: seed?.weather ?? "",
    rain: seed?.rain ?? "",
    score: seed?.score ?? 0,
    note: seed?.note ?? `A seasonal climate profile for ${capital ? `${capital}, ` : ""}${name}.`,
    tag: seed?.tag ?? "Country capital",
    days: seed?.days ?? "7 days",
    overview: seed?.overview ?? `Explore ${capital ? `${capital}, the capital of ` : ""}${name}. This guide uses historical climate patterns to help you choose when to visit.`,
    highlights: seed?.highlights ?? [`Explore ${capital || name}`, "Check local events and opening days", "Compare routes and nearby stays"],
    localNotes: seed?.localNotes ?? ["Climate information is based on the capital or representative country location.", "Check local guidance and transport before booking."],
    bestFor: seed?.bestFor ?? ["Culture", "Food", "City exploring"],
    _hasSamplePrices: Boolean(seed),
  };
}

function monthlyMetrics(point: WeatherPoint, month: number) {
  const daily = point.daily;
  const dates = daily?.time ?? [];
  const precipitation = daily?.precipitation_sum ?? [];
  const selected = dates.map((date, index) => ({ date, index })).filter(({ date }) => date.slice(5, 7) === String(month).padStart(2, "0"));
  const averageRainMm = selected.reduce((sum, { index }) => sum + (precipitation[index] ?? 0), 0);
  const wetDayPercent = selected.length ? Math.round(selected.filter(({ index }) => (precipitation[index] ?? 0) >= 5).length / selected.length * 100) : 0;
  const heavyRainRisk = averageRainMm >= 180 || wetDayPercent >= 45;
  const weatherScore = Math.max(0, Math.round(100 - Math.min(90, wetDayPercent * 0.9 + averageRainMm / 5) - (heavyRainRisk ? 12 : 0)));
  return {
    averageHighC: 0,
    averageLowC: 0,
    averageRainMm: Math.round(averageRainMm),
    wetDayPercent,
    heavyRainRisk,
    weatherScore,
    rainSummary: heavyRainRisk ? "High-rainfall signal" : wetDayPercent >= 25 ? "Rainy days in 2025" : "Lower rainfall in 2025",
  };
}

export async function getWorldRecommendations(year: number, month: number): Promise<WorldRecommendation[]> {
  const [countriesResponse, capitalsResponse] = await Promise.all([
    fetch("https://raw.githubusercontent.com/mledoze/countries/master/countries.json", { next: { revalidate: 604800 } }),
    fetch("https://raw.githubusercontent.com/Stefie/geojson-world/master/capitals.geojson", { next: { revalidate: 604800 } }),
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
    daily: "precipitation_sum",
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
          averageHighC: 0,
          averageLowC: 0,
          averageRainMm: 0,
          wetDayPercent: 0,
          heavyRainRisk: false,
          weatherScore: 0,
          rainSummary: "Rainfall data temporarily unavailable",
        };
    const matchedSeed = destinations.find((seed) => seed.slug === place.slug);
    return {
      ...place,
      ...(matchedSeed ? { airfare: matchedSeed.airfare, stay: matchedSeed.stay } : {}),
      weather: `${metrics.averageLowC}–${metrics.averageHighC}°C`,
      rain: metrics.rainSummary,
      ...metrics,
      score: metrics.weatherScore,
      weatherAvailable,
    } as WorldRecommendation;
  });

  // Retain curated non-capital destinations such as Kyoto in addition to every country's capital.
  const seedSlugs = new Set(recommendations.map((place) => place.slug));
  const customSeeds = destinations.filter((place) => !seedSlugs.has(place.slug));
  if (customSeeds.length && weatherAvailable) {
    const { getSeasonalRecommendations } = await import("./seasonal-data");
    const seedSeasons = await getSeasonalRecommendations(year, month);
    for (const place of customSeeds) {
      const season = seedSeasons.find((item) => item.slug === place.slug);
      if (!season) continue;
      recommendations.push({
        ...place,
        weather: `${season.averageLowC}–${season.averageHighC}°C`,
        rain: season.rainSummary,
        averageHighC: season.averageHighC,
        averageLowC: season.averageLowC,
        averageRainMm: season.averageRainMm,
        wetDayPercent: season.wetDayPercent,
        heavyRainRisk: season.heavyRainRisk,
        weatherScore: season.weatherScore,
        rainSummary: season.rainSummary,
        weatherAvailable,
      });
    }
  } else if (customSeeds.length) {
    for (const place of customSeeds) {
      recommendations.push({
        ...place,
        averageHighC: 0,
        averageLowC: 0,
        averageRainMm: 0,
        wetDayPercent: 0,
        heavyRainRisk: false,
        weatherScore: 0,
        rainSummary: "Rainfall data temporarily unavailable",
        weatherAvailable: false,
      });
    }
  }
  return recommendations.sort((a, b) => b.weatherScore - a.weatherScore || a.name.localeCompare(b.name));
}

