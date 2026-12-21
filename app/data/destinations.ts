export type Destination = {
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
  airfare: number;
  stay: number;
  score: number;
  note: string;
  tag: string;
  days: string;
  overview: string;
  highlights: string[];
  localNotes: string[];
  bestFor: string[];
};

export const destinations: Destination[] = [
  {
    slug: "lisbon-portugal", name: "Lisbon", country: "Portugal", countryCode: "PT", region: "Europe", flag: "🇵🇹", latitude: 38.7223, longitude: -9.1393,
    image: "photo-1555881400-74d7acaacd8b", weather: "19–26°", rain: "Very little rain", airfare: 548,
    stay: 112, score: 96, note: "Long sunny days, warm evenings, and shoulder-season prices.", tag: "Best match", days: "7 days",
    overview: "Portugal’s hilly capital rewards slow wandering: tiled lanes, miradouros above the rooftops, and a waterfront that stays lively into the evening. Use Lisbon as a city break or a base for day trips to Sintra and the coast.",
    highlights: ["Ride the classic yellow tram through Alfama", "Watch sunset from a hilltop miradouro", "Take a day trip to Sintra or Cascais"],
    localNotes: ["Wear comfortable shoes for steep, polished cobblestones.", "Book popular Sintra sites ahead during busy periods.", "Try a neighborhood tasca for a relaxed, lower-cost dinner."],
    bestFor: ["Food and cafés", "Coastal day trips", "History and architecture"],
  },
  {
    slug: "kyoto-japan", name: "Kyoto", country: "Japan", countryCode: "JP", region: "Asia", flag: "🇯🇵", latitude: 35.0116, longitude: 135.7681,
    image: "photo-1493976040374-85c8e12f0c0e", weather: "18–27°", rain: "Some rainy days", airfare: 892,
    stay: 138, score: 91, note: "Green hills and lively festivals before the peak summer rush.", tag: "Culture pick", days: "10 days",
    overview: "Kyoto brings together quiet temple grounds, traditional wooden streets, and a deep food culture. Give yourself time to explore beyond the busiest sights: early mornings and smaller neighborhoods can make the city feel more personal.",
    highlights: ["Walk the torii gates at Fushimi Inari", "Explore the lanes of Higashiyama", "Visit Nishiki Market and a local tea house"],
    localNotes: ["June can be rainy; pack a compact umbrella and breathable layers.", "Use trains and buses for longer hops, then walk between nearby sights.", "Check opening hours and reserve popular restaurants in advance."],
    bestFor: ["Temples and gardens", "Food and tea", "Art and history"],
  },
  {
    slug: "medellin-colombia", name: "Medellín", country: "Colombia", countryCode: "CO", region: "Americas", flag: "🇨🇴", latitude: 6.2442, longitude: -75.5812,
    image: "photo-1598018553943-5d0c4f50a4f6", weather: "17–28°", rain: "Occasional showers", airfare: 476,
    stay: 76, score: 88, note: "Springlike temperatures year-round with excellent value stays.", tag: "Great value", days: "8 days",
    overview: "Set in the Aburrá Valley, Medellín pairs a mild highland climate with a creative food and arts scene. The metro and cable cars make it easy to connect central neighborhoods with hillside viewpoints and nearby nature.",
    highlights: ["Ride the Metrocable for valley views", "See public art and plazas in the city center", "Take a day trip to Guatapé and El Peñol"],
    localNotes: ["Afternoon showers are common in some months; keep a light rain layer handy.", "Use official taxis or ride services for late-night trips.", "Check local event dates, which can make accommodation busier."],
    bestFor: ["Food and coffee", "City culture", "Nature day trips"],
  },
  {
    slug: "marrakech-morocco", name: "Marrakech", country: "Morocco", countryCode: "MA", region: "Africa", flag: "🇲🇦", latitude: 31.6295, longitude: -7.9811,
    image: "photo-1539020140153-e479b8c22e70", weather: "20–33°", rain: "Almost no rain", airfare: 631,
    stay: 84, score: 84, note: "Dry, bright days that are still comfortable for exploring.", tag: "Sun seeker", days: "6 days",
    overview: "Marrakech is a sensory introduction to Morocco, from the courtyards of the medina to the gardens and cafés of Guéliz. Plan for unhurried mornings, a midday pause, and evenings when the souks and square come alive.",
    highlights: ["Explore the medina and its souks", "Visit Bahia Palace and nearby gardens", "Enjoy a hammam and a rooftop dinner"],
    localNotes: ["Midday heat can be intense in warmer months; plan outdoor walks early.", "Agree on taxi fares or use a meter before setting off.", "Dress comfortably for walking and be respectful at religious sites."],
    bestFor: ["Markets and crafts", "Architecture", "Food and hammams"],
  },
];

export const regions = ["Anywhere", "Europe", "Asia", "Americas", "Africa", "Oceania"];

const MONTH_NAMES = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
export const FLIGHT_TRIP_NIGHTS = 7;

const isoDate = (date: Date) => date.toISOString().slice(0, 10);

/**
 * A one-week round trip in the chosen month: out on the first Saturday from the 10th,
 * back seven nights later. If that date has passed or is too close, leave in a week.
 */
export function flightTripDates(month: string, today = new Date()) {
  const match = /^([A-Za-z]+)\s+(\d{4})$/.exec(month.trim());
  const monthIndex = match ? MONTH_NAMES.indexOf(match[1].toLowerCase()) : -1;
  if (!match || monthIndex < 0) return null;
  const depart = new Date(Date.UTC(Number(match[2]), monthIndex, 10));
  depart.setUTCDate(depart.getUTCDate() + ((6 - depart.getUTCDay() + 7) % 7));
  const earliest = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 7));
  if (depart < earliest) depart.setTime(earliest.getTime());
  const back = new Date(depart);
  back.setUTCDate(back.getUTCDate() + FLIGHT_TRIP_NIGHTS);
  return { depart: isoDate(depart), back: isoDate(back) };
}

export function googleFlightsUrl(origin: string, destination: string, month: string) {
  const dates = flightTripDates(month);
  const when = dates ? `on ${dates.depart} through ${dates.back}` : `in ${month}`;
  const route = origin.trim()
    ? `Flights from ${origin.trim()} to ${destination} ${when}`
    : `Flights to ${destination} ${when}`;
  const search = new URL("https://www.google.com/travel/flights");
  search.searchParams.set("q", route);
  search.searchParams.set("curr", "USD");
  search.searchParams.set("hl", "en");
  return search.toString();
}
