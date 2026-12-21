# Elsewhere

An early Next.js + TypeScript prototype for finding destinations that fit a travel month, budget, and seasonal preferences.

## Getting started

Install dependencies with `npm install`, then run `npm run dev` and open [http://localhost:3000](http://localhost:3000).

The destination cards use live climate history and national holiday data, plus an estimated origin city when the deployment supplies IP geolocation headers. The origin remains editable. Fares and accommodation prices are clearly labeled examples until a travel partner API account is available.

## Seasonal fit

The recommendations use 2016–2025 daily historical climate data for the selected month. The weather score favors typical daytime highs between 20°C and 30°C and penalizes frequent wet days or rainfall well above a city's normal. Destinations with a strong high-rainfall signal are hidden by default. National public holidays in the selected month are shown as planning notes. This is a climate-based heuristic, not a forecast or an official monsoon classification. The current candidate catalog is a small curated set of four cities.

The `/best-time` guide searches cities worldwide and countries. It compares all twelve months using the same historical weather record and shows national holidays for a selected year. Country-level climate is represented by that country's capital, which is called out in the results.

## Data providers

- Weather: Open-Meteo Historical Weather API. Its public endpoint is limited to non-commercial use; set `OPEN_METEO_API_KEY` for a paid customer endpoint before commercial use. See `.env.example`.
- Place search: Open-Meteo Geocoding API for city coordinates and CountriesNow for country capitals and ISO codes.
- Holidays: Nager.Date Community API v4.
- Photos: Unsplash API search (`<country> landscape`) when `UNSPLASH_ACCESS_KEY` is set; otherwise the Wikipedia page image for the country or city. Following the [Unsplash API guidelines](https://help.unsplash.com/en/articles/2511245-unsplash-api-guidelines): images are hotlinked from the URLs the API returns, each photo credits the photographer and Unsplash with `utm_source=<UNSPLASH_APP_NAME>&utm_medium=referral` links, the key stays server-side, and lookups only run when a card scrolls into view, are cached for 24 hours, and pause for 10 minutes if the rate limit is hit. Plain display is not a "download", so the download endpoint is not triggered. New Unsplash apps start in demo mode (50 requests/hour); apply for production access before launch.
- Origin city: hosting-provided IP geolocation headers (for example, Vercel's `x-vercel-ip-city` or Cloudflare's `cf-ipcity`) when available. The app does not forward visitor IP addresses to a separate geolocation service. Local development and hosts without geo headers leave the field blank.
- Map view: [MapLibre GL JS](https://maplibre.org/) with the free [OpenFreeMap](https://openfreemap.org/) Positron style (OpenStreetMap data; no account, key or billing). Discover results have a List / Map toggle; the map shows every country matching the current month, filters and search, with the top 12 highlighted, and the choice is kept in the URL (`?view=map`). The map code loads only when the map view is opened.
- Stay estimates: World Bank household price level index (`PA.NUS.PRVT.PLI`, US = 100; values older than 2018 are ignored). A mid-range night is estimated as $150 × (index / 100)^0.6, rounded to $5, because hotel rates vary less between countries than everyday prices. This is a rough planning signal, not hotel data; countries without World Bank data show "Check rates". The home page budget compares a 7-night stay estimate only.
- Travel advisories: the US State Department advisory feed (`https://travel.state.gov/_res/rss/TAsTWs.xml`, public domain, cached for a day), matched by the ISO alpha-3 code in each advisory link (its Country-Tag field uses older FIPS codes). Level 4 "Do not travel" countries are hidden from Discover; Level 3 "Reconsider travel" countries rank lower and carry a label. Country guides show a warning for Levels 3 and 4. Where a country has several advisories (Palestine: Gaza and the West Bank), the strictest applies. If the feed can't be loaded, nothing is hidden and the page says so.
- Popularity: World Bank international tourist arrivals (`ST.INT.ARVL`, latest year from 2015–2019 to avoid pandemic distortion). Discover shows the top 12 picks first. "Recommended" treats weather scores in the same 5-point band as a tie and puts the more-visited place first; "Off the beaten path" puts the less-visited place first.
- Popular cities: [GeoNames](https://www.geonames.org/) `cities15000` (CC BY 4.0), reduced to the 12 largest cities per country in `app/data/popular-cities.json`, leaving out city districts and smaller places within 40 km of a much larger city. `app/data/city-names.json` keeps every place over 15,000 people (names only) for the city search. Country guides list the largest cities first, and the biggest one is the flight destination for "Compare fares". Rebuild with `python3 scripts/build-popular-cities.py cities15000.txt app/data/popular-cities.json`.
- Flight links: Google Flights searches for a one-week round trip in the chosen month (out on the first Saturday from the 10th, back 7 nights later; at least a week from today). Google ignores dates for whole-country searches, so links name a city.
- Flights and stays: Skyscanner's Indicative Prices APIs match flexible month and destination discovery, but API access requires partner approval and an API key. Until access is configured, displayed flight and stay prices remain examples.

## Stack

- Next.js App Router
- React
- TypeScript

