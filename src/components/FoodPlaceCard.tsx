import { Check, Heart, Navigation, Scale } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  getGoogleMapsDirectionsUrl,
  type FoodPlace,
  type RecommendationResult,
} from '../types.ts';
import { FoodImage } from './FoodImage.tsx';

interface FoodPlaceCardProps {
  place: FoodPlace | RecommendationResult;
  onViewDetails: (slug: string) => void;
  isCompared?: boolean;
  onToggleCompare?: (placeId: number) => void;
}

function isRecommendation(
  place: FoodPlace | RecommendationResult
): place is RecommendationResult {
  return 'recommendationReason' in place;
}

export function FoodPlaceCard({
  place,
  onViewDetails,
  isCompared = false,
  onToggleCompare,
}: FoodPlaceCardProps) {
  const { favoriteIds, toggleFavorite, getEffectiveCoverUrl } = useAuth();
  const isFav = favoriteIds.includes(place.id);
  const rec = isRecommendation(place) ? place : null;
  const coverUrl = getEffectiveCoverUrl('food_place', place.id, place.imageUrl);

  return (
    <article className="group bg-white rounded-xl border border-stone-200/80 overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md">
      {/* 4:3 Image Frame */}
      <div className="relative aspect-[4/3] overflow-hidden bg-[#FFEDD5]/40">
        <button
          type="button"
          onClick={() => onViewDetails(place.slug)}
          className="block w-full h-full text-left"
          aria-label={`View details for ${place.name}`}
        >
          <FoodImage
            src={coverUrl}
            alt={`${place.name} in ${place.locality}`}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </button>

        <button
          type="button"
          onClick={() => void toggleFavorite(place.id)}
          aria-label={
            isFav
              ? `Remove ${place.name} from favorites`
              : `Save ${place.name} to favorites`
          }
          className={`absolute top-3 right-3 w-10 h-10 rounded-full flex items-center justify-center transition-colors shadow-sm ${
            isFav
              ? 'bg-[#F97316] text-white'
              : 'bg-white/95 text-[#57534E] hover:text-[#F97316]'
          }`}
        >
          <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
        </button>
      </div>

      {/* Editorial Body */}
      <div className="p-5 flex-1 flex flex-col">
        {/* Clean unboxed editorial metadata kicker */}
        <div className="flex items-center justify-between gap-2 text-[11px] tracking-[0.04em] uppercase text-[#78716C]">
          <div className="truncate">
            <span className="font-semibold text-[#7C2D12]">
              {place.locality}
            </span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>{place.dietaryType}</span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>{place.isVerified ? 'Verified' : 'Demo Listing'}</span>
          </div>
          {rec && (
            <span className="font-semibold normal-case tracking-normal text-[#EA580C] tabular-nums whitespace-nowrap shrink-0">
              {rec.matchScore}% match
            </span>
          )}
        </div>

        {/* Title */}
        <h3 className="font-display text-xl font-semibold text-[#292524] mt-2 leading-snug tracking-[-0.015em]">
          <button
            type="button"
            onClick={() => onViewDetails(place.slug)}
            className="text-left hover:text-[#EA580C] transition-colors"
          >
            {place.name}
          </button>
        </h3>

        {/* Price & Cuisine Line */}
        <div className="flex items-center justify-between gap-2 mt-2 text-sm">
          <span className="font-semibold text-[#292524] tabular-nums">
            ₹{place.estimatedPricePerPerson}{' '}
            <span className="text-xs font-normal text-[#78716C]">/ person</span>
          </span>
          <span className="text-xs font-medium text-[#78716C] truncate">
            {place.cuisine}
          </span>
        </div>

        {/* Short description */}
        <p className="text-sm text-[#57534E] mt-2.5 line-clamp-2 leading-relaxed">
          {place.shortDescription}
        </p>

        {/* Famous Dishes */}
        <p className="text-xs text-[#57534E] mt-3 leading-relaxed">
          <span className="font-semibold text-[#292524]">Signature dishes: </span>
          {place.famousDishes.slice(0, 3).join(', ')}
        </p>

        {/* Categories as clean inline text */}
        <p className="text-xs text-[#78716C] mt-1.5 truncate">
          {place.categories.slice(0, 4).join(' · ')}
        </p>

        {/* Personalized Recommendation Reason */}
        {rec && (
          <div className="mt-3.5 pt-3 border-t border-stone-100">
            <p className="text-xs text-[#7C2D12] leading-relaxed">
              <span className="font-semibold">Why recommended: </span>
              {rec.recommendationReason}
            </p>
          </div>
        )}

        {/* Action Row */}
        <div className="mt-auto pt-4 flex items-center justify-between gap-2 border-t border-stone-100/80">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onViewDetails(place.slug)}
              className="px-3.5 py-2 rounded-lg bg-[#FFF7ED] text-[#7C2D12] hover:bg-[#F97316] hover:text-white text-xs font-semibold tracking-[0.01em] transition-colors whitespace-nowrap"
            >
              View Details
            </button>
            {onToggleCompare && (
              <button
                type="button"
                onClick={() => onToggleCompare(place.id)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border transition-colors whitespace-nowrap ${
                  isCompared
                    ? 'bg-[#7C2D12] text-white border-[#7C2D12]'
                    : 'bg-white text-[#57534E] border-stone-200 hover:border-[#F97316] hover:text-[#7C2D12]'
                }`}
              >
                {isCompared ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Comparing
                  </>
                ) : (
                  <>
                    <Scale className="w-3.5 h-3.5" />
                    Compare
                  </>
                )}
              </button>
            )}
          </div>
          <a
            href={getGoogleMapsDirectionsUrl(
              place.latitude,
              place.longitude,
              place.name,
              place.googlePlaceId
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#57534E] hover:text-[#EA580C] transition-colors whitespace-nowrap"
          >
            <Navigation className="w-3.5 h-3.5" />
            Directions
          </a>
        </div>
      </div>
    </article>
  );
}
