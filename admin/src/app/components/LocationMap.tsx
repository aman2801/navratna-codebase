import React, { useState, useCallback, useRef } from 'react';
import {
  GoogleMap,
  Marker,
  InfoWindow,
  useJsApiLoader,
} from '@react-google-maps/api';

export interface MapMarker {
  position: { lat: number; lng: number };
  label?: string;
  color?: 'red' | 'blue' | 'green' | 'orange' | 'grey';
  title?: string;
  infoContent?: string;
}

interface LocationMapProps {
  markers: MapMarker[];
  height?: number;
  showInfoWindows?: boolean;
  center?: { lat: number; lng: number };
  zoom?: number;
}

const COLOR_ICON: Record<string, string> = {
  red: 'https://maps.google.com/mapfiles/ms/icons/red-dot.png',
  blue: 'https://maps.google.com/mapfiles/ms/icons/blue-dot.png',
  green: 'https://maps.google.com/mapfiles/ms/icons/green-dot.png',
  orange: 'https://maps.google.com/mapfiles/ms/icons/orange-dot.png',
  grey: 'https://maps.google.com/mapfiles/ms/icons/grey.png',
};

const INDIA_CENTER = { lat: 20.5937, lng: 78.9629 };

const MAPS_LIBRARIES: ('places' | 'geometry' | 'drawing' | 'visualization')[] = ['places'];

export default function LocationMap({
  markers,
  height = 300,
  showInfoWindows = true,
  center,
  zoom,
}: LocationMapProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_KEY ?? '';

  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: apiKey,
    id: 'google-map-script',
    libraries: MAPS_LIBRARIES,
  });

  const mapRef = useRef<google.maps.Map | null>(null);
  const [activeMarker, setActiveMarker] = useState<number | null>(null);

  const validMarkers = markers.filter(
    m =>
      m.position &&
      typeof m.position.lat === 'number' &&
      typeof m.position.lng === 'number' &&
      !isNaN(m.position.lat) &&
      !isNaN(m.position.lng)
  );

  const onLoad = useCallback(
    (map: google.maps.Map) => {
      mapRef.current = map;
      if (validMarkers.length > 1) {
        const bounds = new window.google.maps.LatLngBounds();
        validMarkers.forEach(m => bounds.extend(m.position));
        map.fitBounds(bounds);
      } else if (validMarkers.length === 1) {
        map.setCenter(validMarkers[0].position);
        map.setZoom(15);
      }
    },
    [validMarkers]
  );

  const containerStyle = {
    width: '100%',
    height: `${height}px`,
    borderRadius: '8px',
  };

  if (!apiKey) {
    return (
      <div
        style={{
          height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#f3f4f6',
          borderRadius: 8,
          color: '#9ca3af',
          fontSize: 14,
        }}
      >
        Maps API key not configured
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        style={{
          height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#fef2f2',
          borderRadius: 8,
          color: '#ef4444',
          fontSize: 14,
        }}
      >
        Map could not load
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div
        style={{
          height,
          background: '#e5e7eb',
          borderRadius: 8,
          animation: 'pulse 1.5s ease-in-out infinite',
        }}
      />
    );
  }

  if (validMarkers.length === 0) {
    return (
      <div
        style={{
          height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#f3f4f6',
          borderRadius: 8,
          color: '#9ca3af',
          fontSize: 14,
        }}
      >
        No location data available
      </div>
    );
  }

  const mapCenter =
    center ?? (validMarkers.length === 1 ? validMarkers[0].position : INDIA_CENTER);
  const mapZoom = zoom ?? (validMarkers.length === 1 ? 15 : 12);

  return (
    <GoogleMap
      mapContainerStyle={containerStyle}
      center={mapCenter}
      zoom={mapZoom}
      onLoad={onLoad}
      options={{ streetViewControl: false, mapTypeControl: false }}
    >
      {validMarkers.map((marker, idx) => (
        <Marker
          key={idx}
          position={marker.position}
          title={marker.title}
          icon={COLOR_ICON[marker.color ?? 'red']}
          onClick={() => showInfoWindows && setActiveMarker(idx)}
        >
          {showInfoWindows && activeMarker === idx && marker.infoContent && (
            <InfoWindow onCloseClick={() => setActiveMarker(null)}>
              <div
                dangerouslySetInnerHTML={{ __html: marker.infoContent }}
                style={{ fontSize: 13, lineHeight: 1.5, maxWidth: 200 }}
              />
            </InfoWindow>
          )}
        </Marker>
      ))}
    </GoogleMap>
  );
}
