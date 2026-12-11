import { destinations } from "../data/destinations";

type DailyWeather = {
  time?: string[];
  temperature_2m_max?: Array<number | null>;
  temperature_2m_min?: Array<number | null>;
  precipitation_sum?: Array<number | null>;
};

type WeatherPoint = { daily?: DailyWeather };
type Holiday = {
  date: string;
  name: string;
  nationalHoliday?: boolean;
  holidayTypes?: string[];
};

export type SeasonalRecommendation = {
  slug: string;
  month: string;
  averageHighC: number;
  averageLowC: number;
  averageRainMm: number;
  wetDayPercent: number;
  heavyRainRisk: boolean;
  weatherScore: number;
  rainSummary: string;
  reason: string;
  holidays: Array<{ date: string; name: string }>;
  holidayDataAvailable: boolean;
};

export async function getSeasonalRecommendations(year: number, month: number): Promise<SeasonalRecommendation[]> {
  const latitudes = destinations.map((place) => place.latitude).join(",");
  const longitudes = destinations.map((place) => place.longitude).join(",");
  const weatherUrl = new URL(process.env.OPEN_METEO_API_KEY
    ? "https://customer-archive-api.open-meteo.com/v1/archive"
    : "https://archive-api.open-meteo.com/v1/archive");
  weatherUrl.search = new URLSearchParams({
    latitude: latitudes,
    longitude: longitudes,
    start_date: "2016-01-01",
    end_date: "2025-12-31",
    daily: "temperature_2m_max,temperature_2m_min,precipitation_sum",
    timezone: "UTC",
    ...(process.env.OPEN_METEO_API_KEY ? { apikey: process.env.OPEN_METEO_API_KEY } : {}),
  }).toString();

  const weatherResponse = await fetch(weatherUrl, { next: { revalidate: 86400 } });
  if (!weatherResponse.ok) throw new Error(`Open-Meteo returned ${weatherResponse.status}`);
  const rawWeather = await weatherResponse.json() as WeatherPoint | WeatherPoint[];
  const weatherPoints = Array.isArray(rawWeather) ? rawWeather : [rawWeather];

  const holidayResults = await Promise.all(destinations.map(async (place) => {
    try {
      const response = await fetch(`https://nagerholidays.com/api/v4/Holidays/${place.countryCode}/${year}`, { next: { revalidate: 86400 } });
      if (!response.ok) return { items: [] as Holiday[], available: false };
      const holidays = await response.json() as Holiday[];
      const prefix = `${year}-${String(month).padStart(2, "0")}-`;
      return { items: holidays.filter((holiday) => holiday.date.startsWith(prefix) && (holiday.nationalHoliday ?? true)), available: true };
    } catch {
      return { items: [] as Holiday[], available: false };
    }
  }));

  return destinations.map((place, index) => {
    const daily = weatherPoints[index]?.daily;
    const dates = daily?.time ?? [];
    const highs = daily?.temperature_2m_max ?? [];
    const lows = daily?.temperature_2m_min ?? [];
    const precipitation = daily?.precipitation_sum ?? [];
    const selected: number[] = [];
    const allRain: number[] = [];
    for (let i = 0; i < dates.length; i += 1) {
      const rain = precipitation[i] ?? 0;
      allRain.push(rain);
      if (dates[i].slice(5, 7) === String(month).padStart(2, "0")) selected.push(i);
    }

    const mean = (values: Array<number | null>) => {
      const valid = values.filter((value): value is number => value !== null && Number.isFinite(value));
      return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : 0;
    };
    const averageHighC = mean(selected.map((i) => highs[i] ?? null));
    const averageLowC = mean(selected.map((i) => lows[i] ?? null));
    const monthlyTotals: number[] = [];
    const wetDays = selected.filter((i) => (precipitation[i] ?? 0) >= 5).length;
    for (let y = 2016; y <= 2025; y += 1) {
      monthlyTotals.push(selected.filter((i) => dates[i].startsWith(`${y}-`)).reduce((sum, i) => sum + (precipitation[i] ?? 0), 0));
    }
    const averageRainMm = monthlyTotals.reduce((sum, total) => sum + total, 0) / monthlyTotals.length;
    const annualMeanMonthRain = allRain.reduce((sum, rain) => sum + rain, 0) / 10 / 12;
    const wetDayPercent = selected.length ? Math.round((wetDays / selected.length) * 100) : 0;
    const rainfallRatio = annualMeanMonthRain > 0 ? averageRainMm / annualMeanMonthRain : 0;
    // Treat sustained rainy weather as unsuitable too, even if it is not the
    // city's peak rainfall month (e.g. Medellín's consistently wet climate).
    const heavyRainRisk = (averageRainMm >= 100 && rainfallRatio >= 1.6 && wetDayPercent >= 30)
      || (averageRainMm >= 180 && wetDayPercent >= 35)
      || (averageRainMm >= 100 && wetDayPercent >= 45);

    const temperatureScore = averageHighC < 20
      ? Math.max(0, 100 - (20 - averageHighC) * 5)
      : averageHighC > 30
        ? Math.max(0, 100 - (averageHighC - 30) * 6)
        : 100;
    const rainPenalty = Math.min(75, wetDayPercent * 0.75 + Math.max(0, rainfallRatio - 1) * 18);
    const weatherScore = Math.max(0, Math.round(temperatureScore * 0.6 + (100 - rainPenalty) * 0.4 - (heavyRainRisk ? 12 : 0)));
    const rainSummary = heavyRainRisk ? "High-rainfall season risk" : wetDayPercent >= 25 ? "Rainy days are common" : "Mostly dry days";
    const reason = heavyRainRisk
      ? `${wetDayPercent}% of historical days this month had at least 5 mm of rain.`
      : `Historical daytime highs average ${Math.round(averageHighC)}°C, with rain on ${wetDayPercent}% of days.`;

    return {
      slug: place.slug,
      month: `${year}-${String(month).padStart(2, "0")}`,
      averageHighC: Math.round(averageHighC),
      averageLowC: Math.round(averageLowC),
      averageRainMm: Math.round(averageRainMm),
      wetDayPercent,
      heavyRainRisk,
      weatherScore,
      rainSummary,
      reason,
      holidays: holidayResults[index].items.map(({ date, name }) => ({ date, name })),
      holidayDataAvailable: holidayResults[index].available,
    };
  });
}
