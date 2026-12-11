import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { destinations, googleFlightsUrl } from "../../data/destinations";
import { getSeasonalRecommendations } from "../../lib/seasonal-data";
import { parseTravelMonth } from "../../lib/travel-month";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ month?: string; from?: string }>;
};

export function generateStaticParams() {
  return destinations.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const place = destinations.find((destination) => destination.slug === slug);
  return {
    title: place ? `${place.name}, ${place.country} — Elsewhere` : "Destination guide — Elsewhere",
    description: place?.overview,
  };
}

export default async function DestinationPage({ params, searchParams }: PageProps) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const place = destinations.find((destination) => destination.slug === slug);
  if (!place) notFound();

  const month = query.month || "June 2027";
  const origin = query.from || "";
  const estimatedWeek = place.airfare + place.stay * 7;
  const parsedMonth = parseTravelMonth(month);
  let seasonal: Awaited<ReturnType<typeof getSeasonalRecommendations>>[number] | undefined;
  try {
    if (parsedMonth) seasonal = (await getSeasonalRecommendations(parsedMonth.year, parsedMonth.month)).find((item) => item.slug === place.slug);
  } catch {
    seasonal = undefined;
  }

  return (
    <main className="app-shell destination-page">
      <header className="topbar">
        <Link className="brand" href="/" aria-label="Elsewhere home"><span className="brand-mark">e</span><span>elsewhere</span></Link>
        <nav className="top-nav" aria-label="Main navigation"><Link href="/#discover">Discover</Link><Link href="/#how-it-works">How it works</Link></nav>
        <Link className="profile-button profile-link" href="/#discover" aria-label="Back to discovery">↩</Link>
      </header>

      <nav className="detail-breadcrumb" aria-label="Breadcrumb"><Link href="/#discover">Discover</Link><span>/</span><span>{place.country}</span><span>/</span><span>{place.name}</span></nav>

      <section className="detail-hero" style={{ backgroundImage: `linear-gradient(90deg, rgba(26,44,37,.88), rgba(26,44,37,.18)), url(https://images.unsplash.com/${place.image}?auto=format&fit=crop&w=1800&q=90)` }}>
        <div className="detail-hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> YOUR {month.toUpperCase()} GUIDE</div>
          <h1>{place.name}<br /><em>{place.flag} {place.country}</em></h1>
          <p>{place.overview}</p>
          <div className="detail-hero-actions"><a className="find-button detail-flight-button" href={googleFlightsUrl(origin, `${place.name}, ${place.country}`, month)} target="_blank" rel="noreferrer">Compare flights <span>↗</span></a><Link className="scroll-link" href="/#discover"><span>←</span> All places</Link></div>
        </div>
        <div className="detail-image-caption">{place.region} <span>·</span> Destination guide</div>
      </section>

      <section className="detail-content">
        <div className="detail-intro-grid">
          <div><div className="eyebrow dark"><span className="eyebrow-line" /> A QUICK READ</div><h2>A little context<br />before you <em>go.</em></h2></div>
          <p className="detail-overview">{place.overview}</p>
        </div>

        <div className="quick-facts">
          <div><span className="fact-label">TYPICAL DAYTIME</span><b>{seasonal ? `${seasonal.averageLowC}–${seasonal.averageHighC}°C` : place.weather}</b><small>{seasonal ? "2016–2025 historical average" : "Sample climate snapshot"}</small></div>
          <div><span className="fact-label">RAIN NOTE</span><b>{seasonal?.rainSummary ?? place.rain}</b><small>{seasonal ? `${seasonal.averageRainMm} mm avg. for this month` : "Verify against travel dates"}</small></div>
          <div><span className="fact-label">FLIGHT EXAMPLE</span><b>${place.airfare}<small> round trip</small></b><small>Sample price · not live</small></div>
          <div><span className="fact-label">STAY EXAMPLE</span><b>${place.stay}<small> / night</small></b><small>Sample average · not live</small></div>
        </div>

        <div className="detail-columns">
          <section className="detail-panel">
            <div className="eyebrow dark"><span className="eyebrow-line" /> MAKE THE MOST OF IT</div>
            <h2>Good things to<br /><em>put on your list.</em></h2>
            <ol className="highlight-list">{place.highlights.map((highlight, index) => <li key={highlight}><span>0{index + 1}</span><p>{highlight}</p></li>)}</ol>
          </section>
          <section className="detail-panel local-panel">
            <div className="eyebrow dark"><span className="eyebrow-line" /> A FEW LOCAL NOTES</div>
            <h2>Travel a little<br /><em>more smoothly.</em></h2>
            <ul className="local-note-list">{place.localNotes.map((note) => <li key={note}><span>✳</span>{note}</li>)}</ul>
            <div className="holiday-panel"><span className="fact-label">NATIONAL HOLIDAYS · {month.toUpperCase()}</span>{seasonal?.holidayDataAvailable ? seasonal.holidays.length ? <ul>{seasonal.holidays.map((holiday) => <li key={`${holiday.date}-${holiday.name}`}>{holiday.date.slice(8, 10)} · {holiday.name}</li>)}</ul> : <p>No national public holidays returned for this month.</p> : <p>Holiday data is currently unavailable.</p>}</div>
          </section>
        </div>

        <section className="season-explainer">
          <div className="season-icon">☀</div>
          <div><div className="eyebrow dark"><span className="eyebrow-line" /> HOW SEASON FIT IS SCORED</div><h2>What “in season” means here.</h2><p>{seasonal ? `${seasonal.reason} The weather fit score uses historical temperature comfort and wet-day frequency; months with a strong high-rainfall signal are filtered from the default recommendations. Public holidays are shown as planning notes. This is a climate pattern, not a forecast.` : "Climate data is temporarily unavailable, so this page is showing sample weather details."} Flight and stay prices below are still examples until a travel pricing partner is connected.</p></div>
          <div className="week-estimate"><span>EXAMPLE 7-DAY TOTAL</span><b>${estimatedWeek.toLocaleString()}</b><small>Flight + 7 nights only</small></div>
        </section>

        <section className="best-for-row"><div><span className="fact-label">A GOOD FIT FOR</span><div className="best-for-tags">{place.bestFor.map((item) => <span key={item}>{item}</span>)}</div></div><div className="detail-cta"><div><span className="fact-label">HAVE YOUR MONTH IN MIND?</span><p>Compare a flight for {month}.</p></div><a className="find-button detail-flight-button" href={googleFlightsUrl(origin, `${place.name}, ${place.country}`, month)} target="_blank" rel="noreferrer">Open Google Flights <span>↗</span></a></div></section>
      </section>

      <footer><Link className="brand" href="/"><span className="brand-mark">e</span><span>elsewhere</span></Link><span>Go where the month takes you.</span><span>Built for curious travelers <b>✳</b></span></footer>
    </main>
  );
}
