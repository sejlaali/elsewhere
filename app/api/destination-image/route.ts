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
    if (/\\.(svg|gif)$/.test(filename)) return false;
    return !/(^|[_\\s-])(flag|map|locator|location|outline|coat[_\\s-]?of[_\\s-]?arms|emblem|seal|logo|blank|position)([_\\s.-]|$)/.test(filename);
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
    return NextResponse.json({ image: null, source: null }, { status: 400 });
  }

  try {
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
    }, { headers: { "Cache-Control": "public, s-maxage=2592000, stale-while-revalidate=604800" } });
  } catch {
    return NextResponse.json({ image: null, source: null }, { headers: { "Cache-Control": "public, s-maxage=86400" } });
  }
}
