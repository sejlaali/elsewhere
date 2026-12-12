import { NextRequest, NextResponse } from "next/server";
import { getWorldRecommendations } from "../../lib/world-recommendations";

export async function GET(request: NextRequest) {
  const value = request.nextUrl.searchParams.get("month") ?? "";
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match || Number(match[2]) < 1 || Number(match[2]) > 12) {
    return NextResponse.json({ error: "Use a month in YYYY-MM format." }, { status: 400 });
  }

  try {
    const recommendations = await getWorldRecommendations(Number(match[1]), Number(match[2]));
    return NextResponse.json({ recommendations, sources: ["Mledoze country directory", "World capital coordinates", "Open-Meteo Historical Weather API"] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Weather data could not be loaded.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
