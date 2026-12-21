import popularCities from "../data/popular-cities.json";
import cityNames from "../data/city-names.json";

/** A city with its coordinates, from GeoNames (CC BY 4.0). */
export type PopularCity = { name: string; latitude: number; longitude: number; population: number };

const citiesByCountry = popularCities as Record<string, PopularCity[]>;
const namesByCountry = cityNames as Record<string, string[]>;

/**
 * The largest cities in a country, biggest first, with suburbs and city districts
 * left out. Rebuild with scripts/build-popular-cities.py.
 */
export function getPopularCities(countryCode: string): PopularCity[] {
  return citiesByCountry[countryCode.toUpperCase()] ?? [];
}

/** Every place over 15,000 people in a country, for the city search. */
export function getCityNames(countryCode: string): string[] {
  return namesByCountry[countryCode.toUpperCase()] ?? [];
}

/** The country's biggest city, usually its main international airport. */
export function getGatewayCity(countryCode: string) {
  return getPopularCities(countryCode)[0]?.name;
}
