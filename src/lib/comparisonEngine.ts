import { and, desc, eq, inArray } from 'drizzle-orm';
import { db, withDbRetry } from '../db/index.ts';
import { areas, foodPlaces, reviews, type DishPriceItem } from '../db/schema.ts';
import { fetchGooglePlaceLiveDetails } from './googlePlaces.ts';

export interface ComparisonPreferences {
  budgetPerPerson: number;
  peopleCount: number;
  dietaryPreference: string;
  cuisine: string;
  categories: string[];
  craving: string;
  preferredLocality: string;
  atmosphere: string;
}

export interface ComparisonWeights {
  taste: number;
  price: number;
  preference: number;
  ratings: number;
  location: number;
}

export interface ComparisonFeedbackItem {
  source: 'Flavor Fiesta' | 'Google Maps';
  authorName: string;
  rating: number;
  text: string;
}

export interface ComparedPlaceResult {
  place: typeof foodPlaces.$inferSelect;
  famousDishPrices: DishPriceItem[];
  // Strictly separate ratings & internal comparison metrics
  googleRating: number | null;
  googleReviewCount: number | null;
  googleMapsUri: string | null;
  googleReviewsUri: string | null;
  flavorFiestaRating: number | null;
  flavorFiestaReviewCount: number;
  // Comparison component scores (null when insufficient reliable data)
  tasteScore: number | null;
  tasteDataAvailable: boolean;
  tasteSummary: string;
  tasteFeedback: ComparisonFeedbackItem[];
  priceValueScore: number;
  estimatedTotalForGroup: number;
  budgetSuitability:
    | 'Well Within Budget'
    | 'Fits Budget'
    | 'Slightly Above Budget'
    | 'Over Budget';
  preferenceMatchScore: number;
  matchedPreferredDishes: string[];
  preferenceNotes: string[];
  customerRatingsScore: number | null;
  locationScore: number;
  distanceKm: number | null;
  // Overall weighted comparison score (internally calculated, separate from Google/FF ratings)
  overallComparisonScore: number;
  scoredWeightCoverage: number; // % of total weight that had reliable data
  deliveryPlatforms: Array<{
    platform: 'Zomato' | 'Swiggy' | 'Official Website' | 'Direct Ordering';
    url: string;
  }>;
}

export interface ComparisonHighlights {
  bestMatchPlaceId: number | null;
  bestBudgetPlaceId: number | null;
  bestValuePlaceId: number | null;
  highestRatedPlaceId: number | null;
  bestTastePlaceId: number | null;
}

export interface ComparisonResponse {
  weights: ComparisonWeights;
  preferences: ComparisonPreferences;
  items: ComparedPlaceResult[];
  highlights: ComparisonHighlights;
}

function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeWeights(input?: Partial<ComparisonWeights>): ComparisonWeights {
  const raw = {
    taste: Math.max(0, Number(input?.taste ?? 30) || 0),
    price: Math.max(0, Number(input?.price ?? 25) || 0),
    preference: Math.max(0, Number(input?.preference ?? 25) || 0),
    ratings: Math.max(0, Number(input?.ratings ?? 10) || 0),
    location: Math.max(0, Number(input?.location ?? 10) || 0),
  };
  const sum =
    raw.taste + raw.price + raw.preference + raw.ratings + raw.location;
  if (sum <= 0) {
    return {
      taste: 30,
      price: 25,
      preference: 25,
      ratings: 10,
      location: 10,
    };
  }
  return {
    taste: Math.round((raw.taste / sum) * 100),
    price: Math.round((raw.price / sum) * 100),
    preference: Math.round((raw.preference / sum) * 100),
    ratings: Math.round((raw.ratings / sum) * 100),
    location: Math.round((raw.location / sum) * 100),
  };
}

function deriveDishPricesServer(
  place: typeof foodPlaces.$inferSelect
): DishPriceItem[] {
  if (place.famousDishPrices && place.famousDishPrices.length > 0) {
    return place.famousDishPrices;
  }
  const count = Math.max(1, place.famousDishes.length);
  const spread = Math.max(30, place.maxPrice - place.minPrice);
  return place.famousDishes.map((dish, idx) => {
    const ratio = count === 1 ? 0.45 : idx / Math.max(1, count - 1);
    const raw = place.minPrice + Math.round(spread * (0.15 + ratio * 0.6));
    const rounded = Math.max(40, Math.round(raw / 10) * 10);
    return { name: dish, price: rounded };
  });
}

