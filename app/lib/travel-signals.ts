// Safety and popularity signals for ranking destinations.

export type AdvisoryLevel = 1 | 2 | 3 | 4;
export type TravelAdvisory = { level: AdvisoryLevel; url: string };

export const ADVISORY_SOURCE_URL = "https://travel.state.gov/content/travel/en/traveladvisories/traveladvisories.html";
const ADVISORY_FEED_URL = "https://travel.state.gov/_res/rss/TAsTWs.xml";

// The feed links each advisory to a page named after an ISO 3166 alpha-3 code
// (destination.fra.html). Its Country-Tag field uses older FIPS codes ("GM" is
// Germany), so the link is the reliable key. These advisories use the State
// Department's own codes for places the country directory names differently.
const ADVISORY_CODE_ALIASES: Record<string, string[]> = {
  XKS: ["UNK"], // Kosovo
  XGZ: ["PSE"], // Gaza
  XWB: ["PSE"], // West Bank
};

function decodeXml(text: string) {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

/** US State Department travel advisories, keyed by ISO alpha-3 code. Updated daily. */
export async function getTravelAdvisories(): Promise<Map<string, TravelAdvisory>> {
  const response = await fetch(ADVISORY_FEED_URL, { next: { revalidate: 86400 } });
  if (!response.ok) throw new Error(`Travel advisories returned ${response.status}`);
  const xml = await response.text();
  const advisories = new Map<string, TravelAdvisory>();
  for (const [, item] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const link = decodeXml(/<link>([\s\S]*?)<\/link>/.exec(item)?.[1] ?? "");
    const threat = /<category[^>]*domain="Threat-Level"[^>]*>([\s\S]*?)<\/category>/.exec(item)?.[1]
      ?? /<title>([\s\S]*?)<\/title>/.exec(item)?.[1]
      ?? "";
    const level = Number(/Level\s*([1-4])/.exec(threat)?.[1]);
    const code = /destination\.([a-z]{3})\.html/i.exec(link)?.[1]?.toUpperCase();
    if (!code || !(level >= 1 && level <= 4) || !link.startsWith("https://travel.state.gov/")) continue;
    for (const key of ADVISORY_CODE_ALIASES[code] ?? [code]) {
      const existing = advisories.get(key);
      // Where one country has several advisories, keep the strictest.
      if (!existing || level > existing.level) advisories.set(key, { level: level as AdvisoryLevel, url: link });
    }
  }
  return advisories;
}

type ArrivalsRow = { countryiso3code?: string; date?: string; value?: number | null };

/**
 * International tourist arrivals from the World Bank, keyed by ISO alpha-3 code.
 * Uses the latest year from 2015–2019 so pandemic-era travel collapses don't
 * distort which places are well visited.
 */
export async function getAnnualVisitors(): Promise<Map<string, number>> {
  const url = "https://api.worldbank.org/v2/country/all/indicator/ST.INT.ARVL?format=json&per_page=20000&date=2015:2019";
  const response = await fetch(url, { next: { revalidate: 2592000 } });
  if (!response.ok) throw new Error(`Tourism arrivals returned ${response.status}`);
  const body = await response.json() as [unknown, ArrivalsRow[] | null] | unknown[];
  const rows = Array.isArray(body) && Array.isArray(body[1]) ? body[1] as ArrivalsRow[] : [];
  const latest = new Map<string, { year: number; value: number }>();
  for (const row of rows) {
    const code = row.countryiso3code?.toUpperCase();
    const year = Number(row.date);
    if (!code || typeof row.value !== "number" || row.value <= 0) continue;
    const current = latest.get(code);
    if (!current || year > current.year) latest.set(code, { year, value: Math.round(row.value) });
  }
  return new Map([...latest].map(([code, { value }]) => [code, value]));
}
