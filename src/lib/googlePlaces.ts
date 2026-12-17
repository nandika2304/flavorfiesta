import type {
  GooglePlaceCandidate,
  GooglePlaceLiveData,
  GoogleReviewSnippet,
} from '../types.ts';

interface CachedGooglePlace {
  fetchedAtMs: number;
  data: GooglePlaceLiveData;
}

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours in-memory runtime refresh window (no permanent DB storage of Google content per ToS)
const placeDetailsCache = new Map<string, CachedGooglePlace>();

const PLACES_SOLUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

function getServerMapsApiKey(): string {
  return (
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    ''
  ).trim();
}

export function hasGooglePlacesKeyConfigured(): boolean {
  return getServerMapsApiKey().length > 0;
}

function buildFallbackMapsLinks(
  placeId: string | null,
  fallbackName?: string,
  lat?: number,
  lng?: number
): { googleMapsUri: string | null; reviewsUri: string | null } {
  if (placeId) {
    const encodedPlaceId = encodeURIComponent(placeId);
    const encodedQuery = encodeURIComponent(
      fallbackName ? `${fallbackName}, Delhi` : 'Delhi'
    );
    const placeUrl = `https://www.google.com/maps/search/?api=1&query=${encodedQuery}&query_place_id=${encodedPlaceId}`;
    return {
      googleMapsUri: placeUrl,
      reviewsUri: placeUrl,
    };
  }
  if (typeof lat === 'number' && typeof lng === 'number') {
    const query = encodeURIComponent(
      fallbackName ? `${fallbackName}, Delhi` : `${lat},${lng}`
    );
    const url = `https://www.google.com/maps/search/?api=1&query=${query}`;
    return { googleMapsUri: url, reviewsUri: url };
  }
  return { googleMapsUri: null, reviewsUri: null };
}

function unavailableResult(
  placeId: string | null,
  message: string,
  fallbackName?: string,
  lat?: number,
  lng?: number
): GooglePlaceLiveData {
  const links = buildFallbackMapsLinks(placeId, fallbackName, lat, lng);
  return {
    available: false,
    placeId,
    rating: null,
    userRatingCount: null,
    googleMapsUri: links.googleMapsUri,
    reviewsUri: links.reviewsUri,
    reviews: [],
    lastUpdatedAt: null,
    message,
  };
}

interface RawPlacesReview {
  rating?: number;
  relativePublishTimeDescription?: string;
  publishTime?: string;
  text?: { text?: string };
  originalText?: { text?: string };
  authorAttribution?: {
    displayName?: string;
    uri?: string;
    photoUri?: string;
  };
  googleMapsUri?: string;
}

interface RawPlaceDetailsResponse {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  googleMapsLinks?: {
    placeUri?: string;
    reviewsUri?: string;
    directionsUri?: string;
  };
  regularOpeningHours?: {
    weekdayDescriptions?: string[];
  };
  reviews?: RawPlacesReview[];
}

export async function fetchGooglePlaceLiveDetails(
  placeId: string | null | undefined,
  options?: {
    forceRefresh?: boolean;
    fallbackName?: string;
    lat?: number;
    lng?: number;
  }
): Promise<GooglePlaceLiveData> {
  const cleanPlaceId = (placeId || '').trim();
  if (!cleanPlaceId) {
    return unavailableResult(
      null,
      'Google rating unavailable (Google Place ID not linked yet).',
      options?.fallbackName,
      options?.lat,
      options?.lng
    );
  }

  const apiKey = getServerMapsApiKey();
  if (!apiKey) {
    return unavailableResult(
      cleanPlaceId,
      'Google rating unavailable (Google Places API access not configured on server).',
      options?.fallbackName,
      options?.lat,
      options?.lng
    );
  }

  const cached = placeDetailsCache.get(cleanPlaceId);
  const now = Date.now();
  if (
    !options?.forceRefresh &&
    cached &&
    now - cached.fetchedAtMs < CACHE_TTL_MS
  ) {
    return cached.data;
  }

  const fieldMask = [
    'id',
    'displayName',
    'formattedAddress',
    'rating',
    'userRatingCount',
    'googleMapsUri',
    'googleMapsLinks.placeUri',
    'googleMapsLinks.reviewsUri',
    'googleMapsLinks.directionsUri',
    'regularOpeningHours.weekdayDescriptions',
    'reviews',
  ].join(',');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const url = `https://places.googleapis.com/v1/places/${encodeURIComponent(cleanPlaceId)}?languageCode=en&regionCode=IN`;
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': fieldMask,
        'X-Goog-Maps-Solution-ID': PLACES_SOLUTION_ID,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      console.warn(
        `Places API (New) lookup failed for ${cleanPlaceId} (${response.status}):`,
        errorText.slice(0, 240)
      );
      if (cached) {
        return cached.data;
      }
      return unavailableResult(
        cleanPlaceId,
        'Google rating unavailable right now.',
        options?.fallbackName,
        options?.lat,
        options?.lng
      );
    }

    const raw = (await response.json()) as RawPlaceDetailsResponse;
    const links = buildFallbackMapsLinks(
      cleanPlaceId,
      raw.displayName?.text || options?.fallbackName,
      options?.lat,
      options?.lng
    );

    const parsedReviews: GoogleReviewSnippet[] = (raw.reviews || [])
      .map((rev) => ({
        authorName: rev.authorAttribution?.displayName || 'Google User',
        authorUri: rev.authorAttribution?.uri || null,
        authorPhotoUri: rev.authorAttribution?.photoUri || null,
        rating: typeof rev.rating === 'number' ? rev.rating : 0,
        text: rev.text?.text || rev.originalText?.text || '',
        relativePublishTimeDescription:
          rev.relativePublishTimeDescription || '',
        publishTime: rev.publishTime || null,
        googleMapsUri: rev.googleMapsUri || null,
      }))
      .filter((r) => r.rating > 0 || r.text.length > 0)
      .slice(0, 5);

    const hasRating = typeof raw.rating === 'number' && Number.isFinite(raw.rating);
    const fetchedIso = new Date().toISOString();

    const liveData: GooglePlaceLiveData = {
      available: hasRating,
      placeId: raw.id || cleanPlaceId,
      displayName: raw.displayName?.text || null,
      formattedAddress: raw.formattedAddress || null,
      rating: hasRating ? raw.rating! : null,
      userRatingCount:
        typeof raw.userRatingCount === 'number' ? raw.userRatingCount : null,
      googleMapsUri:
        raw.googleMapsLinks?.placeUri || raw.googleMapsUri || links.googleMapsUri,
      reviewsUri:
        raw.googleMapsLinks?.reviewsUri ||
        raw.googleMapsUri ||
        links.reviewsUri,
      directionsUri: raw.googleMapsLinks?.directionsUri || null,
      openingHoursText: raw.regularOpeningHours?.weekdayDescriptions || null,
      reviews: parsedReviews,
      lastUpdatedAt: fetchedIso,
      message: hasRating ? undefined : 'Google rating unavailable for this listing.',
    };

    placeDetailsCache.set(cleanPlaceId, {
      fetchedAtMs: now,
      data: liveData,
    });

    return liveData;
  } catch (err) {
    console.warn(`Places API (New) request error for ${cleanPlaceId}:`, err);
    if (cached) {
      return cached.data;
    }
    return unavailableResult(
      cleanPlaceId,
      'Google rating unavailable right now.',
      options?.fallbackName,
      options?.lat,
      options?.lng
    );
  } finally {
    clearTimeout(timeout);
  }
}

