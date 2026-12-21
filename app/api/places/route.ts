import { NextRequest, NextResponse } from "next/server";

type GeocodingPlace = {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  country_code?: string;
  admin1?: string;
  population?: number;
};

// The geocoder leaves the country name out for some territories (Aruba, Curaçao…),
// so fall back to the standard English name for the ISO country code.
const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
function countryNameFor(place: GeocodingPlace) {
  if (place.country) return place.country;
  const code = place.country_code?.toUpperCase();
  if (!code || !/^[A-Z]{2}$/.test(code)) return "";
  try {
    return regionNames.of(code) ?? "";
  } catch {
    return "";
  }
}

type CountryLookup = { error?: boolean; data?: { name?: string; capital?: string; iso2?: string } };

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (query.length < 2 || query.length > 80) {
    return NextResponse.json({ error: "Enter at least two characters." }, { status: 400 });
  }

  const geocodeUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
  geocodeUrl.search = new URLSearchParams({ name: query, count: "10", language: "en", format: "json" }).toString();

  try {
    const countryUrl = new URL("https://countriesnow.space/api/v0.1/countries/capital/q");
    countryUrl.searchParams.set("country", query);
    const [geocodeResponse, countryResponse] = await Promise.all([
      fetch(geocodeUrl, { next: { revalidate: 86400 } }),
      fetch(countryUrl, { next: { revalidate: 86400 } }).catch(() => null),
    ]);
    if (!geocodeResponse.ok) throw new Error(`Geocoding returned ${geocodeResponse.status}`);

    const geocodeData = await geocodeResponse.json() as { results?: GeocodingPlace[] };
    const places = (geocodeData.results ?? []).map((place) => ({
      id: `city-${place.id}`,
      name: place.name,
      detail: [place.admin1, countryNameFor(place)].filter(Boolean).join(", "),
      country: countryNameFor(place),
      countryCode: place.country_code ?? "",
      latitude: place.latitude,
      longitude: place.longitude,
      kind: "city" as const,
    }));

    let country: ReturnType<typeof normalizeCountry> | null = null;
    if (countryResponse?.ok) {
      const lookup = await countryResponse.json() as CountryLookup;
      const countryName = lookup.data?.name;
      const capital = lookup.data?.capital;
      const countryCode = lookup.data?.iso2?.toUpperCase();
      if (!lookup.error && countryName && capital && countryCode && /^[A-Z]{2}$/.test(countryCode)
        && countryName.toLocaleLowerCase() === query.toLocaleLowerCase()) {
        const capitalUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
        capitalUrl.search = new URLSearchParams({ name: `${capital}, ${countryName}`, count: "1", language: "en", format: "json" }).toString();
        const capitalResponse = await fetch(capitalUrl, { next: { revalidate: 86400 } });
        if (capitalResponse.ok) {
          const capitalData = await capitalResponse.json() as { results?: GeocodingPlace[] };
          const place = capitalData.results?.[0];
          if (place) country = normalizeCountry(countryName, capital, countryCode, place.latitude, place.longitude);
        }
      }
    }

    return NextResponse.json({ places: country ? [country, ...places] : places });
  } catch (error) {
    console.error("Destination search failed", error);
    return NextResponse.json({ error: "Location search is temporarily unavailable." }, { status: 502 });
  }
}

function normalizeCountry(name: string, capital: string, countryCode: string, latitude: number, longitude: number) {
  return {
    id: `country-${countryCode}`,
    name,
    detail: capital ? `Country climate represented by ${capital}` : "Country-level climate point",
    country: name,
    countryCode,
    latitude,
    longitude,
    kind: "country" as const,
  };
}
