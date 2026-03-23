/**
 * Parse "lat,lng" string to Google Maps LatLng object
 */
export function parseCoords(
  coords: string | null | undefined
): { lat: number; lng: number } | null {
  if (!coords) return null;
  const parts = coords.split(',').map(s => parseFloat(s.trim()));
  if (parts.length !== 2 || isNaN(parts[0]) || isNaN(parts[1])) return null;
  return { lat: parts[0], lng: parts[1] };
}

/**
 * Get bounds/center/zoom that fit all given coordinates.
 * Falls back to India center if no points are given.
 */
export function getBounds(points: { lat: number; lng: number }[]): {
  center: { lat: number; lng: number };
  zoom: number;
} {
  if (points.length === 0) {
    return { center: { lat: 20.5937, lng: 78.9629 }, zoom: 5 }; // India center
  }
  if (points.length === 1) {
    return { center: points[0], zoom: 15 };
  }

  let minLat = Infinity,
    maxLat = -Infinity,
    minLng = Infinity,
    maxLng = -Infinity;
  for (const p of points) {
    minLat = Math.min(minLat, p.lat);
    maxLat = Math.max(maxLat, p.lat);
    minLng = Math.min(minLng, p.lng);
    maxLng = Math.max(maxLng, p.lng);
  }
  return {
    center: { lat: (minLat + maxLat) / 2, lng: (minLng + maxLng) / 2 },
    zoom: 12,
  };
}
