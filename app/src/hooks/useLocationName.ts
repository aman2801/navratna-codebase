import { useState, useEffect } from 'react';
import { reverseGeocode, reverseGeocodeString } from '../utils/reverseGeocode';

/**
 * Hook: resolve lat/lng to a readable location name.
 */
export function useLocationName(lat: number | null, lng: number | null): string | null {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    if (lat == null || lng == null) { setName(null); return; }
    let cancelled = false;
    reverseGeocode(lat, lng).then(n => { if (!cancelled) setName(n); });
    return () => { cancelled = true; };
  }, [lat, lng]);
  return name;
}

/**
 * Hook: resolve a "lat,lng" string to a readable location name.
 */
export function useLocationNameFromString(gpsCoords: string | null | undefined): string | null {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    if (!gpsCoords) { setName(null); return; }
    let cancelled = false;
    reverseGeocodeString(gpsCoords).then(n => { if (!cancelled) setName(n); });
    return () => { cancelled = true; };
  }, [gpsCoords]);
  return name;
}
