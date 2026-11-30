import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  ExternalLink,
  Globe,
  Heart,
  MapPin,
  Navigation,
  Star,
} from 'lucide-react';
import { DelhiFoodMap, placeToMarker } from '../components/DelhiFoodMap.tsx';
import { FoodImage } from '../components/FoodImage.tsx';
import { FoodPlaceCard } from '../components/FoodPlaceCard.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { api } from '../lib/api.ts';
import {
  getGoogleMapsDirectionsUrl,
  getGoogleMapsPlaceUrl,
  type FoodPlace,
} from '../types.ts';

interface PlaceDetailPageProps {
  slug: string;
  onBack: () => void;
  onSelectPlace: (slug: string) => void;
}

export function PlaceDetailPage({
  slug,
  onBack,
  onSelectPlace,
}: PlaceDetailPageProps) {
  const { favoriteIds, toggleFavorite } = useAuth();
  const [place, setPlace] = useState<FoodPlace | null>(null);
  const [nearby, setNearby] = useState<FoodPlace[]>([]);
  const [activePhoto, setActivePhoto] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getFoodPlaceDetail(slug)
      .then((res) => {
        if (!active) return;
        setPlace(res.place);
        setNearby(res.nearby || []);
        setActivePhoto(res.place.imageUrl);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : 'Unable to load food place.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="h-96 rounded-2xl bg-stone-200/70 animate-pulse" />
      </div>
    );
  }

  if (error || !place) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <h2 className="font-display text-2xl font-bold text-[#292524]">
          Food Place Unavailable
        </h2>
        <p className="text-sm text-[#57534E] mt-2">
          {error || 'We could not find that food place.'}
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-5 px-5 py-2.5 rounded-lg bg-[#F97316] text-white text-sm font-semibold"
        >
          Back to Discover
        </button>
      </div>
    );
  }

  const isFav = favoriteIds.includes(place.id);
  const gallery =
    place.galleryImages && place.galleryImages.length > 0
      ? Array.from(new Set([place.imageUrl, ...place.galleryImages]))
      : [place.imageUrl];

  const mapItems = [placeToMarker(place), ...nearby.slice(0, 3).map(placeToMarker)];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#7C2D12] hover:text-[#EA580C] mb-6 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to results
      </button>

      {/* Main Split: Gallery Left + Key Info & CTAs Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Image Gallery */}
        <div className="lg:col-span-7 space-y-3">
          <div className="aspect-[16/11] rounded-2xl overflow-hidden bg-stone-100 border border-stone-200">
            <FoodImage
              src={activePhoto || place.imageUrl}
              alt={place.name}
              className="w-full h-full object-cover"
            />
          </div>
          {gallery.length > 1 && (
            <div className="flex items-center gap-3 overflow-x-auto pb-1">
              {gallery.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setActivePhoto(img)}
                  className={`w-24 h-16 rounded-lg overflow-hidden border-2 shrink-0 transition-all ${
                    activePhoto === img
                      ? 'border-[#F97316]'
                      : 'border-transparent opacity-75 hover:opacity-100'
                  }`}
                >
                  <FoodImage
                    src={img}
                    alt={`${place.name} gallery ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Sticky Details Panel */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-stone-200/90 p-6 sm:p-7">
          <div className="flex items-center justify-between gap-2 text-xs text-[#78716C]">
            <span>
              <strong className="text-[#7C2D12]">{place.locality}</strong>
              {' · '}
              {place.cuisine}
              {' · '}
              {place.isVerified ? 'Verified Listing' : 'Demo Listing'}
            </span>
            {place.isVerified && typeof place.rating === 'number' && (
              <span className="inline-flex items-center gap-1 font-semibold text-[#7C2D12] tabular-nums">
                <Star className="w-3.5 h-3.5 text-[#F97316] fill-[#F97316]" />
                {place.rating.toFixed(1)}
              </span>
            )}
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#292524] mt-2 leading-tight">
            {place.name}
          </h1>

          <p className="text-sm text-[#57534E] mt-3 leading-relaxed">
            {place.description}
          </p>

          {/* Price Breakdown */}
          <div className="mt-5 pt-5 border-t border-stone-100 grid grid-cols-3 gap-3 text-center">
            <div className="p-3 rounded-xl bg-[#FFF7ED]">
              <p className="text-[11px] font-medium text-[#78716C]">
                Est. / Person
              </p>
              <p className="text-lg font-bold text-[#7C2D12] tabular-nums mt-0.5">
                ₹{place.estimatedPricePerPerson}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-stone-50">
              <p className="text-[11px] font-medium text-[#78716C]">
                Min Budget
              </p>
              <p className="text-lg font-bold text-[#292524] tabular-nums mt-0.5">
                ₹{place.minPrice}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-stone-50">
              <p className="text-[11px] font-medium text-[#78716C]">
                Max Spend
              </p>
              <p className="text-lg font-bold text-[#292524] tabular-nums mt-0.5">
                ₹{place.maxPrice}
              </p>
            </div>
          </div>

          {/* Structured Attributes */}
          <dl className="mt-5 space-y-3 text-sm border-t border-stone-100 pt-5">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
              <div>
                <dt className="text-xs font-semibold text-[#78716C]">Address</dt>
                <dd className="text-[#292524]">{place.address}</dd>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
              <div>
                <dt className="text-xs font-semibold text-[#78716C]">
                  Best Time & Opening Hours
                </dt>
                <dd className="text-[#292524]">
                  {place.isVerified && place.openingHours
                    ? place.openingHours
                    : `Best visited for ${place.mealTime} (Hours shown once verified)`}
                </dd>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <dt className="text-xs font-semibold text-[#78716C]">
                  Dietary Info
                </dt>
                <dd className="text-[#292524] font-medium">
                  {place.dietaryType}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-[#78716C]">
                  Atmosphere
                </dt>
                <dd className="text-[#292524] font-medium">
                  {place.atmosphere}
                </dd>
              </div>
            </div>
          </dl>

          {/* Famous Dishes */}
          <div className="mt-5 pt-5 border-t border-stone-100">
            <h2 className="font-sans text-xs font-semibold text-[#7C2D12] uppercase tracking-wider mb-2">
              Famous Dishes to Try
            </h2>
            <p className="text-sm font-medium text-[#292524] leading-relaxed">
              {place.famousDishes.join(' · ')}
            </p>
            <p className="text-xs text-[#78716C] mt-2">
              Categories: {place.categories.join(' · ')}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="mt-6 pt-5 border-t border-stone-100 flex flex-wrap items-center gap-3">
            <a
              href={getGoogleMapsDirectionsUrl(
                place.latitude,
                place.longitude,
                place.name
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 px-4 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Navigation className="w-4 h-4" />
              Get Directions
            </a>

            <button
              type="button"
              onClick={() => void toggleFavorite(place.id)}
              className={`px-4 py-2.5 rounded-lg border text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                isFav
                  ? 'bg-[#7C2D12] text-white border-[#7C2D12]'
                  : 'bg-white text-[#7C2D12] border-stone-300 hover:border-[#F97316]'
              }`}
            >
              <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
              {isFav ? 'Saved' : 'Save'}
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs">
            <a
              href={getGoogleMapsPlaceUrl(
                place.latitude,
                place.longitude,
                place.name
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#7C2D12] hover:text-[#EA580C]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open in Google Maps
            </a>
            {place.website && (
              <a
                href={place.website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#7C2D12] hover:text-[#EA580C]"
              >
                <Globe className="w-3.5 h-3.5" />
                Visit Website
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Location Map Section */}
      <section className="mt-14 pt-10 border-t border-stone-200/80">
        <div className="mb-5">
          <h2 className="font-display text-2xl font-bold text-[#292524]">
            Location & Neighbourhood Map
          </h2>
          <p className="text-sm text-[#57534E] mt-1">
            View {place.name} alongside nearby Delhi food stops.
          </p>
        </div>
        <DelhiFoodMap
          items={mapItems}
          center={{ lat: place.latitude, lng: place.longitude }}
          zoom={14}
          heightClass="h-[420px]"
          onSelectPlace={onSelectPlace}
          enableLivePlacesSearch={true}
          liveSearchLocality={place.locality}
        />
      </section>

      {/* Nearby Famous Food Places */}
      {nearby.length > 0 && (
        <section className="mt-14 pt-10 border-t border-stone-200/80">
          <div className="mb-6">
            <h2 className="font-display text-2xl font-bold text-[#292524]">
              Nearby Food Places
            </h2>
            <p className="text-sm text-[#57534E] mt-1">
              Pair your visit with these nearby stops around {place.locality}.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {nearby.map((item) => (
              <div key={item.id} className="space-y-1.5">
                {typeof item.distanceKm === 'number' && (
                  <p className="text-xs font-semibold text-[#7C2D12] tabular-nums">
                    {item.distanceKm} km away
                  </p>
                )}
                <FoodPlaceCard place={item} onViewDetails={onSelectPlace} />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
