import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  Clock,
  ExternalLink,
  Globe,
  Heart,
  Image as ImageIcon,
  MapPin,
  MessageSquare,
  Navigation,
  Scale,
  ShoppingBag,
  Star,
  Store,
  Utensils,
} from 'lucide-react';
import { CoverImageCustomizerModal } from '../components/CoverImageCustomizerModal.tsx';
import { DelhiFoodMap, placeToMarker } from '../components/DelhiFoodMap.tsx';
import { FoodImage } from '../components/FoodImage.tsx';
import { FoodPlaceCard } from '../components/FoodPlaceCard.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { api } from '../lib/api.ts';
import {
  ASSET_IMAGE_OPTIONS,
  deriveDishPriceList,
  getGoogleMapsDirectionsUrl,
  getGoogleMapsPlaceUrl,
  type CommunityReview,
  type CommunityReviewSummary,
  type FoodPlace,
  type GooglePlaceLiveData,
} from '../types.ts';

interface PlaceDetailPageProps {
  slug: string;
  onBack: () => void;
  onSelectPlace: (slug: string) => void;
  compareIds?: number[];
  onToggleCompare?: (placeId: number) => void;
  onCoverUpdated?: () => void;
}

function isSafeExternalUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSafeImageSrc(url: string | null | undefined): url is string {
  if (!url) return false;
  if (url.startsWith('/src/assets/')) return true;
  return isSafeExternalUrl(url);
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function StarRow({
  rating,
  size = 'sm',
}: {
  rating: number;
  size?: 'sm' | 'md';
}) {
  const rounded = Math.round(rating);
  const iconClass = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={`${rating.toFixed(1)} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${iconClass} ${
            star <= rounded
              ? 'text-[#F97316] fill-[#F97316]'
              : 'text-stone-300'
          }`}
        />
      ))}
    </span>
  );
}

