import { NextRequest, NextResponse } from "next/server";

type WeatherResponse = {
  daily?: {
    time?: string[];
    temperature_2m_max?: Array<number | null>;
    temperature_2m_min?: Array<number | null>;
    precipitation_sum?: Array<number | null>;
  };
};

type Holiday = { date: string; name: string; global?: boolean; counties?: string[] | null };

const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const name = params.get("name")?.trim() ?? "";
  const countryCode = params.get("countryCode")?.toUpperCase() ?? "";
  const latitude = Number(params.get("latitude"));
  const longitude = Number(params.get("longitude"));
  const holidayYear = Number(params.get("year"));

  if (!name || name.length > 100 || !/^[A-Z]{2}$/.test(countryCode)
    || !Number.isFinite(latitude) || latitude < -90 || latitude > 90
    || !Number.isFinite(longitude) || longitude < -180 || longitude > 180
    || !Number.isInteger(holidayYear) || holidayYear < 2020 || holidayYear > 2040) {
    return NextResponse.json({ error: "Choose a valid destination and holiday year." }, { status: 400 });
  }

  const weatherParams = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    start_date: "2016-01-01",
    end_date: "2025-12-31",
    daily: "temperature_2m_max,temperature_2m_min,precipitation_sum",
    timezone: "auto",
  });

  try {
    const holidayRequest = fetch(`https://date.nager.at/api/v3/PublicHolidays/${holidayYear}/${countryCode}`, { next: { revalidate: 86400 } }).catch(() => null);
    const weatherApiKey = process.env.OPEN_METEO_API_KEY;
    const primaryWeatherParams = new URLSearchParams(weatherParams);
    if (weatherApiKey) primaryWeatherParams.set("apikey", weatherApiKey);
    let weatherResponse = await fetch(
      `${weatherApiKey ? "https://customer-archive-api.open-meteo.com" : "https://archive-api.open-meteo.com"}/v1/archive?${primaryWeatherParams}`,
      { next: { revalidate: 86400 } },
    );
    if (!weatherResponse.ok && weatherApiKey) {
      weatherResponse = await fetch(`https://archive-api.open-meteo.com/v1/archive?${weatherParams}`, { next: { revalidate: 86400 } });
    }
    const holidayResponse = await holidayRequest;
    if (!weatherResponse.ok) throw new Error(`Open-Meteo returned ${weatherResponse.status}`);

    const weather = await weatherResponse.json() as WeatherResponse;
    const holidays = holidayResponse?.ok ? await holidayResponse.json() as Holiday[] : [];
    const daily = weather.daily;
    const dates = daily?.time ?? [];
    const highs = daily?.temperature_2m_max ?? [];
    const lows = daily?.temperature_2m_min ?? [];
    const precipitation = daily?.precipitation_sum ?? [];
    const annualRain = precipitation.reduce<number>((sum, rain) => sum + (rain ?? 0), 0);
    const annualMonthlyMean = annualRain / 10 / 12;

    const months = monthNames.map((month, index) => {
      const monthNumber = index + 1;
      const selected = dates.flatMap((date, dayIndex) => date.slice(5, 7) === String(monthNumber).padStart(2, "0") ? [dayIndex] : []);
      const mean = (values: Array<number | null>) => {
        const valid = values.filter((value): value is number => value !== null && Number.isFinite(value));
        return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : 0;
      };
      const averageHighC = mean(selected.map((day) => highs[day] ?? null));
      const averageLowC = mean(selected.map((day) => lows[day] ?? null));
      const averageRainMm = selected.reduce((sum, day) => sum + (precipitation[day] ?? 0), 0) / 10;
      const wetDayPercent = selected.length
        ? Math.round(selected.filter((day) => (precipitation[day] ?? 0) >= 5).length / selected.length * 100)
        : 0;
      const rainfallRatio = annualMonthlyMean > 0 ? averageRainMm / annualMonthlyMean : 0;
      const heavyRainRisk = (averageRainMm >= 100 && rainfallRatio >= 1.6 && wetDayPercent >= 30)
        || (averageRainMm >= 180 && wetDayPercent >= 35)
        || (averageRainMm >= 100 && wetDayPercent >= 45);
      const temperatureScore = averageHighC < 20
        ? Math.max(0, 100 - (20 - averageHighC) * 5)
        : averageHighC > 30
          ? Math.max(0, 100 - (averageHighC - 30) * 6)
          : 100;
      const rainPenalty = Math.min(75, wetDayPercent * 0.75 + Math.max(0, rainfallRatio - 1) * 18);
      const score = Math.max(0, Math.round(temperatureScore * 0.6 + (100 - rainPenalty) * 0.4 - (heavyRainRisk ? 12 : 0)));
      const monthHolidays = holidays
        .filter((holiday) => holiday.date.startsWith(`${holidayYear}-${String(monthNumber).padStart(2, "0")}-`) && (holiday.global ?? !holiday.counties?.length))
        .map(({ date, name: holidayName }) => ({ date, name: holidayName }));
      const rainLabel = heavyRainRisk ? "High-rainfall season risk" : wetDayPercent >= 25 ? "Rainy days are common" : "Mostly dry days";
      const heatLabel = averageHighC >= 32 ? "Very hot afternoons" : averageHighC >= 27 ? "Hot afternoons" : averageHighC < 16 ? "Cool days" : "Generally comfortable days";

      return {
        month: monthNumber,
        monthName: month,
        averageHighC: Math.round(averageHighC),
        averageLowC: Math.round(averageLowC),
        averageRainMm: Math.round(averageRainMm),
        wetDayPercent,
        heavyRainRisk,
        score,
        expectations: `${heatLabel}; ${rainLabel.toLowerCase()}.`,
        holidays: monthHolidays,
      };
    });

    const ranked = [...months].sort((a, b) => b.score - a.score);
    const bestMonthNumbers = new Set(ranked.slice(0, 3).map((month) => month.month));
    const resultMonths = months.map((month) => ({ ...month, bestTime: bestMonthNumbers.has(month.month) }));
    return NextResponse.json({
      destination: name,
      holidayYear,
      weatherYears: "2016–2025",
      bestMonths: ranked.slice(0, 3).map((month) => month.monthName),
      months: resultMonths,
      holidayDataAvailable: Boolean(holidayResponse?.ok),
      sources: ["Open-Meteo Historical Weather API", "Nager.Date public holiday API v4"],
    });
  } catch (error) {
    console.error("Seasonality lookup failed", { name, countryCode, error });
    return NextResponse.json({ error: "Season data is temporarily unavailable." }, { status: 502 });
  }
}
