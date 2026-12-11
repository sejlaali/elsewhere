import { NextRequest, NextResponse } from "next/server";
import { getSeasonalRecommendations } from "../../lib/seasonal-data";

export async function GET(request: NextRequest) {
  const value = request.nextUrl.searchParams.get("month") ?? "";
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match || Number(match[2]) < 1 || Number(match[2]) > 12) {
    return NextResponse.json({ error: "Use a month in YYYY-MM format." }, { status: 400 });
  }

  try {
    const recommendations = await getSeasonalRecommendations(Number(match[1]), Number(match[2]));
    return NextResponse.json({ recommendations, sources: ["Open-Meteo Historical Weather API", "Nager.Date public holiday API v4"] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Weather data could not be loaded.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
