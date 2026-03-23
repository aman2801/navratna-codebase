/**
 * Parse "lat,lng" string to coordinate object for react-native-maps
 */
export function parseCoords(
  coords: string | null | undefined
): { latitude: number; longitude: number } | null {
  if (!coords) return null;
  const parts = coords.split(',').map(s => parseFloat(s.trim()));
  if (parts.length !== 2 || isNaN(parts[0]) || isNaN(parts[1])) return null;
  return { latitude: parts[0], longitude: parts[1] };
}

/**
 * Haversine distance between two points in meters
 */
export function distanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371e3;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(Δφ / 2) ** 2 +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Format distance for display: "~150m" or "~2.3 km"
 */
export function formatDistance(meters: number): string {
  if (meters < 1000) return `~${Math.round(meters)}m`;
  return `~${(meters / 1000).toFixed(1)} km`;
}