interface RawTextSearchResponse {
  places?: Array<{
    id?: string;
    displayName?: { text?: string };
    formattedAddress?: string;
    rating?: number;
    userRatingCount?: number;
    googleMapsUri?: string;
    location?: { latitude?: number; longitude?: number };
  }>;
}

export async function searchGooglePlaceCandidates(
  query: string,
  locality?: string
): Promise<{
  available: boolean;
  candidates: GooglePlaceCandidate[];
  message?: string;
}> {
  const apiKey = getServerMapsApiKey();
  if (!apiKey) {
    return {
      available: false,
      candidates: [],
      message:
        'Google Places API key is not configured on the server. You can still enter a verified Google Place ID manually.',
    };
  }

  const trimmed = query.trim();
  if (!trimmed) {
    return { available: true, candidates: [] };
  }

  const textQuery = locality
    ? `${trimmed}, ${locality}, Delhi, India`
    : `${trimmed}, Delhi, India`;

  const fieldMask = [
    'places.id',
    'places.displayName',
    'places.formattedAddress',
    'places.rating',
    'places.userRatingCount',
    'places.googleMapsUri',
    'places.location',
  ].join(',');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(
      'https://places.googleapis.com/v1/places:searchText',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': fieldMask,
          'X-Goog-Maps-Solution-ID': PLACES_SOLUTION_ID,
        },
        body: JSON.stringify({
          textQuery,
          pageSize: 5,
          languageCode: 'en',
          regionCode: 'IN',
          locationBias: {
            circle: {
              center: { latitude: 28.6139, longitude: 77.209 },
              radius: 30000.0,
            },
          },
        }),
        signal: controller.signal,
      }
    );

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      console.warn(
        `Places Text Search failed (${response.status}):`,
        errorText.slice(0, 200)
      );
      return {
        available: false,
        candidates: [],
        message: 'Google Places lookup is temporarily unavailable.',
      };
    }

    const data = (await response.json()) as RawTextSearchResponse;
    const candidates: GooglePlaceCandidate[] = (data.places || [])
      .filter((p): p is NonNullable<typeof p> & { id: string } => Boolean(p.id))
      .map((p) => ({
        id: p.id,
        displayName: p.displayName?.text || 'Unnamed Place',
        formattedAddress: p.formattedAddress || '',
        rating: typeof p.rating === 'number' ? p.rating : null,
        userRatingCount:
          typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
        googleMapsUri: p.googleMapsUri || null,
        latitude:
          typeof p.location?.latitude === 'number' ? p.location.latitude : null,
        longitude:
          typeof p.location?.longitude === 'number'
            ? p.location.longitude
            : null,
      }));

    return { available: true, candidates };
  } catch (err) {
    console.warn('Places Text Search request error:', err);
    return {
      available: false,
      candidates: [],
      message: 'Failed to reach Google Places API.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function invalidateGooglePlaceCache(placeId?: string | null): void {
  if (placeId) {
    placeDetailsCache.delete(placeId.trim());
  } else {
    placeDetailsCache.clear();
  }
}
