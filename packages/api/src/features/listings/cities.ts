/**
 * A small, embedded city table so "within N km" works without a geocoding service. Only cities listed here can be
 * measured; for any other place the distance check is *unknown*, never a mismatch. Coordinates are approximate city
 * centres, rounded to two decimals.
 */
import { normalizeName } from "./text";

const CITIES: [string, string, number, number][] = [
	["US", "New York", 40.71, -74.0],
	["US", "San Francisco", 37.77, -122.42],
	["US", "Boston", 42.36, -71.06],
	["US", "Chicago", 41.88, -87.63],
	["US", "Seattle", 47.61, -122.33],
	["US", "Austin", 30.27, -97.74],
	["US", "Los Angeles", 34.05, -118.24],
	["US", "Washington", 38.91, -77.04],
	["GB", "London", 51.51, -0.13],
	["GB", "Manchester", 53.48, -2.24],
	["GB", "Edinburgh", 55.95, -3.19],
	["GB", "Birmingham", 52.49, -1.89],
	["GB", "Bristol", 51.45, -2.59],
	["GB", "Cambridge", 52.21, 0.12],
	["IN", "Bengaluru", 12.97, 77.59],
	["IN", "Mumbai", 19.08, 72.88],
	["IN", "Delhi", 28.61, 77.21],
	["IN", "Hyderabad", 17.39, 78.49],
	["IN", "Pune", 18.52, 73.86],
	["IN", "Chennai", 13.08, 80.27],
	["AU", "Sydney", -33.87, 151.21],
	["AU", "Melbourne", -37.81, 144.96],
	["AU", "Brisbane", -27.47, 153.03],
	["AU", "Perth", -31.95, 115.86],
	["AU", "Canberra", -35.28, 149.13],
	["IE", "Dublin", 53.35, -6.26],
	["DE", "Berlin", 52.52, 13.4],
	["DE", "Munich", 48.14, 11.58],
	["DE", "Hamburg", 53.55, 9.99],
	["DE", "Frankfurt", 50.11, 8.68],
	["NL", "Amsterdam", 52.37, 4.9],
	["NL", "Rotterdam", 51.92, 4.48],
	["NL", "Utrecht", 52.09, 5.12],
	["FR", "Paris", 48.86, 2.35],
	["ES", "Madrid", 40.42, -3.7],
	["ES", "Barcelona", 41.39, 2.17],
	["PT", "Lisbon", 38.72, -9.14],
	["SE", "Stockholm", 59.33, 18.07],
	["DK", "Copenhagen", 55.68, 12.57],
	["CH", "Zurich", 47.38, 8.54],
	["BE", "Brussels", 50.85, 4.35],
	["AT", "Vienna", 48.21, 16.37],
	["PL", "Warsaw", 52.23, 21.01],
	["IT", "Milan", 45.46, 9.19],
	["FI", "Helsinki", 60.17, 24.94],
	["NO", "Oslo", 59.91, 10.75],
	["CA", "Toronto", 43.65, -79.38],
	["CA", "Vancouver", 49.28, -123.12],
];

const index = new Map<string, { lat: number; lon: number }>();
for (const [country, name, lat, lon] of CITIES) index.set(`${country}|${normalizeName(name)}`, { lat, lon });
// A name alone resolves only when it is unambiguous across the table.
const byName = new Map<string, { lat: number; lon: number } | null>();
for (const [country, name, lat, lon] of CITIES) {
	const key = normalizeName(name);
	byName.set(key, byName.has(key) ? null : { lat, lon });
	void country;
}

/** The cities a search sentence can name. */
export const CITY_NAMES: readonly string[] = [...new Set(CITIES.map(([, name]) => name))];

export function cityCoordinates(city: string, country?: string | null) {
	const key = normalizeName(city);
	if (country) {
		const exact = index.get(`${country}|${key}`);
		if (exact) return exact;
	}
	return byName.get(key) ?? null;
}

/** Great-circle distance in kilometres (haversine). */
export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
	const rad = (degrees: number) => (degrees * Math.PI) / 180;
	const dLat = rad(b.lat - a.lat);
	const dLon = rad(b.lon - a.lon);
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
	return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}
