import { isUsableLocation } from './locationEvidence';
import { reportFailure } from './fieldworkDiagnostics';

export interface AddressSuggestion {
  displayName: string;
  mainText: string;
  secondaryText: string;
  lat: number;
  lng: number;
}

function coordinates(lat: unknown, lng: unknown): { lat: number; lng: number } | null {
  const number = (value: unknown) => typeof value === 'number' ? value
    : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  const latitude = number(lat), longitude = number(lng);
  // Address lookup suggests a pin; it is not GPS evidence. Never substitute a
  // city-center coordinate when the upstream service omits its coordinates.
  return isUsableLocation(latitude, longitude, 1) ? {lat: latitude, lng: longitude} : null;
}

export async function geocodeAddress(address: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}`);
    if (!response.ok) throw new Error('Geocoding service unavailable');
    const data: unknown = await response.json();
    if (!Array.isArray(data)) return null;
    for (const item of data) {
      const point = coordinates(item?.lat, item?.lon);
      if (point) return point;
    }
  } catch (error) {
    reportFailure('GEOCODING', error, 'Alamat belum dapat ditemukan.');
  }
  return null;
}

export async function reverseGeocode(lat: number, lng: number): Promise<string | null> {
  if (!coordinates(lat, lng)) return null;
  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16`);
    if (!response.ok) throw new Error('Reverse geocoding service unavailable');
    const data = await response.json();
    if (typeof data?.display_name === 'string' && data.display_name.trim()) return data.display_name;
  } catch (error) {
    reportFailure('REVERSE_GEOCODING', error, 'Alamat lokasi belum dapat ditemukan.');
  }
  return null;
}

/** Suggestions are confirmed by the user; neither a result nor a search bias is GPS evidence. */
export async function searchAddressSuggestions(query: string): Promise<AddressSuggestion[]> {
  const cleanQ = query.trim();
  if (!cleanQ || cleanQ.length < 3) return [];

  // Existing geocoding provider; fallback only when no valid suggestions were returned.
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(cleanQ)}&addressdetails=1&limit=6&countrycodes=id`;
    const res = await fetch(url, { headers: { 'Accept-Language': 'id,en' } });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        const suggestions = data.flatMap((item: any): AddressSuggestion[] => {
          const point = coordinates(item?.lat, item?.lon);
          if (!point || typeof item?.display_name !== 'string' || !item.display_name.trim()) return [];
          const parts = item.display_name.split(/,\s*/);
          return [{
            displayName: item.display_name,
            mainText: parts[0] || cleanQ,
            secondaryText: parts.slice(1, 5).join(', ') || item.display_name,
            ...point,
          }];
        });
        if (suggestions.length) return suggestions;
      }
    }
  } catch {
    // Fall through to the alternative provider without logging the query or raw response.
  }

  try {
    // Coordinates here are only a search bias supplied to the geocoder, never a result.
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(cleanQ)}&limit=6&lat=-6.200000&lon=106.816666`;
    const res = await fetch(photonUrl);
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json?.features)) {
        return json.features.flatMap((f: any): AddressSuggestion[] => {
          const p = f?.properties || {};
          const coords = f?.geometry?.coordinates;
          if (!Array.isArray(coords) || coords.length < 2 || f.geometry.type !== 'Point') return [];
          const point = coordinates(coords[1], coords[0]);
          if (!point) return [];
          const mainText = p.name || cleanQ;
          const secondaryText = [p.street, p.district, p.city || p.county, p.state].filter(Boolean).join(', ');
          return [{
            displayName: [mainText, secondaryText].filter(Boolean).join(', '),
            mainText,
            secondaryText: secondaryText || mainText,
            ...point,
          }];
        });
      }
    }
  } catch {
    // Return an honest empty result, not a fabricated pin on failure.
  }
  return [];
}
