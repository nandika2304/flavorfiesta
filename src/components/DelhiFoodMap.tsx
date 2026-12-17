import { useCallback, useEffect, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Compass, ExternalLink, MapPin, Navigation, Search } from 'lucide-react';
import {
  getGoogleMapsDirectionsUrl,
  type FoodPlace,
} from '../types.ts';

export interface MapMarkerItem {
  id: string | number;
  name: string;
  locality: string;
  latitude: number;
  longitude: number;
  priceText?: string;
  subtitle?: string;
  slug?: string;
  isLiveGooglePlace?: boolean;
  googlePlaceId?: string | null;
  googleMapsUri?: string;
  rating?: number | null;
  stopNumber?: number;
}

interface DelhiFoodMapProps {
  items: MapMarkerItem[];
  center?: { lat: number; lng: number };
  zoom?: number;
  heightClass?: string;
  onSelectPlace?: (slug: string) => void;
  enableLivePlacesSearch?: boolean;
  liveSearchLocality?: string;
}

const DELHI_CENTER = { lat: 28.6315, lng: 77.2167 };
const BUILD_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
let cachedRuntimeMapsKey: string | null = BUILD_MAPS_API_KEY || null;

function MarkerWithWindow({
  item,
  isActive,
  onOpen,
  onClose,
  onSelectPlace,
}: {
  item: MapMarkerItem;
  isActive: boolean;
  onOpen: () => void;
  onClose: () => void;
  onSelectPlace?: (slug: string) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  const pinBg = item.isLiveGooglePlace
    ? '#7C2D12'
    : item.stopNumber
      ? '#EA580C'
      : '#F97316';
  const pinBorder = item.isLiveGooglePlace ? '#431407' : '#7C2D12';

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: item.latitude, lng: item.longitude }}
        title={item.name}
        onClick={onOpen}
      >
        <Pin
          background={pinBg}
          borderColor={pinBorder}
          glyphColor="#FFFFFF"
          glyph={item.stopNumber ? String(item.stopNumber) : undefined}
          scale={isActive ? 1.2 : 1}
        />
      </AdvancedMarker>
      {isActive && marker && (
        <InfoWindow anchor={marker} maxWidth={270} onCloseClick={onClose}>
          <div className="p-1 text-[#292524] font-sans">
            <p className="text-[11px] font-medium text-[#7C2D12]/80">
              {item.locality}
              {item.isLiveGooglePlace ? ' · Google Maps' : ''}
              {item.priceText ? ` · ${item.priceText}` : ''}
            </p>
            <h4 className="font-semibold text-sm text-[#292524] mt-0.5 leading-snug">
              {item.name}
            </h4>
            {item.subtitle && (
              <p className="text-xs text-[#57534E] mt-1 line-clamp-2">
                {item.subtitle}
              </p>
            )}
            {typeof item.rating === 'number' && (
              <p className="text-xs text-[#7C2D12] font-medium mt-1 tabular-nums">
                Rating: {item.rating.toFixed(1)} / 5
              </p>
            )}
            <div className="flex items-center gap-3 mt-2.5 pt-2 border-t border-stone-200">
              {item.slug && onSelectPlace && !item.isLiveGooglePlace && (
                <button
                  type="button"
                  onClick={() => onSelectPlace(item.slug!)}
                  className="text-xs font-semibold text-[#EA580C] hover:text-[#7C2D12] transition-colors"
                >
                  View Details
                </button>
              )}
              <a
                href={
                  item.googleMapsUri ||
                  getGoogleMapsDirectionsUrl(
                    item.latitude,
                    item.longitude,
                    item.name,
                    item.googlePlaceId
                  )
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#7C2D12] hover:text-[#EA580C] transition-colors"
              >
                <Navigation className="w-3 h-3" />
                Directions
              </a>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

interface LivePlaceResult {
  id?: string;
  displayName?: string;
  location?: { lat: () => number; lng: () => number };
  formattedAddress?: string;
  rating?: number;
  googleMapsURI?: string;
}

function MapViewportController({ items }: { items: MapMarkerItem[] }) {
  const map = useMap();
  const coreLib = useMapsLibrary('core');

  useEffect(() => {
    if (!map || items.length === 0) return;
    if (items.length === 1) {
      map.panTo({ lat: items[0].latitude, lng: items[0].longitude });
      map.setZoom(15);
      return;
    }

    if (!coreLib) return;
    const bounds = new coreLib.LatLngBounds();
    items.forEach((item) => {
      bounds.extend({ lat: item.latitude, lng: item.longitude });
    });
    map.fitBounds(bounds, 56);
  }, [map, coreLib, items]);

  return null;
}

function LivePlacesSearchOverlay({
  locality,
  onResults,
}: {
  locality: string;
  onResults: (places: MapMarkerItem[]) => void;
}) {
  const placesLib = useMapsLibrary('places');
  const [searching, setSearching] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleLiveSearch = useCallback(async () => {
    if (!placesLib) {
      setStatusMessage('Maps Places library is still loading.');
      return;
    }

    setSearching(true);
    setStatusMessage(null);
    try {
      const { Place } = placesLib;
      const area =
        locality && locality !== 'All Delhi' ? `${locality}, Delhi` : 'New Delhi';
      const response = (await Place.searchByText({
        textQuery: `famous food places and restaurants in ${area}`,
        fields: [
          'id',
          'displayName',
          'location',
          'formattedAddress',
          'rating',
          'googleMapsURI',
        ],
        maxResultCount: 8,
        region: 'IN',
        language: 'en',
      })) as { places?: LivePlaceResult[] };

      const mapped: MapMarkerItem[] = (response.places || [])
        .filter((p): p is LivePlaceResult & { location: { lat: () => number; lng: () => number } } =>
          Boolean(p.location)
        )
        .map((p, idx) => ({
          id: `live-${p.id || idx}`,
          name: p.displayName || 'Delhi Food Spot',
          locality: locality || 'Delhi',
          latitude: p.location.lat(),
          longitude: p.location.lng(),
          subtitle: p.formattedAddress || undefined,
          rating: typeof p.rating === 'number' ? p.rating : null,
          googleMapsUri: p.googleMapsURI || undefined,
          isLiveGooglePlace: true,
        }));

      onResults(mapped);
      setStatusMessage(
        mapped.length > 0
          ? `Showing ${mapped.length} live Google Maps spots in ${locality || 'Delhi'}`
          : 'No live spots found for this area right now.'
      );
    } catch (err: unknown) {
      const msg = String(err);
      if (
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('OVER_QUERY_LIMIT') ||
        msg.includes('429') ||
        msg.includes('Quota')
      ) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setStatusMessage('Google Maps quota limit reached for live search.');
      } else {
        setStatusMessage('Unable to fetch live Google Maps places right now.');
      }
    } finally {
      setSearching(false);
    }
  }, [placesLib, locality, onResults]);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white border-b border-stone-200">
      <div className="flex items-center gap-2 text-xs text-[#57534E]">
        <Compass className="w-4 h-4 text-[#EA580C] shrink-0" />
        <span>
          {statusMessage ||
            `Explore ${locality && locality !== 'All Delhi' ? locality : 'Delhi'} pins on Google Maps`}
        </span>
      </div>
      <button
        type="button"
        onClick={handleLiveSearch}
        disabled={searching || !placesLib}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#FFF7ED] text-[#7C2D12] border border-[#FDBA74] hover:bg-[#FFEDD5] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
      >
        <Search className="w-3.5 h-3.5" />
        {searching ? 'Searching Google Maps...' : 'Load Live Google Places'}
      </button>
    </div>
  );
}

export function placeToMarker(place: FoodPlace): MapMarkerItem {
  return {
    id: place.id,
    name: place.name,
    locality: place.locality,
    latitude: place.latitude,
    longitude: place.longitude,
    priceText: `₹${place.estimatedPricePerPerson}/person`,
    subtitle: place.famousDishes.slice(0, 3).join(', '),
    slug: place.slug,
    googlePlaceId: place.googlePlaceId ?? null,
    rating: null,
  };
}

export function DelhiFoodMap({
  items,
  center,
  zoom = 12,
  heightClass = 'h-[480px]',
  onSelectPlace,
  enableLivePlacesSearch = false,
  liveSearchLocality = 'Delhi',
}: DelhiFoodMapProps) {
  const [activeId, setActiveId] = useState<string | number | null>(null);
  const [livePlaces, setLivePlaces] = useState<MapMarkerItem[]>([]);
  const [mapsApiKey, setMapsApiKey] = useState<string>(cachedRuntimeMapsKey || '');

  useEffect(() => {
    if (cachedRuntimeMapsKey) {
      setMapsApiKey(cachedRuntimeMapsKey);
      return;
    }
    let active = true;
    fetch('/api/public-config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { googleMapsApiKey?: string } | null) => {
        const key = (data?.googleMapsApiKey || '').trim();
        if (key) {
          cachedRuntimeMapsKey = key;
          if (active) setMapsApiKey(key);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const combinedItems = [...items, ...livePlaces];
  const initialCenter =
    center ||
    (items.length > 0
      ? { lat: items[0].latitude, lng: items[0].longitude }
      : DELHI_CENTER);

  if (!mapsApiKey) {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-6">
        <div className="flex items-center gap-2 text-[#7C2D12] font-semibold mb-2">
          <MapPin className="w-4 h-4 text-[#F97316]" />
          <span>Delhi Food Map Locations</span>
        </div>
        <p className="text-sm text-[#57534E] mb-4">
          Interactive map tiles require a configured Google Maps API key. You can open direct turn-by-turn directions for any spot below:
        </p>
        <div className="grid sm:grid-cols-2 gap-3">
          {items.slice(0, 6).map((item) => (
            <a
              key={item.id}
              href={getGoogleMapsDirectionsUrl(
                item.latitude,
                item.longitude,
                item.name
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between p-3 rounded-lg border border-stone-200 hover:border-[#F97316] transition-colors"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#292524] truncate">
                  {item.name}
                </p>
                <p className="text-xs text-[#57534E]">{item.locality}</p>
              </div>
              <ExternalLink className="w-4 h-4 text-[#EA580C] shrink-0 ml-2" />
            </a>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl overflow-hidden border border-stone-200 bg-white shadow-sm">
      <APIProvider
        apiKey={mapsApiKey}
        libraries={['marker', 'places']}
        language="en"
        region="IN"
      >
        {enableLivePlacesSearch && (
          <LivePlacesSearchOverlay
            locality={liveSearchLocality}
            onResults={setLivePlaces}
          />
        )}
        <div className={`w-full ${heightClass} relative`}>
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={initialCenter}
            defaultZoom={zoom}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            className="w-full h-full"
          >
            <MapViewportController items={combinedItems} />
            {combinedItems.map((item) => (
              <MarkerWithWindow
                key={item.id}
                item={item}
                isActive={activeId === item.id}
                onOpen={() => setActiveId(item.id)}
                onClose={() => setActiveId(null)}
                onSelectPlace={onSelectPlace}
              />
            ))}
          </GoogleMap>
        </div>
      </APIProvider>
    </div>
  );
}
