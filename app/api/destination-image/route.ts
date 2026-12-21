import { NextRequest, NextResponse } from "next/server";

type Summary = {
  type?: string;
  thumbnail?: { source?: string };
  originalimage?: { source?: string };
  content_urls?: { desktop?: { page?: string } };
  coordinates?: { lat?: number; lon?: number };
};

function isSceneryImage(url: string | undefined) {
  if (!url) return false;
  try {
    const filename = decodeURIComponent(new URL(url).pathname.split("/").pop() ?? "").toLowerCase();
    if (/\.(svg|gif)$/.test(filename)) return false;
    return !/(^|[_\s-])(flag|map|locator|location|outline|coat[_\s-]?of[_\s-]?arms|emblem|seal|logo|blank|position)([_\s.-]|$)/.test(filename);
  } catch {
    return false;
  }
}

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

type UnsplashPhoto = {
  alt_description?: string | null;
  description?: string | null;
  urls?: { raw?: string };
  links?: { html?: string };
  user?: { name?: string; links?: { html?: string } };
};

type PhotoCredit = { name: string; profileUrl: string; unsplashUrl: string; provider: "Unsplash" };

type PhotoResult = { image: string | null; source: string | null; credit: PhotoCredit | null };

type UnsplashLookup =
  | { status: "found"; photo: PhotoResult }
  | { status: "none" }
  | { status: "unavailable" };

// Unsplash API guidelines:
// - Hotlink the image URLs the API returns (urls.raw + supported params; keep its ixid).
// - Credit the photographer and Unsplash, linking both with utm_source=<app name>&utm_medium=referral.
// - Keep the Access Key server-side and don't hammer the API.
// Plain display isn't a "download", so links.download_location is not triggered.
const UNSPLASH_APP_NAME = (process.env.UNSPLASH_APP_NAME?.trim() || "elsewhere").toLowerCase().replace(/[^a-z0-9_-]+/g, "_");
const UNSPLASH_UTM = `utm_source=${encodeURIComponent(UNSPLASH_APP_NAME)}&utm_medium=referral`;
const UNSPLASH_CACHE_SECONDS = 86400;
const RATE_LIMIT_BACKOFF_MS = 10 * 60 * 1000;
let unsplashPausedUntil = 0;

function withUtm(url: string) {
  return `${url}${url.includes("?") ? "&" : "?"}${UNSPLASH_UTM}`;
}

function isUnsplashScenery(photo: UnsplashPhoto) {
  const text = `${photo.alt_description ?? ""} ${photo.description ?? ""}`.toLowerCase();
  return !/\b(flag|map|logo|emblem|coat of arms|passport|currency|banknote)s?\b/.test(text);
}

function sizedUnsplashUrl(raw: string) {
  const url = new URL(raw);
  url.searchParams.set("auto", "format");
  url.searchParams.set("fit", "crop");
  url.searchParams.set("w", "1400");
  url.searchParams.set("q", "80");
  return url.toString();
}

async function getUnsplashPhoto(country: string): Promise<UnsplashLookup | null> {
  const accessKey = process.env.UNSPLASH_ACCESS_KEY?.trim();
  if (!accessKey) return null;
  if (Date.now() < unsplashPausedUntil) return { status: "unavailable" };
  const params = new URLSearchParams({
    query: `${country} landscape`,
    orientation: "landscape",
    content_filter: "high",
    per_page: "10",
  });
  let response: Response;
  try {
    response = await fetch(`https://api.unsplash.com/search/photos?${params}`, {
      headers: { Authorization: `Client-ID ${accessKey}`, "Accept-Version": "v1" },
      next: { revalidate: UNSPLASH_CACHE_SECONDS },
    });
  } catch {
    return { status: "unavailable" };
  }
  const remaining = Number(response.headers.get("x-ratelimit-remaining"));
  if (response.status === 403 || response.status === 429 || (Number.isFinite(remaining) && remaining <= 0)) {
    unsplashPausedUntil = Date.now() + RATE_LIMIT_BACKOFF_MS;
  }
  if (!response.ok) return { status: "unavailable" };
  const data = await response.json() as { results?: UnsplashPhoto[] };
  const photo = data.results?.find((result) => result.urls?.raw && result.user?.name && isUnsplashScenery(result));
  if (!photo?.urls?.raw || !photo.user?.name) return { status: "none" };
  return {
    status: "found",
    photo: {
      image: sizedUnsplashUrl(photo.urls.raw),
      source: withUtm(photo.links?.html ?? "https://unsplash.com/"),
      credit: {
        name: photo.user.name,
        profileUrl: withUtm(photo.user.links?.html ?? "https://unsplash.com/"),
        unsplashUrl: withUtm("https://unsplash.com/"),
        provider: "Unsplash",
      },
    },
  };
}

async function getSummary(title: string): Promise<Summary | null> {
  const response = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`, {
    headers: { "User-Agent": "ElsewhereTravelFinder/1.0 (destination photo lookup)" },
    next: { revalidate: 2592000 },
  });
  if (!response.ok) return null;
  return await response.json() as Summary;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const city = searchParams.get("city")?.trim();
  const country = searchParams.get("country")?.trim();
  const lat = Number(searchParams.get("lat"));
  const lon = Number(searchParams.get("lon"));
  if (!city || !country || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return NextResponse.json({ image: null, source: null, credit: null }, { status: 400 });
  }

  try {
    const unsplash = await getUnsplashPhoto(country);
    if (unsplash?.status === "found") {
      return NextResponse.json(unsplash.photo, { headers: { "Cache-Control": `public, s-maxage=${UNSPLASH_CACHE_SECONDS}, stale-while-revalidate=3600` } });
    }
    // If Unsplash was only temporarily unavailable (e.g. rate limited), don't let the fallback stick for a month.
    const fallbackCache = unsplash?.status === "unavailable"
      ? "public, s-maxage=600"
      : "public, s-maxage=2592000, stale-while-revalidate=604800";

    const countrySummary = await getSummary(country);
    const matchingCountry = countrySummary?.type === "standard" && isSceneryImage(countrySummary.thumbnail?.source)
      ? countrySummary
      : null;
    const citySummary = matchingCountry ? null : await getSummary(city);
    const cityIsNearDestination = citySummary?.coordinates
      ? distanceKm(lat, lon, citySummary.coordinates.lat ?? lat, citySummary.coordinates.lon ?? lon) < 500
      : true;
    const matchingCity = citySummary?.type === "standard" && isSceneryImage(citySummary.thumbnail?.source) && cityIsNearDestination
      ? citySummary
      : null;
    const summary = matchingCountry ?? matchingCity;
    return NextResponse.json({
      image: summary?.thumbnail?.source ?? null,
      source: summary?.content_urls?.desktop?.page ?? null,
      credit: null,
    } satisfies PhotoResult, { headers: { "Cache-Control": fallbackCache } });
  } catch {
    return NextResponse.json({ image: null, source: null, credit: null }, { headers: { "Cache-Control": "public, s-maxage=86400" } });
  }
}
