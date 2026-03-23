import { useRef, useState } from 'react';
import { Autocomplete, useJsApiLoader } from '@react-google-maps/api';
import { Search } from 'lucide-react';

export interface PlaceResult {
  name: string;
  address: string;
  city: string;
  gpsCoords: string;
  pinCode: string;
  phone: string;
}

interface PlacesAutocompleteProps {
  onPlaceSelect: (place: PlaceResult) => void;
  placeholder?: string;
  disabled?: boolean;
}

const MAPS_LIBRARIES: ('places' | 'geometry' | 'drawing' | 'visualization')[] = ['places'];

export default function PlacesAutocomplete({
  onPlaceSelect,
  placeholder = 'Search for a salon on Google Maps...',
  disabled = false,
}: PlacesAutocompleteProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_KEY ?? '';
  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: apiKey,
    id: 'google-map-script',
    libraries: MAPS_LIBRARIES,
  });

  const autocompleteRef = useRef<google.maps.places.Autocomplete | null>(null);
  const [inputValue, setInputValue] = useState('');

  const onLoad = (autocomplete: google.maps.places.Autocomplete) => {
    autocompleteRef.current = autocomplete;
  };

  const onPlaceChanged = () => {
    const place = autocompleteRef.current?.getPlace();
    if (!place || !place.geometry?.location) return;

    const lat = place.geometry.location.lat();
    const lng = place.geometry.location.lng();

    let city = '';
    let pinCode = '';
    if (place.address_components) {
      for (const comp of place.address_components) {
        if (comp.types.includes('locality')) city = comp.long_name;
        else if (!city && comp.types.includes('administrative_area_level_2')) city = comp.long_name;
        if (comp.types.includes('postal_code')) pinCode = comp.long_name;
      }
    }

    const result: PlaceResult = {
      name: place.name ?? '',
      address: place.formatted_address ?? '',
      city,
      gpsCoords: `${lat},${lng}`,
      pinCode,
      phone: place.formatted_phone_number ?? '',
    };

    setInputValue(place.name ?? '');
    onPlaceSelect(result);
  };

  if (!apiKey || loadError) {
    return (
      <div className="w-full border border-dashed border-[#e0e0e0] rounded-[8px] px-3.5 py-2.5 text-[13px] text-[#9e9e9e] bg-[#fafafa] flex items-center gap-2">
        <Search className="size-4 text-[#bdbdbd]" />
        Google Maps unavailable — switch to Manual Entry
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div className="w-full border border-[#e0e0e0] rounded-[8px] px-3.5 py-2.5 text-[13px] text-[#bdbdbd] bg-[#fafafa] animate-pulse">
        Loading Maps...
      </div>
    );
  }

  return (
    <Autocomplete
      onLoad={onLoad}
      onPlaceChanged={onPlaceChanged}
      options={{
        componentRestrictions: { country: 'in' },
        types: ['establishment'],
        fields: ['name', 'formatted_address', 'geometry.location', 'address_components', 'formatted_phone_number'],
      }}
    >
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#bdbdbd] pointer-events-none" />
        <input
          type="text"
          placeholder={placeholder}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          disabled={disabled}
          className="w-full border border-[#e0e0e0] rounded-[8px] pl-10 pr-3.5 py-2.5 text-[14px] text-[#212121] placeholder:text-[#bdbdbd] outline-none focus:border-[#e91e63] transition-colors"
        />
      </div>
    </Autocomplete>
  );
}