export async function compareFoodPlaces(params: {
  placeIds: number[];
  preferences: Partial<ComparisonPreferences>;
  weights?: Partial<ComparisonWeights>;
}): Promise<ComparisonResponse> {
  const uniqueIds = Array.from(
    new Set(params.placeIds.filter((id) => Number.isInteger(id) && id > 0))
  ).slice(0, 4);

  if (uniqueIds.length < 2) {
    throw new Error('Please select at least 2 food places to compare.');
  }

  const prefs: ComparisonPreferences = {
    budgetPerPerson: Math.max(
      50,
      Math.min(25000, Number(params.preferences.budgetPerPerson) || 500)
    ),
    peopleCount: Math.max(
      1,
      Math.min(30, Number(params.preferences.peopleCount) || 2)
    ),
    dietaryPreference: (params.preferences.dietaryPreference || 'Any').trim(),
    cuisine: (params.preferences.cuisine || 'Any').trim(),
    categories: Array.isArray(params.preferences.categories)
      ? params.preferences.categories
          .map((c) => String(c).trim())
          .filter(Boolean)
      : [],
    craving: (params.preferences.craving || '').trim(),
    preferredLocality: (
      params.preferences.preferredLocality || 'All Delhi'
    ).trim(),
    atmosphere: (params.preferences.atmosphere || 'Any').trim(),
  };

  const weights = normalizeWeights(params.weights);

  const [selectedPlaces, approvedReviews, approvedAreas] = await withDbRetry(
    () =>
      Promise.all([
        db
          .select()
          .from(foodPlaces)
          .where(inArray(foodPlaces.id, uniqueIds)),
        db
          .select()
          .from(reviews)
          .where(
            and(
              inArray(reviews.foodPlaceId, uniqueIds),
              eq(reviews.status, 'approved')
            )
          )
          .orderBy(desc(reviews.createdAt)),
        db.select().from(areas).where(eq(areas.status, 'approved')),
      ])
  );

  // Preserve requested selection order
  const orderedPlaces = uniqueIds
    .map((id) => selectedPlaces.find((p) => p.id === id))
    .filter((p): p is typeof foodPlaces.$inferSelect => Boolean(p));

  if (orderedPlaces.length < 2) {
    throw new Error(
      'At least 2 valid food places are required for comparison.'
    );
  }

  const targetArea =
    prefs.preferredLocality && prefs.preferredLocality !== 'All Delhi'
      ? approvedAreas.find(
          (a) =>
            a.areaName.toLowerCase() === prefs.preferredLocality.toLowerCase()
        )
      : null;

  // Fetch live Google Places data in parallel (only for places with googlePlaceId)
  const googleResults = await Promise.all(
    orderedPlaces.map((place) =>
      fetchGooglePlaceLiveDetails(place.googlePlaceId, {
        fallbackName: place.name,
        lat: place.latitude,
        lng: place.longitude,
      }).catch(() => null)
    )
  );

  const items: ComparedPlaceResult[] = orderedPlaces.map((place, index) => {
    const placeReviews = approvedReviews.filter(
      (r) => r.foodPlaceId === place.id
    );
    const ffCount = placeReviews.length;
    const ffRating =
      ffCount > 0
        ? Math.round(
            (placeReviews.reduce((acc, r) => acc + r.rating, 0) / ffCount) * 10
          ) / 10
        : null;

    const google = googleResults[index];
    const googleRating =
      google?.available && typeof google.rating === 'number'
        ? google.rating
        : null;
    const googleReviewCount =
      google?.available && typeof google.userRatingCount === 'number'
        ? google.userRatingCount
        : null;

    // A. Taste & Food Quality (30% default) — NEVER invent scores without sufficient real customer feedback
    const hasSufficientTasteData =
      ffCount >= 1 ||
      (googleRating !== null && (googleReviewCount ?? 0) >= 5);

    let tasteScore: number | null = null;
    let tasteSummary = 'Insufficient customer taste feedback available yet.';
    const tasteFeedback: ComparisonFeedbackItem[] = [];

    if (ffCount > 0) {
      placeReviews.slice(0, 2).forEach((r) => {
        tasteFeedback.push({
          source: 'Flavor Fiesta',
          authorName: r.authorName,
          rating: r.rating,
          text: r.comment,
        });
      });
    }
    if (google?.available && google.reviews.length > 0) {
      google.reviews
        .filter((r) => r.text && r.text.length > 10)
        .slice(0, 2)
        .forEach((r) => {
          tasteFeedback.push({
            source: 'Google Maps',
            authorName: r.authorName,
            rating: r.rating,
            text: r.text,
          });
        });
    }

    if (hasSufficientTasteData) {
      // Combine available real customer taste signals proportionally by volume without fabricating data
      const signals: Array<{ score: number; weight: number }> = [];
      if (ffRating !== null) {
        signals.push({ score: (ffRating / 5) * 100, weight: 0.55 });
      }
      if (googleRating !== null && (googleReviewCount ?? 0) >= 5) {
        signals.push({ score: (googleRating / 5) * 100, weight: 0.45 });
      }
      const wSum = signals.reduce((s, x) => s + x.weight, 0);
      tasteScore = Math.round(
        signals.reduce((s, x) => s + x.score * x.weight, 0) / wSum
      );
      const sourceLabels: string[] = [];
      if (ffCount > 0) {
        sourceLabels.push(
          `${ffCount} Flavor Fiesta ${ffCount === 1 ? 'review' : 'reviews'}`
        );
      }
      if (googleRating !== null && (googleReviewCount ?? 0) >= 5) {
        sourceLabels.push(
          `${(googleReviewCount ?? 0).toLocaleString('en-IN')} Google reviews`
        );
      }
      tasteSummary = `Backed by ${sourceLabels.join(' and ')}.`;
    }

    // B. Price & Value for Money (25% default)
    const price = place.estimatedPricePerPerson;
    const budget = prefs.budgetPerPerson;
    const ratio = price / budget;
    let budgetSuitability: ComparedPlaceResult['budgetSuitability'] =
      'Fits Budget';
    let priceValueScore = 75;

    if (ratio <= 0.75) {
      budgetSuitability = 'Well Within Budget';
      priceValueScore = 95;
    } else if (ratio <= 1.0) {
      budgetSuitability = 'Fits Budget';
      priceValueScore = Math.round(92 - (ratio - 0.75) * 32);
    } else if (ratio <= 1.25) {
      budgetSuitability = 'Slightly Above Budget';
      priceValueScore = Math.round(74 - (ratio - 1.0) * 60);
    } else {
      budgetSuitability = 'Over Budget';
      priceValueScore = Math.max(25, Math.round(58 - (ratio - 1.25) * 35));
    }

    // Reward wide affordable menu range / dish variety within budget
    const dishPrices = deriveDishPricesServer(place);
    const affordableDishRatio =
      dishPrices.filter((d) => d.price <= budget).length /
      Math.max(1, dishPrices.length);
    priceValueScore = Math.min(
      99,
      Math.max(20, Math.round(priceValueScore * 0.85 + affordableDishRatio * 15))
    );

    const estimatedTotalForGroup = price * prefs.peopleCount;

    // C. Personal Preference Match (25% default)
    let prefPoints = 0;
    let prefMax = 0;
    const preferenceNotes: string[] = [];
    const matchedPreferredDishes: string[] = [];

    // Dietary
    prefMax += 30;
    const diet = prefs.dietaryPreference.toLowerCase();
    if (!diet || diet === 'any') {
      prefPoints += 26;
      preferenceNotes.push(`${place.dietaryType} menu`);
    } else if (diet === 'vegetarian') {
      if (place.dietaryType === 'Vegetarian') {
        prefPoints += 30;
        preferenceNotes.push('Pure Vegetarian match');
      } else if (place.dietaryType === 'Both') {
        prefPoints += 21;
        preferenceNotes.push('Vegetarian options available');
      } else {
        prefPoints += 0;
        preferenceNotes.push('Primarily Non-Vegetarian');
      }
    } else if (diet === 'non-vegetarian') {
      if (place.dietaryType === 'Non-Vegetarian') {
        prefPoints += 30;
        preferenceNotes.push('Non-Vegetarian speciality');
      } else if (place.dietaryType === 'Both') {
        prefPoints += 24;
        preferenceNotes.push('Serves Non-Vegetarian options');
      } else {
        prefPoints += 0;
        preferenceNotes.push('Vegetarian-only menu');
      }
    }

    // Categories overlap
    prefMax += 25;
    if (prefs.categories.length > 0) {
      const placeCatsLower = place.categories.map((c) => c.toLowerCase());
      const matchedCats = prefs.categories.filter(
        (cat) =>
          placeCatsLower.includes(cat.toLowerCase()) ||
          place.cuisine.toLowerCase().includes(cat.toLowerCase())
      );
      if (matchedCats.length > 0) {
        prefPoints += Math.round(
          (matchedCats.length / prefs.categories.length) * 25
        );
        preferenceNotes.push(`Matches ${matchedCats.join(', ')}`);
      }
    } else {
      prefPoints += 20;
    }

    // Cuisine match
    prefMax += 15;
    if (prefs.cuisine && prefs.cuisine.toLowerCase() !== 'any') {
      if (
        place.cuisine.toLowerCase().includes(prefs.cuisine.toLowerCase()) ||
        place.categories.some((c) =>
          c.toLowerCase().includes(prefs.cuisine.toLowerCase())
        )
      ) {
        prefPoints += 15;
        preferenceNotes.push(`${place.cuisine} cuisine match`);
      }
    } else {
      prefPoints += 12;
    }

    // Specific craving / preferred dish availability
    prefMax += 20;
    if (prefs.craving) {
      const cravingLower = prefs.craving.toLowerCase();
      const cravingTokens = cravingLower.split(/[\s,]+/).filter((t) => t.length >= 3);
      place.famousDishes.forEach((dish) => {
        const dl = dish.toLowerCase();
        if (
          dl.includes(cravingLower) ||
          cravingTokens.some((tok) => dl.includes(tok))
        ) {
          matchedPreferredDishes.push(dish);
        }
      });

      if (matchedPreferredDishes.length > 0) {
        prefPoints += 20;
        preferenceNotes.push(`Serves ${matchedPreferredDishes[0]}`);
      } else if (
        place.categories.some((c) => c.toLowerCase().includes(cravingLower)) ||
        place.description.toLowerCase().includes(cravingLower)
      ) {
        prefPoints += 12;
        preferenceNotes.push(`Related to "${prefs.craving}"`);
      }
    } else {
      prefPoints += 16;
    }

    // Atmosphere
    prefMax += 10;
    if (prefs.atmosphere && prefs.atmosphere.toLowerCase() !== 'any') {
      if (place.atmosphere.toLowerCase() === prefs.atmosphere.toLowerCase()) {
        prefPoints += 10;
        preferenceNotes.push(`${place.atmosphere} ambience`);
      } else {
        prefPoints += 4;
      }
    } else {
      prefPoints += 8;
    }

    const preferenceMatchScore = Math.min(
      100,
      Math.round((prefPoints / Math.max(1, prefMax)) * 100)
    );

    // D. Customer Ratings (10% default) — ONLY when real Google or Flavor Fiesta rating exists
    let customerRatingsScore: number | null = null;
    if (googleRating !== null && ffRating !== null) {
      customerRatingsScore = Math.round(((googleRating + ffRating) / 10) * 100);
    } else if (googleRating !== null) {
      customerRatingsScore = Math.round((googleRating / 5) * 100);
    } else if (ffRating !== null) {
      customerRatingsScore = Math.round((ffRating / 5) * 100);
    }

    // E. Location & Convenience (10% default)
    let distanceKm: number | null = null;
    let locationScore = 82;
    if (
      prefs.preferredLocality &&
      prefs.preferredLocality !== 'All Delhi'
    ) {
      if (
        place.locality.toLowerCase() === prefs.preferredLocality.toLowerCase()
      ) {
        distanceKm = 0;
        locationScore = 100;
      } else if (targetArea) {
        distanceKm =
          Math.round(
            haversineKm(
              targetArea.latitude,
              targetArea.longitude,
              place.latitude,
              place.longitude
            ) * 10
          ) / 10;
        locationScore = Math.max(30, Math.round(96 - distanceKm * 6.5));
      } else {
        locationScore = 60;
      }
    }

    // Weighted overall comparison score (only averaging dimensions with reliable data)
    const components: Array<{ score: number | null; weight: number }> = [
      { score: tasteScore, weight: weights.taste },
      { score: priceValueScore, weight: weights.price },
      { score: preferenceMatchScore, weight: weights.preference },
      { score: customerRatingsScore, weight: weights.ratings },
      { score: locationScore, weight: weights.location },
    ];

    const availableComponents = components.filter(
      (c): c is { score: number; weight: number } =>
        c.score !== null && c.weight > 0
    );
    const totalWeightSum = components.reduce((s, c) => s + c.weight, 0) || 100;
    const availableWeightSum = availableComponents.reduce(
      (s, c) => s + c.weight,
      0
    );

    const overallComparisonScore =
      availableWeightSum > 0
        ? Math.round(
            availableComponents.reduce(
              (s, c) => s + c.score * c.weight,
              0
            ) / availableWeightSum
          )
        : preferenceMatchScore;

    const scoredWeightCoverage = Math.min(
      100,
      Math.round((availableWeightSum / totalWeightSum) * 100)
    );

    // Verified delivery & ordering platforms only
    const deliveryPlatforms: ComparedPlaceResult['deliveryPlatforms'] = [];
    if (place.zomatoUrl) {
      deliveryPlatforms.push({ platform: 'Zomato', url: place.zomatoUrl });
    }
    if (place.swiggyUrl) {
      deliveryPlatforms.push({ platform: 'Swiggy', url: place.swiggyUrl });
    }
    const officialUrl = place.officialWebsiteUrl || place.website;
    if (officialUrl) {
      deliveryPlatforms.push({
        platform: 'Official Website',
        url: officialUrl,
      });
    }
    if (place.onlineOrderingUrl) {
      deliveryPlatforms.push({
        platform: 'Direct Ordering',
        url: place.onlineOrderingUrl,
      });
    }

    return {
      place,
      famousDishPrices: dishPrices,
      googleRating,
      googleReviewCount,
      googleMapsUri: google?.googleMapsUri ?? null,
      googleReviewsUri: google?.reviewsUri ?? null,
      flavorFiestaRating: ffRating,
      flavorFiestaReviewCount: ffCount,
      tasteScore,
      tasteDataAvailable: hasSufficientTasteData,
      tasteSummary,
      tasteFeedback,
      priceValueScore,
      estimatedTotalForGroup,
      budgetSuitability,
      preferenceMatchScore,
      matchedPreferredDishes,
      preferenceNotes,
      customerRatingsScore,
      locationScore,
      distanceKm,
      overallComparisonScore,
      scoredWeightCoverage,
      deliveryPlatforms,
    };
  });

  // Compute highlights strictly from real available data
  const bestMatch = [...items].sort(
    (a, b) =>
      b.overallComparisonScore - a.overallComparisonScore ||
      b.preferenceMatchScore - a.preferenceMatchScore
  )[0];

  const bestBudget = [...items].sort(
    (a, b) => a.place.estimatedPricePerPerson - b.place.estimatedPricePerPerson
  )[0];

  const bestValue = [...items].sort(
    (a, b) => b.priceValueScore - a.priceValueScore
  )[0];

  const ratedItems = items.filter((i) => i.customerRatingsScore !== null);
  const highestRated =
    ratedItems.length > 0
      ? [...ratedItems].sort(
          (a, b) =>
            (b.customerRatingsScore ?? 0) - (a.customerRatingsScore ?? 0)
        )[0]
      : null;

  const tasteItems = items.filter((i) => i.tasteScore !== null);
  const bestTaste =
    tasteItems.length > 0
      ? [...tasteItems].sort(
          (a, b) => (b.tasteScore ?? 0) - (a.tasteScore ?? 0)
        )[0]
      : null;

  return {
    weights,
    preferences: prefs,
    items,
    highlights: {
      bestMatchPlaceId: bestMatch?.place.id ?? null,
      bestBudgetPlaceId: bestBudget?.place.id ?? null,
      bestValuePlaceId: bestValue?.place.id ?? null,
      highestRatedPlaceId: highestRated?.place.id ?? null,
      bestTastePlaceId: bestTaste?.place.id ?? null,
    },
  };
}
