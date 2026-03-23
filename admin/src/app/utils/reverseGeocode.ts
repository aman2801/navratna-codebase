/** In-memory cache */
const cache = new Map<string, string>();

function cacheKey(lat: number, lng: number): string {
  return `${lat.toFixed(4)},${lng.toFixed(4)}`;
}

/**
 * Reverse-geocode using Google Maps Geocoding API.
 * Returns a short readable location name, e.g. "Sector 62, Noida".
 */
export async function reverseGeocode(lat: number, lng: number): Promise<string> {
  const key = cacheKey(lat, lng);
  const cached = cache.get(key);
  if (cached) return cached;

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_KEY;
  if (!apiKey) {
    const fallback = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    cache.set(key, fallback);
    return fallback;
  }

  try {
    const res = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${apiKey}&result_type=sublocality|locality|administrative_area_level_2`
    );
    const data = await res.json();
    if (data.status === 'OK' && data.results?.length > 0) {
      // Use the first result's formatted address, trimmed to locality level
      const components = data.results[0].address_components as Array<{ long_name: string; types: string[] }>;
      const parts: string[] = [];
      for (const c of components) {
        if (c.types.includes('sublocality_level_1') || c.types.includes('sublocality')) parts.push(c.long_name);
        else if (c.types.includes('locality')) parts.push(c.long_name);
      }
      const label = parts.length > 0 ? parts.join(', ') : data.results[0].formatted_address?.split(',').slice(0, 2).join(',');
      cache.set(key, label);
      return label;
    }
  } catch {
    // API call failed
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
