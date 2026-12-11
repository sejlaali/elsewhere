import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  // Use hosting-provider geo headers when available. Avoid sending a visitor's
  // IP address to a separate location service.
  const city = request.headers.get("x-vercel-ip-city") ?? request.headers.get("cf-ipcity");
  const country = request.headers.get("x-vercel-ip-country") ?? request.headers.get("cf-ipcountry");
  if (city) return NextResponse.json({ origin: [city, country].filter(Boolean).join(", "), source: "hosting-geo" });
  return NextResponse.json({ origin: "", source: "unavailable" });
}