export function PlaceDetailPage({
  slug,
  onBack,
  onSelectPlace,
  compareIds = [],
  onToggleCompare,
  onCoverUpdated,
}: PlaceDetailPageProps) {
  const {
    appUser,
    firebaseUser,
    favoriteIds,
    toggleFavorite,
    getToken,
    getEffectiveCoverUrl,
    hasCustomCover,
  } = useAuth();

  const [place, setPlace] = useState<FoodPlace | null>(null);
  const [nearby, setNearby] = useState<FoodPlace[]>([]);
  const [activePhoto, setActivePhoto] = useState<string>('');
  const [showCoverModal, setShowCoverModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Live Google Places API (New) data — strictly separate from community reviews
  const [googleData, setGoogleData] = useState<GooglePlaceLiveData | null>(
    null
  );
  const [googleLoading, setGoogleLoading] = useState(true);

  // Flavor Fiesta Community Reviews — strictly separate from Google ratings
  const [reviewSort, setReviewSort] = useState<'recent' | 'highest' | 'lowest'>(
    'recent'
  );
  const [communityData, setCommunityData] =
    useState<CommunityReviewSummary | null>(null);
  const [reviewsLoading, setReviewsLoading] = useState(true);

  // Community review submission form state
  const [authorName, setAuthorName] = useState('');
  const [ratingInput, setRatingInput] = useState(5);
  const [commentInput, setCommentInput] = useState('');
  const [dishImageUrl, setDishImageUrl] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSuccess, setReviewSuccess] = useState<string | null>(null);
  const [pendingPreview, setPendingPreview] = useState<CommunityReview | null>(
    null
  );

  // Prefill reviewer display name if signed in
  useEffect(() => {
    const defaultName =
      appUser?.displayName || firebaseUser?.displayName || '';
    if (defaultName && !authorName) {
      setAuthorName(defaultName);
    }
  }, [appUser?.displayName, firebaseUser?.displayName, authorName]);

  // Fetch core food place + live Google Places data on slug change
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setGoogleLoading(true);
    setGoogleData(null);
    setPendingPreview(null);
    setReviewSuccess(null);
    setReviewError(null);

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

    api
      .getFoodPlaceGoogleDetails(slug)
      .then((res) => {
        if (!active) return;
        setGoogleData(res.google);
      })
      .catch(() => {
        if (!active) return;
        setGoogleData({
          available: false,
          placeId: null,
          rating: null,
          userRatingCount: null,
          googleMapsUri: null,
          reviewsUri: null,
          reviews: [],
          lastUpdatedAt: null,
          message: 'Google rating unavailable.',
        });
      })
      .finally(() => {
        if (active) setGoogleLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  // Fetch Flavor Fiesta Community Reviews (re-runs on slug or sort change)
  const loadCommunityReviews = useCallback(async () => {
    setReviewsLoading(true);
    try {
      const data = await api.getFoodPlaceReviews(slug, reviewSort);
      setCommunityData(data);
    } catch {
      setCommunityData({ averageRating: null, totalReviews: 0, reviews: [] });
    } finally {
      setReviewsLoading(false);
    }
  }, [slug, reviewSort]);

  useEffect(() => {
    void loadCommunityReviews();
  }, [loadCommunityReviews]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError(null);
    setReviewSuccess(null);

    const trimmedName = authorName.trim();
    const trimmedComment = commentInput.trim();
    const trimmedImage = dishImageUrl.trim();

    if (trimmedName.length < 2) {
      setReviewError('Please enter your name (at least 2 characters).');
      return;
    }
    if (trimmedComment.length < 10) {
      setReviewError(
        'Please share a little more detail in your review (at least 10 characters).'
      );
      return;
    }
    if (trimmedImage && !isSafeImageSrc(trimmedImage)) {
      setReviewError(
        'Dish image must be a valid https:// URL or one of the gallery presets.'
      );
      return;
    }

    setSubmittingReview(true);
    try {
      const token = await getToken();
      const res = await api.submitCommunityReview(
        slug,
        {
          authorName: trimmedName,
          rating: ratingInput,
          comment: trimmedComment,
          dishImageUrl: trimmedImage || undefined,
        },
        token
      );
      setReviewSuccess(
        res.message ||
          'Thank you! Your Flavor Fiesta review has been submitted and is pending moderation.'
      );
      setPendingPreview(res.review);
      setCommentInput('');
      setDishImageUrl('');
      setRatingInput(5);
    } catch (err: unknown) {
      setReviewError(
        err instanceof Error
          ? err.message
          : 'Unable to submit your review right now.'
      );
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
        <div className="h-[420px] rounded-2xl bg-stone-200/70 animate-pulse" />
        <div className="h-32 rounded-2xl bg-stone-200/60 animate-pulse" />
      </div>
    );
  }

  if (error || !place) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <h2 className="font-display text-2xl font-semibold text-[#292524]">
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
  const isCompared = compareIds.includes(place.id);
  const effectiveCoverUrl = getEffectiveCoverUrl(
    'food_place',
    place.id,
    place.imageUrl
  );
  const gallery =
    place.galleryImages && place.galleryImages.length > 0
      ? Array.from(new Set([effectiveCoverUrl, ...place.galleryImages]))
      : [effectiveCoverUrl];

  const dishPrices = deriveDishPriceList(place);
  const hasExplicitDishPrices = Boolean(
    place.famousDishPrices && place.famousDishPrices.length > 0
  );

  const googleMapsUrl =
    (isSafeExternalUrl(googleData?.googleMapsUri)
      ? googleData?.googleMapsUri
      : null) ||
    getGoogleMapsPlaceUrl(
      place.latitude,
      place.longitude,
      place.name,
      place.googlePlaceId
    );

  const googleReviewsUrl =
    (isSafeExternalUrl(googleData?.reviewsUri)
      ? googleData?.reviewsUri
      : null) || googleMapsUrl;

  const directionsUrl =
    (isSafeExternalUrl(googleData?.directionsUri)
      ? googleData?.directionsUri
      : null) ||
    getGoogleMapsDirectionsUrl(
      place.latitude,
      place.longitude,
      place.name,
      place.googlePlaceId
    );

  const hasLiveGoogleRating = Boolean(
    googleData?.available && typeof googleData.rating === 'number'
  );

  const officialSiteUrl = isSafeExternalUrl(place.officialWebsiteUrl)
    ? place.officialWebsiteUrl
    : isSafeExternalUrl(place.website)
      ? place.website
      : null;

  const orderingLinks = [
    isSafeExternalUrl(place.zomatoUrl)
      ? {
          id: 'zomato',
          label: 'Order on Zomato',
          sublabel: 'Delivery & Menu on Zomato',
          href: place.zomatoUrl,
          bgClass: 'bg-[#E23744] hover:bg-[#C62834] text-white',
          icon: ShoppingBag,
        }
      : null,
    isSafeExternalUrl(place.swiggyUrl)
      ? {
          id: 'swiggy',
          label: 'Order on Swiggy',
          sublabel: 'Delivery & Menu on Swiggy',
          href: place.swiggyUrl,
          bgClass: 'bg-[#FC8019] hover:bg-[#E56D0B] text-white',
          icon: ShoppingBag,
        }
      : null,
    officialSiteUrl
      ? {
          id: 'website',
          label: 'Restaurant Official Website',
          sublabel: 'Visit Official Restaurant Site',
          href: officialSiteUrl,
          bgClass: 'bg-[#7C2D12] hover:bg-[#5E210C] text-white',
          icon: Globe,
        }
      : null,
    isSafeExternalUrl(place.onlineOrderingUrl)
      ? {
          id: 'direct',
          label: 'Direct Online Ordering',
          sublabel: 'Order Directly from the Kitchen',
          href: place.onlineOrderingUrl,
          bgClass: 'bg-[#EA580C] hover:bg-[#C2410C] text-white',
          icon: Store,
        }
      : null,
  ].filter((item): item is NonNullable<typeof item> => Boolean(item));

  const mapItems = [
    placeToMarker(place),
    ...nearby.slice(0, 3).map(placeToMarker),
  ];

  return (
    <article className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      {/* Top Bar: Back Link & Save Button */}
      <div className="flex items-center justify-between gap-4 mb-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#7C2D12] hover:text-[#EA580C] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to results
        </button>

        <div className="flex items-center gap-2.5">
          {onToggleCompare && (
            <button
              type="button"
              onClick={() => onToggleCompare(place.id)}
              className={`px-4 py-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                isCompared
                  ? 'bg-[#F97316] text-white border-[#F97316]'
                  : 'bg-white text-[#7C2D12] border-stone-300 hover:border-[#F97316]'
              }`}
            >
              {isCompared ? (
                <>
                  <Check className="w-4 h-4" />
                  In Comparison
                </>
              ) : (
                <>
                  <Scale className="w-4 h-4" />
                  Compare
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => void toggleFavorite(place.id)}
            className={`px-4 py-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
              isFav
                ? 'bg-[#7C2D12] text-white border-[#7C2D12]'
                : 'bg-white text-[#7C2D12] border-stone-300 hover:border-[#F97316]'
            }`}
          >
            <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
            {isFav ? 'Saved to Favourites' : 'Save Place'}
          </button>
        </div>
      </div>

      {/* 1. Large, high-quality food-place cover image */}
      <section aria-label="Food place photography" className="space-y-3">
        <div className="relative aspect-[16/9] sm:aspect-[21/10] rounded-2xl overflow-hidden bg-stone-100 border border-stone-200/90 shadow-sm">
          <FoodImage
            src={
              activePhoto && activePhoto !== place.imageUrl
                ? activePhoto
                : effectiveCoverUrl
            }
            alt={`${place.name} in ${place.locality}, Delhi`}
            className="w-full h-full object-cover"
          />
          <button
            type="button"
            onClick={() => setShowCoverModal(true)}
            className="absolute bottom-3.5 right-3.5 px-3.5 py-2 rounded-xl bg-white/95 hover:bg-white text-[#7C2D12] text-xs font-semibold inline-flex items-center gap-1.5 shadow-md border border-[#7C2D12]/15 transition cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 text-[#F97316]" />
            Customize Cover Image
          </button>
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
                  alt={`${place.name} view ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 2. Food-place name and short description */}
      <header className="mt-8 pb-7 border-b border-stone-200/80">
        <p className="text-[11px] uppercase tracking-[0.16em] font-semibold text-[#7C2D12]">
          {place.locality}
          <span className="mx-2 text-stone-400" aria-hidden="true">
            ·
          </span>
          <span className="text-[#57534E]">
            {place.isVerified ? 'Verified Listing' : 'Demo Listing'}
          </span>
        </p>

        <h1 className="font-display text-3xl sm:text-5xl font-semibold text-[#292524] mt-2.5 leading-[1.1] tracking-[-0.02em]">
          {place.name}
        </h1>

        <p className="text-base sm:text-lg text-[#57534E] mt-3.5 max-w-3xl leading-relaxed">
          {place.shortDescription}
        </p>
      </header>

      {/* 3. Location and address */}
      <section className="py-6 border-b border-stone-200/80">
        <div className="flex items-start gap-3">
          <MapPin className="w-5 h-5 text-[#F97316] shrink-0 mt-0.5" />
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#78716C]">
              Location &amp; Address
            </p>
            <p className="text-base font-medium text-[#292524] mt-1">
              {googleData?.formattedAddress || place.address}
            </p>
            <p className="text-xs text-[#78716C] mt-0.5">
              {place.locality}, New Delhi
            </p>
          </div>
        </div>
      </section>

      {/* 4. Google rating and total Google reviews */}
      <section
        aria-label="Google Maps Rating"
        className="py-7 border-b border-stone-200/80"
      >
        <div className="bg-white rounded-2xl border border-stone-200/90 p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#7C2D12]">
              Google Rating
            </p>

            {googleLoading ? (
              <div className="mt-2 h-8 w-56 rounded-lg bg-stone-100 animate-pulse" />
            ) : hasLiveGoogleRating && googleData ? (
              <div className="mt-2 space-y-1.5">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-display text-2xl sm:text-3xl font-semibold text-[#292524] tabular-nums">
                    Google Rating: {googleData.rating!.toFixed(1)}/5
                  </span>
                  <StarRow rating={googleData.rating!} size="md" />
                </div>
                <p className="text-sm text-[#57534E] tabular-nums">
                  Based on{' '}
                  <strong className="text-[#292524]">
                    {(googleData.userRatingCount ?? 0).toLocaleString('en-IN')}
                  </strong>{' '}
                  Google reviews.
                </p>
                {googleData.lastUpdatedAt && (
                  <p className="text-xs text-[#78716C]">
                    Last updated {formatDateTime(googleData.lastUpdatedAt)} via
                    Google Maps
                  </p>
                )}
              </div>
            ) : (
              <div className="mt-2 space-y-1">
                <p className="font-display text-xl font-semibold text-[#57534E]">
                  Google rating unavailable
                </p>
                <p className="text-xs text-[#78716C]">
                  {googleData?.message ||
                    'Live Google ratings appear once a verified Google Place ID is linked for this business.'}
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-lg bg-[#7C2D12] hover:bg-[#EA580C] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <MapPin className="w-3.5 h-3.5" />
              View on Google Maps
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </a>
            <a
              href={googleReviewsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-lg bg-[#FFF7ED] hover:bg-[#FFEDD5] text-[#7C2D12] border border-[#FDBA74] text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Read Google Reviews
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </a>
          </div>
        </div>
      </section>

      {/* 5. Estimated price per person */}
      <section className="py-7 border-b border-stone-200/80">
        <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#7C2D12] mb-4">
          Estimated Price Per Person
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-white border border-stone-200/90">
            <p className="text-xs font-medium text-[#78716C]">
              Estimated / Person
            </p>
            <p className="font-display text-3xl font-semibold text-[#7C2D12] tabular-nums mt-1">
              ₹{place.estimatedPricePerPerson}
            </p>
          </div>
          <div className="p-5 rounded-2xl bg-white border border-stone-200/90">
            <p className="text-xs font-medium text-[#78716C]">
              Minimum Budget
            </p>
            <p className="font-display text-3xl font-semibold text-[#292524] tabular-nums mt-1">
              ₹{place.minPrice}
            </p>
          </div>
          <div className="p-5 rounded-2xl bg-white border border-stone-200/90">
            <p className="text-xs font-medium text-[#78716C]">
              Typical Upper Spend
            </p>
            <p className="font-display text-3xl font-semibold text-[#292524] tabular-nums mt-1">
              ₹{place.maxPrice}
            </p>
          </div>
        </div>
      </section>

      {/* 6. Famous dishes with individual prices */}
      <section className="py-8 border-b border-stone-200/80">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#EA580C]">
              Signature Menu Highlights
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#292524] mt-1">
              Famous Dishes &amp; Prices
            </h2>
          </div>
          <p className="text-xs text-[#78716C]">
            {hasExplicitDishPrices
              ? 'Listed dish prices (subject to seasonal menu updates)'
              : 'Estimated dish prices based on locality budget range'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-stone-200/90 divide-y divide-stone-100">
          {dishPrices.map((dish, idx) => (
            <div
              key={`${dish.name}-${idx}`}
              className="px-5 py-4 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Utensils className="w-4 h-4 text-[#F97316] shrink-0" />
                <span className="font-medium text-sm sm:text-base text-[#292524] truncate">
                  {dish.name}
                </span>
              </div>
              <span className="font-semibold text-sm sm:text-base text-[#7C2D12] tabular-nums whitespace-nowrap shrink-0">
                ₹{dish.price}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 7. Cuisine and food categories */}
      <section className="py-7 border-b border-stone-200/80">
        <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#7C2D12] mb-4">
          Cuisine &amp; Food Categories
        </p>
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 bg-white rounded-2xl border border-stone-200/90 p-6">
          <div>
            <dt className="text-xs font-medium text-[#78716C]">Cuisine</dt>
            <dd className="text-base font-semibold text-[#292524] mt-1">
              {place.cuisine}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#78716C]">
              Dietary Preference
            </dt>
            <dd className="text-base font-semibold text-[#292524] mt-1">
              {place.dietaryType}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#78716C]">Atmosphere</dt>
            <dd className="text-base font-semibold text-[#292524] mt-1">
              {place.atmosphere}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#78716C]">Categories</dt>
            <dd className="text-sm font-medium text-[#57534E] mt-1 leading-relaxed">
              {place.categories.join(' · ')}
            </dd>
          </div>
        </dl>
      </section>

      {/* 8. Opening hours (if verified) */}
      <section className="py-7 border-b border-stone-200/80">
        <div className="flex items-start gap-3">
          <Clock className="w-5 h-5 text-[#F97316] shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#7C2D12]">
              Opening Hours
            </p>
            {googleData?.openingHoursText &&
            googleData.openingHoursText.length > 0 ? (
              <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1.5 text-sm text-[#292524]">
                {googleData.openingHoursText.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            ) : place.isVerified && place.openingHours ? (
              <p className="text-base font-medium text-[#292524] mt-1">
                {place.openingHours}
              </p>
            ) : (
              <p className="text-sm text-[#57534E] mt-1">
                Opening hours will be displayed once verified for this food
                place. Recommended meal time:{' '}
                <strong className="text-[#292524]">{place.mealTime}</strong>.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* 9. Google Maps location and directions button */}
      <section className="py-9 border-b border-stone-200/80">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-5">
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#EA580C]">
              Google Maps Location
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#292524] mt-1">
              Location &amp; Directions
            </h2>
            <p className="text-sm text-[#57534E] mt-1">
              Explore {place.name} and nearby food spots in {place.locality}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Navigation className="w-4 h-4" />
              Get Directions
            </a>
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-lg bg-white border border-stone-300 hover:border-[#F97316] text-[#7C2D12] text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4" />
              View on Google Maps
            </a>
          </div>
        </div>

        <DelhiFoodMap
          items={mapItems}
          center={{ lat: place.latitude, lng: place.longitude }}
          zoom={15}
          heightClass="h-[400px]"
          onSelectPlace={onSelectPlace}
          enableLivePlacesSearch={true}
          liveSearchLocality={place.locality}
        />
      </section>

      {/* 10. About the food place */}
      <section className="py-9 border-b border-stone-200/80">
        <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#EA580C]">
          Editorial Story
        </p>
        <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#292524] mt-1">
          About {place.name}
        </h2>
        <p className="text-base text-[#57534E] mt-4 leading-[1.8] max-w-3xl whitespace-pre-line">
          {place.description}
        </p>
      </section>

      {/* 11. Google Reviews section */}
      <section
        aria-label="Google Reviews"
        className="py-10 border-b border-stone-200/80"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#7C2D12]">
              Google Maps Reviews
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#292524] mt-1">
              Google Reviews
            </h2>
            <p className="text-xs text-[#78716C] mt-1">
              Displayed directly from Google Maps with reviewer attribution.
              Ratings here are strictly separate from Flavor Fiesta community
              reviews.
            </p>
          </div>
          <a
            href={googleReviewsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#EA580C] hover:text-[#7C2D12] transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            Read more reviews on Google Maps
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>

        {googleLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-36 rounded-xl bg-stone-200/60 animate-pulse" />
            <div className="h-36 rounded-xl bg-stone-200/60 animate-pulse" />
          </div>
        ) : googleData?.available && googleData.reviews.length > 0 ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {googleData.reviews.map((rev, idx) => (
                <div
                  key={`${rev.authorName}-${idx}`}
                  className="bg-white rounded-2xl border border-stone-200/90 p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {isSafeExternalUrl(rev.authorPhotoUri) ? (
                          <img
                            src={rev.authorPhotoUri}
                            alt={rev.authorName}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-full object-cover border border-stone-200 shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-[#FFF7ED] text-[#7C2D12] flex items-center justify-center text-xs font-bold shrink-0">
                            {rev.authorName.slice(0, 1).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          {isSafeExternalUrl(rev.authorUri) ? (
                            <a
                              href={rev.authorUri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm font-semibold text-[#292524] hover:text-[#EA580C] truncate block"
                            >
                              {rev.authorName}
                            </a>
                          ) : (
                            <p className="text-sm font-semibold text-[#292524] truncate">
                              {rev.authorName}
                            </p>
                          )}
                          <p className="text-xs text-[#78716C]">
                            {rev.relativePublishTimeDescription ||
                              'Google Maps reviewer'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <StarRow rating={rev.rating} />
                        <span className="text-xs font-semibold text-[#7C2D12] tabular-nums">
                          {rev.rating.toFixed(1)}
                        </span>
                      </div>
                    </div>

                    {rev.text && (
                      <p className="text-sm text-[#57534E] mt-3.5 leading-relaxed">
                        {rev.text}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-stone-100 flex items-center justify-between text-[11px] text-[#78716C]">
                    <span>Google Maps Review</span>
                    {isSafeExternalUrl(rev.googleMapsUri) && (
                      <a
                        href={rev.googleMapsUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[#7C2D12] hover:text-[#EA580C] inline-flex items-center gap-1"
                      >
                        View on Google
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-stone-200/90 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[#292524]">
                Google review snippets are currently unavailable
              </p>
              <p className="text-xs text-[#78716C] mt-1">
                {googleData?.message ||
                  'Connect a verified Google Place ID in the Admin Dashboard to display permitted Google Maps reviews here.'}
              </p>
            </div>
            <a
              href={googleReviewsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 rounded-lg bg-[#FFF7ED] hover:bg-[#FFEDD5] text-[#7C2D12] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto"
            >
              Read Google Reviews
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}
      </section>

      {/* 12. Flavor Fiesta Customer Reviews section */}
      <section
        aria-label="Flavor Fiesta Community Reviews"
        className="py-10 border-b border-stone-200/80"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7">
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#EA580C]">
              Flavor Fiesta Community
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#292524] mt-1">
              Flavor Fiesta Customer Reviews
            </h2>
            <p className="text-xs text-[#78716C] mt-1">
              Independent reviews submitted by Flavor Fiesta food explorers,
              calculated separately from Google ratings.
            </p>
          </div>

          {/* Sort Selector */}
          <div className="flex items-center gap-2 self-start md:self-auto">
            <label
              htmlFor="community-review-sort"
              className="text-xs font-medium text-[#78716C]"
            >
              Sort by
            </label>
            <select
              id="community-review-sort"
              value={reviewSort}
              onChange={(e) =>
                setReviewSort(
                  e.target.value as 'recent' | 'highest' | 'lowest'
                )
              }
              className="h-9 px-3 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-[#292524]"
            >
              <option value="recent">Most Recent</option>
              <option value="highest">Highest Rated</option>
              <option value="lowest">Lowest Rated</option>
            </select>
          </div>
        </div>

        {/* Community Rating Summary Bar */}
        <div className="bg-white rounded-2xl border border-stone-200/90 p-5 mb-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.12em] font-semibold text-[#7C2D12]">
                Average Flavor Fiesta Rating
              </p>
              {communityData &&
              typeof communityData.averageRating === 'number' ? (
                <div className="flex items-center gap-3 mt-1">
                  <span className="font-display text-3xl font-semibold text-[#292524] tabular-nums">
                    {communityData.averageRating.toFixed(1)}
                    <span className="text-base font-sans text-[#78716C] font-normal">
                      {' '}
                      / 5
                    </span>
                  </span>
                  <StarRow rating={communityData.averageRating} size="md" />
                </div>
              ) : (
                <p className="font-display text-xl font-semibold text-[#57534E] mt-1">
                  No community ratings yet
                </p>
              )}
            </div>
          </div>

          <div className="sm:text-right">
            <p className="text-sm font-semibold text-[#292524] tabular-nums">
              {communityData?.totalReviews ?? 0}{' '}
              {(communityData?.totalReviews ?? 0) === 1
                ? 'approved review'
                : 'approved reviews'}
            </p>
            <p className="text-xs text-[#78716C]">
              Moderated by Flavor Fiesta to prevent spam
            </p>
          </div>
        </div>

        {/* Community Reviews List + Write a Review Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Reviews Feed */}
          <div className="lg:col-span-7 space-y-4">
            {pendingPreview && (
              <div className="bg-[#FFF7ED] rounded-2xl border border-[#FDBA74] p-5">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#7C2D12]">
                  <span>{pendingPreview.authorName}</span>
                  <span>Submitted · Pending Approval</span>
                </div>
                <div className="mt-2">
                  <StarRow rating={pendingPreview.rating} />
                </div>
                <p className="text-sm text-[#292524] mt-2.5 leading-relaxed">
                  {pendingPreview.comment}
                </p>
              </div>
            )}

            {reviewsLoading ? (
              <div className="space-y-3">
                <div className="h-28 rounded-xl bg-stone-200/60 animate-pulse" />
                <div className="h-28 rounded-xl bg-stone-200/60 animate-pulse" />
              </div>
            ) : communityData && communityData.reviews.length > 0 ? (
              communityData.reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="bg-white rounded-2xl border border-stone-200/90 p-5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#292524]">
                        {rev.authorName}
                      </p>
                      <p className="text-xs text-[#78716C]">
                        {formatDate(rev.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <StarRow rating={rev.rating} />
                      <span className="text-xs font-semibold text-[#7C2D12] tabular-nums">
                        {rev.rating}.0
                      </span>
                    </div>
                  </div>

                  <p className="text-sm text-[#57534E] mt-3 leading-relaxed whitespace-pre-line">
                    {rev.comment}
                  </p>

                  {isSafeImageSrc(rev.dishImageUrl) && (
                    <div className="mt-3.5 max-w-xs rounded-xl overflow-hidden border border-stone-200">
                      <img
                        src={rev.dishImageUrl}
                        alt={`Dish shared by ${rev.authorName}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-40 object-cover"
                      />
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="bg-white rounded-2xl border border-stone-200/90 p-8 text-center">
                <p className="font-display text-lg font-semibold text-[#292524]">
                  Be the first to review {place.name}
                </p>
                <p className="text-sm text-[#57534E] mt-1">
                  Share what you ordered, how it tasted, and tips for fellow
                  Delhi food explorers.
                </p>
              </div>
            )}
          </div>

          {/* Review Submission Form */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-stone-200/90 p-6">
            <h3 className="font-display text-xl font-semibold text-[#292524]">
              Write a Review
            </h3>
            <p className="text-xs text-[#78716C] mt-1">
              Share your experience at {place.name}. New reviews appear once
              approved by our editorial team.
            </p>

            {reviewSuccess && (
              <div className="mt-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
                {reviewSuccess}
              </div>
            )}
            {reviewError && (
              <div className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-800">
                {reviewError}
              </div>
            )}

            <form
              onSubmit={(e) => void handleSubmitReview(e)}
              className="mt-5 space-y-4"
            >
              <div>
                <label
                  htmlFor="review-author-name"
                  className="block text-xs font-semibold text-[#7C2D12] mb-1.5"
                >
                  Your Name *
                </label>
                <input
                  id="review-author-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder="e.g. Aarav Sharma"
                  className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm text-[#292524]"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#7C2D12] mb-1.5">
                  Your Star Rating *
                </span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRatingInput(star)}
                      aria-label={`Rate ${star} out of 5 stars`}
                      className="p-1.5 rounded-lg hover:bg-[#FFF7ED] transition-colors"
                    >
                      <Star
                        className={`w-6 h-6 ${
                          star <= ratingInput
                            ? 'text-[#F97316] fill-[#F97316]'
                            : 'text-stone-300'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="ml-2 text-xs font-semibold text-[#7C2D12] tabular-nums">
                    {ratingInput} / 5
                  </span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="review-comment"
                    className="block text-xs font-semibold text-[#7C2D12]"
                  >
                    Your Review *
                  </label>
                  <span className="text-[11px] text-[#78716C] tabular-nums">
                    {commentInput.length}/1200
                  </span>
                </div>
                <textarea
                  id="review-comment"
                  rows={4}
                  required
                  minLength={10}
                  maxLength={1200}
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder="Which dish stood out? How was the spice level, value for money, and ambience?"
                  className="w-full p-3 rounded-lg border border-stone-300 text-sm text-[#292524]"
                />
              </div>

              <div>
                <label
                  htmlFor="review-dish-image"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#57534E] mb-1.5"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[#F97316]" />
                  Dish Photo URL (optional)
                </label>
                <input
                  id="review-dish-image"
                  type="text"
                  value={dishImageUrl}
                  onChange={(e) => setDishImageUrl(e.target.value)}
                  placeholder="https://... (optional food photo)"
                  className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm text-[#292524]"
                />
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-[#78716C]">Or attach preset:</span>
                  {ASSET_IMAGE_OPTIONS.slice(0, 3).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDishImageUrl(opt.value)}
                      className="text-[#7C2D12] hover:text-[#EA580C] underline underline-offset-2"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingReview}
                className="w-full py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold transition-colors disabled:opacity-60"
              >
                {submittingReview ? 'Submitting Review...' : 'Submit Review'}
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* 13. Related food places nearby */}
      {nearby.length > 0 && (
        <section className="py-10 border-b border-stone-200/80">
          <div className="mb-6">
            <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#EA580C]">
              Continue Exploring {place.locality}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#292524] mt-1">
              Related Food Places Nearby
            </h2>
            <p className="text-sm text-[#57534E] mt-1">
              Pair your visit to {place.name} with these nearby Delhi food
              stops.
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

      {/* 14. Order Your Favourite Food section */}
      <section
        aria-label="Order Your Favourite Food"
        className="pt-10 pb-4"
      >
        <div className="bg-[#292524] text-white rounded-2xl p-7 sm:p-9">
          <p className="text-[11px] uppercase tracking-[0.18em] font-semibold text-[#FDBA74]">
            Delivery &amp; Official Ordering
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white mt-1.5">
            Order Your Favourite Food
          </h2>

          {orderingLinks.length > 0 ? (
            <>
              <p className="text-sm text-stone-300 mt-2 max-w-2xl leading-relaxed">
                Choose a verified partner or official channel below to order
                from {place.name}. Links open in a new tab and take you off
                Flavor Fiesta.
              </p>
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {orderingLinks.map((link) => {
                  const Icon = link.icon;
                  return (
                    <a
                      key={link.id}
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`px-5 py-4 rounded-xl flex items-center justify-between gap-4 transition-colors ${link.bgClass}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon className="w-5 h-5 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">
                            {link.label}
                          </p>
                          <p className="text-xs opacity-90 truncate">
                            {link.sublabel}
                          </p>
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 shrink-0 opacity-90" />
                    </a>
                  );
                })}
              </div>
              <p className="text-xs text-stone-400 mt-4">
                Leaving Flavor Fiesta: external ordering platforms and official
                restaurant sites open in a new browser tab.
              </p>
            </>
          ) : (
            <div className="mt-3 space-y-2">
              <p className="text-sm text-stone-300 max-w-2xl leading-relaxed">
                Verified online delivery and direct ordering links (Zomato,
                Swiggy, or the restaurant&apos;s official ordering website) have
                not yet been confirmed for {place.name}.
              </p>
              <p className="text-xs text-stone-400">
                Flavor Fiesta only displays verified ordering links so you never
                encounter broken or unofficial pages.
              </p>
            </div>
          )}
        </div>
      </section>

      <CoverImageCustomizerModal
        isOpen={showCoverModal}
        onClose={() => setShowCoverModal(false)}
        title={place.name}
        subtitle={`${place.locality} · Upload from Camera Roll, File Picker, or Take a Photo`}
        currentImageUrl={effectiveCoverUrl}
        defaultImageUrl={place.imageUrl}
        entityType="food_place"
        entityId={place.id}
        hasCustomOverride={hasCustomCover('food_place', place.id)}
        onSaved={(newUrl, scope) => {
          setActivePhoto(newUrl);
          if (scope === 'global') {
            setPlace((prev) => (prev ? { ...prev, imageUrl: newUrl } : prev));
            onCoverUpdated?.();
          }
        }}
        onRemoved={() => {
          setActivePhoto(place.imageUrl);
          onCoverUpdated?.();
        }}
      />
    </article>
  );
}
