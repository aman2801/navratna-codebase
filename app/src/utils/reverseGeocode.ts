import * as Location from 'expo-location';

/** In-memory cache so we don't re-geocode the same coords repeatedly */
const cache = new Map<string, string>();

/** Round coords to ~11m precision for cache key */
function cacheKey(lat: number, lng: number): string {
  return `${lat.toFixed(4)},${lng.toFixed(4)}`;
}

/**
 * Reverse-geocode lat/lng into a short readable location string.
 * Returns something like "Sector 62, Noida" or "Connaught Place, New Delhi".
 * Falls back to formatted coords if geocoding fails.
 */
export async function reverseGeocode(lat: number, lng: number): Promise<string> {
  const key = cacheKey(lat, lng);
  const cached = cache.get(key);
  if (cached) return cached;

  try {
    const [result] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    if (result) {
      const parts: string[] = [];
      if (result.name && result.name !== result.city) parts.push(result.name);
      if (result.subregion) parts.push(result.subregion);
      else if (result.district) parts.push(result.district);
      if (result.city) parts.push(result.city);

      // Deduplicate (sometimes name === subregion)
      const unique = [...new Set(parts)];
      const label = unique.slice(0, 2).join(', ') || result.region || `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
      cache.set(key, label);
      return label;
    }
  } catch {
    // Geocoding failed — return formatted coords
  }

  const fallback = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  cache.set(key, fallback);
  return fallback;
}

/**
 * Reverse-geocode a "lat,lng" string.
 */
export async function reverseGeocodeString(gpsCoords: string): Promise<string> {
  const parts = gpsCoords.split(',').map(s => parseFloat(s.trim()));
  if (parts.length !== 2 || isNaN(parts[0]) || isNaN(parts[1])) return gpsCoords;
  return reverseGeocode(parts[0], parts[1]);
}
