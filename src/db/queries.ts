import { and, count, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  contactMessages,
  favorites,
  foodPlaces,
  localities,
  tripPlans,
  type TripStop,
} from './schema.ts';
import { IMAGES, SEED_FOOD_PLACES, SEED_LOCALITIES } from './seedData.ts';

let seedPromise: Promise<void> | null = null;
let seeded = false;

export async function ensureSeeded(): Promise<void> {
  if (seeded) return;
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      const [{ value: locCount }] = await db
        .select({ value: count() })
        .from(localities);

      if (Number(locCount) === 0) {
        await db
          .insert(localities)
          .values(SEED_LOCALITIES)
          .onConflictDoNothing({ target: localities.slug });
      }

      const [{ value: placeCount }] = await db
        .select({ value: count() })
        .from(foodPlaces);

      if (Number(placeCount) === 0) {
        await db
          .insert(foodPlaces)
          .values(SEED_FOOD_PLACES)
          .onConflictDoNothing({ target: foodPlaces.slug });
      }

      seeded = true;
    } catch (error) {
      seedPromise = null;
      console.error('Lazy seed failed:', error);
      throw new Error('Database initialization failed. Please try again later.', {
        cause: error,
      });
    }
  })();

  return seedPromise;
}

export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export async function listLocalitiesWithStats() {
  try {
    await ensureSeeded();
    const [allLocalities, allPlaces] = await Promise.all([
      db.select().from(localities),
      db.select().from(foodPlaces),
    ]);

    return allLocalities.map((loc) => {
      const places = allPlaces
        .filter((p) => p.locality.toLowerCase() === loc.name.toLowerCase())
        .sort((a, b) => b.popularityScore - a.popularityScore);
      const budgetFriendly = [...places]
        .sort((a, b) => a.estimatedPricePerPerson - b.estimatedPricePerPerson)
        .slice(0, 2);

      return {
        ...loc,
        placeCount: places.length,
        featuredPlaces: places.slice(0, 2),
        budgetFriendlyPlaces: budgetFriendly,
      };
    });
  } catch (error) {
    console.error('Database query failed:', error);
    throw new Error('Unable to load Delhi localities right now.', {
      cause: error,
    });
  }
}

export interface FoodPlaceFilters {
  search?: string;
  locality?: string;
  category?: string;
  dietary?: string;
  minBudget?: number;
  maxBudget?: number;
  featured?: boolean;
  trending?: boolean;
  sort?: 'popularity' | 'price_asc' | 'price_desc' | 'newest';
}

export async function listFoodPlaces(filters: FoodPlaceFilters = {}) {
  try {
    await ensureSeeded();
    let places = await db
      .select()
      .from(foodPlaces)
      .orderBy(desc(foodPlaces.popularityScore));

    if (filters.locality && filters.locality !== 'All Delhi') {
      const target = filters.locality.toLowerCase();
      places = places.filter((p) => p.locality.toLowerCase() === target);
    }

    if (filters.category && filters.category !== 'All') {
      const targetCat = filters.category.toLowerCase();
      places = places.filter(
        (p) =>
          p.categories.some((c) => c.toLowerCase() === targetCat) ||
          p.cuisine.toLowerCase().includes(targetCat) ||
          (targetCat === 'vegetarian' && p.dietaryType === 'Vegetarian') ||
          (targetCat === 'non-vegetarian' && p.dietaryType !== 'Vegetarian')
      );
    }

    if (filters.dietary && filters.dietary !== 'Any') {
      const d = filters.dietary.toLowerCase();
      if (d === 'vegetarian') {
        places = places.filter(
          (p) => p.dietaryType === 'Vegetarian' || p.dietaryType === 'Both'
        );
      } else if (d === 'pure veg') {
        places = places.filter((p) => p.dietaryType === 'Vegetarian');
      } else if (d === 'non-vegetarian') {
        places = places.filter(
          (p) => p.dietaryType === 'Non-Vegetarian' || p.dietaryType === 'Both'
        );
      }
    }

    if (typeof filters.minBudget === 'number' && !Number.isNaN(filters.minBudget)) {
      places = places.filter(
        (p) => p.estimatedPricePerPerson >= filters.minBudget!
      );
    }

    if (typeof filters.maxBudget === 'number' && !Number.isNaN(filters.maxBudget)) {
      places = places.filter(
        (p) => p.estimatedPricePerPerson <= filters.maxBudget!
      );
    }

    if (filters.featured) {
      places = places.filter((p) => p.isFeatured);
    }

    if (filters.trending) {
      places = places.filter((p) => p.isTrending);
    }

    if (filters.search && filters.search.trim().length > 0) {
      const q = filters.search.trim().toLowerCase();
      places = places.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.locality.toLowerCase().includes(q) ||
          p.cuisine.toLowerCase().includes(q) ||
          p.shortDescription.toLowerCase().includes(q) ||
          p.famousDishes.some((dish) => dish.toLowerCase().includes(q)) ||
          p.categories.some((cat) => cat.toLowerCase().includes(q))
      );
    }

    if (filters.sort === 'price_asc') {
      places.sort(
        (a, b) => a.estimatedPricePerPerson - b.estimatedPricePerPerson
      );
    } else if (filters.sort === 'price_desc') {
      places.sort(
        (a, b) => b.estimatedPricePerPerson - a.estimatedPricePerPerson
      );
    } else if (filters.sort === 'newest') {
      places.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    } else {
      places.sort((a, b) => b.popularityScore - a.popularityScore);
    }

    return places;
  } catch (error) {
    console.error('Database query failed:', error);
    throw new Error('Unable to load food places right now.', { cause: error });
  }
}

export async function getFoodPlaceDetails(idOrSlug: string) {
  try {
    await ensureSeeded();
    const numericId = Number(idOrSlug);
    const isNumeric = Number.isInteger(numericId) && String(numericId) === idOrSlug;

    const rows = await db
      .select()
      .from(foodPlaces)
      .where(isNumeric ? eq(foodPlaces.id, numericId) : eq(foodPlaces.slug, idOrSlug))
      .limit(1);

    if (rows.length === 0) return null;
    const place = rows[0];

    const allPlaces = await db.select().from(foodPlaces);
    const nearby = allPlaces
      .filter((p) => p.id !== place.id)
      .map((p) => ({
        ...p,
        distanceKm: haversineKm(
          place.latitude,
          place.longitude,
          p.latitude,
          p.longitude
        ),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 4);

    return { place, nearby };
  } catch (error) {
    console.error('Database query failed:', error);
    throw new Error('Unable to fetch food place details.', { cause: error });
  }
}

export interface RecommendationInput {
  locality: string;
  budgetPerPerson: number;
  categories?: string[];
  cuisine?: string;
  dietaryPreference?: string;
  peopleCount?: number;
  craving?: string;
  atmosphere?: string;
  distancePreference?: 'strict' | 'nearby' | 'citywide';
}

export async function computeRecommendations(input: RecommendationInput) {
  try {
    await ensureSeeded();
    const [allPlaces, allLocalities] = await Promise.all([
      db.select().from(foodPlaces),
      db.select().from(localities),
    ]);

    const targetLoc = allLocalities.find(
      (l) => l.name.toLowerCase() === input.locality.trim().toLowerCase()
    );
    const budget = Math.max(50, Number(input.budgetPerPerson) || 500);
    const peopleCount = Math.max(1, Math.min(30, Number(input.peopleCount) || 2));
    const selectedCategories = (input.categories || []).map((c) =>
      c.toLowerCase()
    );
    const cravingTerm = (input.craving || '').trim().toLowerCase();
    const cuisineTerm = (input.cuisine || '').trim().toLowerCase();
    const dietary = (input.dietaryPreference || 'Any').toLowerCase();
    const atmosphere = (input.atmosphere || 'Any').toLowerCase();
    const distPref = input.distancePreference || 'nearby';

    const scored = allPlaces
      .map((place) => {
        let score = 0;
        const reasons: string[] = [];

        // 1. Locality & Distance Scoring (up to 35 pts)
        const exactLocality =
          input.locality === 'All Delhi' ||
          place.locality.toLowerCase() === input.locality.trim().toLowerCase();

        const distanceKm = targetLoc
          ? haversineKm(
              targetLoc.latitude,
              targetLoc.longitude,
              place.latitude,
              place.longitude
            )
          : 0;

        if (input.locality === 'All Delhi') {
          score += 26;
        } else if (exactLocality) {
          score += 35;
          reasons.push(`Located right in ${place.locality}`);
        } else if (distPref !== 'strict' && distanceKm <= 5.5) {
          score += 20;
          reasons.push(`Just ${distanceKm} km from ${input.locality}`);
        } else if (distPref === 'citywide' && distanceKm <= 12) {
          score += 10;
        } else if (distPref === 'strict') {
          return null;
        }

        // 2. Dietary Filtering & Scoring (up to 15 pts)
        if (dietary === 'vegetarian') {
          if (place.dietaryType === 'Non-Vegetarian') {
            return null;
          }
          if (place.dietaryType === 'Vegetarian') {
            score += 15;
            reasons.push('100% vegetarian kitchen');
          } else {
            score += 10;
            reasons.push('offers strong vegetarian options');
          }
        } else if (dietary === 'non-vegetarian') {
          if (place.dietaryType === 'Vegetarian') {
            return null;
          }
          score += 15;
          reasons.push('celebrated non-vegetarian dishes');
        } else {
          score += 10;
        }

        // 3. Budget Alignment (up to 28 pts)
        const price = place.estimatedPricePerPerson;
        if (price <= budget) {
          const ratio = price / budget;
          if (ratio >= 0.5) {
            score += 28;
            reasons.push(`comfortably within your ₹${budget}/person budget`);
          } else {
            score += 24;
            reasons.push(
              `great value at ₹${price}/person (leaves room for extra bites)`
            );
          }
        } else if (price <= budget * 1.25) {
          score += 14;
          reasons.push(`slightly above ₹${budget}, great if sharing dishes`);
        } else if (place.minPrice <= budget) {
          score += 10;
          reasons.push(`starter dishes start around ₹${place.minPrice}`);
        } else {
          score -= 10;
        }

        // 4. Category Multi-Select Overlap (up to 20 pts)
        if (selectedCategories.length > 0) {
          const placeCats = place.categories.map((c) => c.toLowerCase());
          const matchedCats = selectedCategories.filter(
            (c) =>
              placeCats.includes(c) ||
              (c === 'vegetarian' && place.dietaryType === 'Vegetarian') ||
              (c === 'non-vegetarian' && place.dietaryType !== 'Vegetarian')
          );
          if (matchedCats.length > 0) {
            const catScore = Math.min(20, 11 + matchedCats.length * 5);
            score += catScore;
            const formattedCats = place.categories
              .filter((c) => matchedCats.includes(c.toLowerCase()))
              .slice(0, 2)
              .join(' & ');
            if (formattedCats) {
              reasons.push(`matches your ${formattedCats} mood`);
            }
          }
        } else {
          score += 10;
        }

        // 5. Cuisine Match (up to 10 pts)
        if (cuisineTerm && cuisineTerm !== 'any') {
          if (
            place.cuisine.toLowerCase().includes(cuisineTerm) ||
            place.categories.some((c) => c.toLowerCase().includes(cuisineTerm))
          ) {
            score += 10;
            reasons.push(`specialises in ${place.cuisine}`);
          }
        }

        // 6. Specific Food Craving Match (up to 18 pts)
        if (cravingTerm.length > 0) {
          const matchedDish = place.famousDishes.find((d) =>
            d.toLowerCase().includes(cravingTerm)
          );
          const inText =
            place.name.toLowerCase().includes(cravingTerm) ||
            place.description.toLowerCase().includes(cravingTerm) ||
            place.categories.some((c) => c.toLowerCase().includes(cravingTerm));
          if (matchedDish) {
            score += 18;
            reasons.push(`famous for ${matchedDish}`);
          } else if (inText) {
            score += 12;
            reasons.push(`hits your "${input.craving}" craving`);
          }
        }

        // 7. Atmosphere Match (up to 8 pts)
        if (atmosphere && atmosphere !== 'any') {
          if (place.atmosphere.toLowerCase() === atmosphere) {
            score += 8;
            reasons.push(`${place.atmosphere.toLowerCase()} setting`);
          }
        }

        // 8. Popularity tie-breaker (up to 6 pts)
        score += Math.round((place.popularityScore / 100) * 6);

        const matchScore = Math.max(42, Math.min(99, Math.round(score)));
        const reasonSummary =
          reasons.length > 0
            ? reasons
                .slice(0, 3)
                .map((r, i) => (i === 0 ? r.charAt(0).toUpperCase() + r.slice(1) : r))
                .join(' — ') + '.'
            : `Popular ${place.cuisine} pick in ${place.locality} estimated around ₹${place.estimatedPricePerPerson} per person.`;

        return {
          ...place,
          matchScore,
          distanceKm: targetLoc ? distanceKm : null,
          exactLocality,
          estimatedGroupTotal: place.estimatedPricePerPerson * peopleCount,
          recommendationReason: reasonSummary,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => {
        if (a.exactLocality !== b.exactLocality && distPref !== 'citywide') {
          return a.exactLocality ? -1 : 1;
        }
        return b.matchScore - a.matchScore;
      });

    return {
      query: {
        locality: input.locality,
        budgetPerPerson: budget,
        peopleCount,
        totalGroupBudget: budget * peopleCount,
      },
      results: scored,
    };
  } catch (error) {
    console.error('Recommendation query failed:', error);
    throw new Error('Unable to generate recommendations right now.', {
      cause: error,
    });
  }
}

export interface TripPlanInput {
  locality: string;
  totalBudget: number;
  peopleCount: number;
  dietaryPreference?: string;
  stopsCount?: number;
}

export async function generateFoodTripPlan(input: TripPlanInput) {
  try {
    await ensureSeeded();
    const [allPlaces, allLocalities] = await Promise.all([
      db.select().from(foodPlaces),
      db.select().from(localities),
    ]);

    const peopleCount = Math.max(1, Math.min(20, Number(input.peopleCount) || 2));
    const totalBudget = Math.max(200, Number(input.totalBudget) || 1200);
    const budgetPerPerson = Math.floor(totalBudget / peopleCount);
    const desiredStops = Math.max(2, Math.min(4, Number(input.stopsCount) || 3));
    const dietary = (input.dietaryPreference || 'Any').toLowerCase();

    const targetLoc = allLocalities.find(
      (l) => l.name.toLowerCase() === input.locality.trim().toLowerCase()
    );

    let candidates = allPlaces.filter((p) => {
      if (dietary === 'vegetarian' && p.dietaryType === 'Non-Vegetarian') {
        return false;
      }
      if (dietary === 'non-vegetarian' && p.dietaryType === 'Vegetarian') {
        return false;
      }
      return true;
    });

    candidates = candidates
      .map((p) => ({
        place: p,
        sameLocality:
          input.locality === 'All Delhi' ||
          p.locality.toLowerCase() === input.locality.trim().toLowerCase(),
        distanceKm: targetLoc
          ? haversineKm(
              targetLoc.latitude,
              targetLoc.longitude,
              p.latitude,
              p.longitude
            )
          : 0,
      }))
      .sort((a, b) => {
        if (a.sameLocality !== b.sameLocality) return a.sameLocality ? -1 : 1;
        if (Math.abs(a.distanceKm - b.distanceKm) > 0.5) {
          return a.distanceKm - b.distanceKm;
        }
        return b.place.popularityScore - a.place.popularityScore;
      })
      .map((x) => x.place);

    const slotOrder = [
      {
        label: 'Stop 1 · Warm-Up Bite',
        match: (p: (typeof candidates)[0]) =>
          p.categories.includes('Chaat') ||
          p.categories.includes('Street Food') ||
          p.mealTime === 'Breakfast',
      },
      {
        label: 'Stop 2 · Main Feast',
        match: (p: (typeof candidates)[0]) =>
          p.categories.includes('North Indian') ||
          p.categories.includes('Mughlai') ||
          p.categories.includes('Punjabi') ||
          p.categories.includes('Momos') ||
          p.categories.includes('South Indian'),
      },
      {
        label: 'Stop 3 · Sweet & Chai Finale',
        match: (p: (typeof candidates)[0]) =>
          p.categories.includes('Desserts') || p.categories.includes('Cafes'),
      },
      {
        label: 'Stop 4 · Bonus Evening Stop',
        match: () => true,
      },
    ];

    const selectedStops: TripStop[] = [];
    const usedIds = new Set<number>();
    let spentPerPerson = 0;

    for (let i = 0; i < desiredStops; i++) {
      const slot = slotOrder[i] || slotOrder[slotOrder.length - 1];
      const remaining = Math.max(80, budgetPerPerson - spentPerPerson);
      const stopsLeft = desiredStops - i;
      const idealCap = Math.max(120, Math.round((remaining / stopsLeft) * 1.35));

      let chosen =
        candidates.find(
          (p) =>
            !usedIds.has(p.id) &&
            slot.match(p) &&
            p.minPrice <= remaining &&
            p.estimatedPricePerPerson <= idealCap
        ) ||
        candidates.find(
          (p) => !usedIds.has(p.id) && slot.match(p) && p.minPrice <= remaining
        ) ||
        candidates.find((p) => !usedIds.has(p.id) && p.minPrice <= remaining) ||
        candidates.find((p) => !usedIds.has(p.id));

      if (!chosen) break;

      usedIds.add(chosen.id);
      const plannedCost = Math.min(
        chosen.estimatedPricePerPerson,
        Math.max(chosen.minPrice, Math.round(remaining / stopsLeft))
      );
      spentPerPerson += plannedCost;

      selectedStops.push({
        placeId: chosen.id,
        slug: chosen.slug,
        name: chosen.name,
        mealSlot: slot.label,
        estimatedCostPerPerson: plannedCost,
        dishSuggestion: chosen.famousDishes.slice(0, 2).join(' + '),
        locality: chosen.locality,
        latitude: chosen.latitude,
        longitude: chosen.longitude,
        imageUrl: chosen.imageUrl,
      });
    }

    const totalEstimatedGroupCost = spentPerPerson * peopleCount;
    return {
      title: `${input.locality} Food Trail for ${peopleCount}`,
      locality: input.locality,
      totalBudget,
      peopleCount,
      budgetPerPerson,
      dietaryPreference: input.dietaryPreference || 'Any',
      estimatedCostPerPerson: spentPerPerson,
      totalEstimatedGroupCost,
      remainingBudget: totalBudget - totalEstimatedGroupCost,
      stops: selectedStops,
    };
  } catch (error) {
    console.error('Trip planner query failed:', error);
    throw new Error('Unable to generate your food trip plan right now.', {
      cause: error,
    });
  }
}

export async function getUserFavoritePlaceIds(userId: number): Promise<number[]> {
  try {
    const rows = await db
      .select({ foodPlaceId: favorites.foodPlaceId })
      .from(favorites)
      .where(eq(favorites.userId, userId));
    return rows.map((r) => r.foodPlaceId);
  } catch (error) {
    console.error('Database query failed:', error);
    throw new Error('Unable to load favorites.', { cause: error });
  }
}

export async function getUserFavoritePlaces(userId: number) {
  try {
    await ensureSeeded();
    const rows = await db
      .select({
        favoriteId: favorites.id,
        savedAt: favorites.createdAt,
        place: foodPlaces,
      })
      .from(favorites)
      .innerJoin(foodPlaces, eq(favorites.foodPlaceId, foodPlaces.id))
      .where(eq(favorites.userId, userId))
      .orderBy(desc(favorites.createdAt));

    return rows.map((r) => ({
      ...r.place,
      savedAt: r.savedAt,
    }));
  } catch (error) {
    console.error('Database query failed:', error);
    throw new Error('Unable to load saved places.', { cause: error });
  }
}

export async function toggleUserFavorite(userId: number, foodPlaceId: number) {
  try {
    const existing = await db
      .select()
      .from(favorites)
      .where(
        and(
          eq(favorites.userId, userId),
          eq(favorites.foodPlaceId, foodPlaceId)
        )
      )
      .limit(1);

    if (existing.length > 0) {
      await db
        .delete(favorites)
        .where(
          and(
            eq(favorites.userId, userId),
            eq(favorites.foodPlaceId, foodPlaceId)
          )
        );
      return { favorited: false, foodPlaceId };
    }

    await db
      .insert(favorites)
      .values({ userId, foodPlaceId })
      .onConflictDoNothing();
    return { favorited: true, foodPlaceId };
  } catch (error) {
    console.error('Database favorite toggle failed:', error);
    throw new Error('Unable to update favorite status.', { cause: error });
  }
}

export async function getUserTripPlans(userId: number) {
  try {
    return await db
      .select()
      .from(tripPlans)
      .where(eq(tripPlans.userId, userId))
      .orderBy(desc(tripPlans.createdAt));
  } catch (error) {
    console.error('Database query failed:', error);
    throw new Error('Unable to load saved trip plans.', { cause: error });
  }
}

export async function saveUserTripPlan(
  userId: number,
  plan: {
    title: string;
    locality: string;
    totalBudget: number;
    peopleCount: number;
    dietaryPreference: string;
    stops: TripStop[];
  }
) {
  try {
    const res = await db
      .insert(tripPlans)
      .values({
        userId,
        title: plan.title,
        locality: plan.locality,
        totalBudget: plan.totalBudget,
        peopleCount: plan.peopleCount,
        dietaryPreference: plan.dietaryPreference,
        stops: plan.stops,
      })
      .returning();
    return res[0];
  } catch (error) {
    console.error('Database trip save failed:', error);
    throw new Error('Unable to save trip plan.', { cause: error });
  }
}

export async function deleteUserTripPlan(userId: number, planId: number) {
  try {
    const deleted = await db
      .delete(tripPlans)
      .where(and(eq(tripPlans.id, planId), eq(tripPlans.userId, userId)))
      .returning();
    return deleted.length > 0;
  } catch (error) {
    console.error('Database trip delete failed:', error);
    throw new Error('Unable to delete trip plan.', { cause: error });
  }
}

export async function createContactMessage(payload: {
  name: string;
  email: string;
  subject: string;
  message: string;
  suggestedLocality?: string | null;
}) {
  try {
    const res = await db
      .insert(contactMessages)
      .values({
        name: payload.name,
        email: payload.email,
        subject: payload.subject,
        message: payload.message,
        suggestedLocality: payload.suggestedLocality || null,
      })
      .returning();
    return res[0];
  } catch (error) {
    console.error('Database contact save failed:', error);
    throw new Error('Unable to submit your message right now.', {
      cause: error,
    });
  }
}

export async function listContactMessages() {
  try {
    return await db
      .select()
      .from(contactMessages)
      .orderBy(desc(contactMessages.createdAt));
  } catch (error) {
    console.error('Database query failed:', error);
    throw new Error('Unable to load contact messages.', { cause: error });
  }
}

export async function updateContactMessageStatus(id: number, status: string) {
  try {
    const res = await db
      .update(contactMessages)
      .set({ status })
      .where(eq(contactMessages.id, id))
      .returning();
    return res[0] ?? null;
  } catch (error) {
    console.error('Database update failed:', error);
    throw new Error('Unable to update message status.', { cause: error });
  }
}

export interface FoodPlaceMutationPayload {
  name: string;
  locality: string;
  address: string;
  shortDescription: string;
  description: string;
  imageUrl?: string;
  estimatedPricePerPerson: number;
  minPrice: number;
  maxPrice: number;
  famousDishes: string[];
  cuisine: string;
  categories: string[];
  dietaryType: string;
  atmosphere: string;
  mealTime: string;
  isVerified: boolean;
  rating?: number | null;
  openingHours?: string | null;
  website?: string | null;
  latitude: number;
  longitude: number;
  popularityScore: number;
  isFeatured: boolean;
  isTrending: boolean;
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) +
    '-' +
    Math.random().toString(36).slice(2, 6)
  );
}

export async function createFoodPlace(payload: FoodPlaceMutationPayload) {
  try {
    await ensureSeeded();
    const imageUrl = payload.imageUrl || IMAGES.northIndian;
    const res = await db
      .insert(foodPlaces)
      .values({
        slug: slugify(payload.name),
        name: payload.name,
        locality: payload.locality,
        address: payload.address,
        shortDescription: payload.shortDescription,
        description: payload.description,
        imageUrl,
        galleryImages: [imageUrl, IMAGES.hero],
        estimatedPricePerPerson: payload.estimatedPricePerPerson,
        minPrice: payload.minPrice,
        maxPrice: payload.maxPrice,
        famousDishes: payload.famousDishes,
        cuisine: payload.cuisine,
        categories: payload.categories,
        dietaryType: payload.dietaryType,
        atmosphere: payload.atmosphere,
        mealTime: payload.mealTime,
        isVerified: payload.isVerified,
        dataSource: payload.isVerified ? 'admin_verified' : 'demo',
        rating: payload.isVerified ? (payload.rating ?? null) : null,
        openingHours: payload.isVerified ? (payload.openingHours ?? null) : null,
        website: payload.website ?? null,
        latitude: payload.latitude,
        longitude: payload.longitude,
        popularityScore: payload.popularityScore,
        isFeatured: payload.isFeatured,
        isTrending: payload.isTrending,
      })
      .returning();
    return res[0];
  } catch (error) {
    console.error('Database create place failed:', error);
    throw new Error('Unable to create food place.', { cause: error });
  }
}

export async function updateFoodPlace(
  id: number,
  payload: Partial<FoodPlaceMutationPayload>
) {
  try {
    const updateValues: Record<string, unknown> = {
      updatedAt: new Date(),
    };
    if (payload.name !== undefined) updateValues.name = payload.name;
    if (payload.locality !== undefined) updateValues.locality = payload.locality;
    if (payload.address !== undefined) updateValues.address = payload.address;
    if (payload.shortDescription !== undefined)
      updateValues.shortDescription = payload.shortDescription;
    if (payload.description !== undefined)
      updateValues.description = payload.description;
    if (payload.imageUrl !== undefined) {
      updateValues.imageUrl = payload.imageUrl;
      updateValues.galleryImages = [payload.imageUrl, IMAGES.hero];
    }
    if (payload.estimatedPricePerPerson !== undefined)
      updateValues.estimatedPricePerPerson = payload.estimatedPricePerPerson;
    if (payload.minPrice !== undefined) updateValues.minPrice = payload.minPrice;
    if (payload.maxPrice !== undefined) updateValues.maxPrice = payload.maxPrice;
    if (payload.famousDishes !== undefined)
      updateValues.famousDishes = payload.famousDishes;
    if (payload.cuisine !== undefined) updateValues.cuisine = payload.cuisine;
    if (payload.categories !== undefined)
      updateValues.categories = payload.categories;
    if (payload.dietaryType !== undefined)
      updateValues.dietaryType = payload.dietaryType;
    if (payload.atmosphere !== undefined)
      updateValues.atmosphere = payload.atmosphere;
    if (payload.mealTime !== undefined) updateValues.mealTime = payload.mealTime;
    if (payload.isVerified !== undefined) {
      updateValues.isVerified = payload.isVerified;
      updateValues.dataSource = payload.isVerified ? 'admin_verified' : 'demo';
    }
    if (payload.rating !== undefined) updateValues.rating = payload.rating;
    if (payload.openingHours !== undefined)
      updateValues.openingHours = payload.openingHours;
    if (payload.website !== undefined) updateValues.website = payload.website;
    if (payload.latitude !== undefined) updateValues.latitude = payload.latitude;
    if (payload.longitude !== undefined)
      updateValues.longitude = payload.longitude;
    if (payload.popularityScore !== undefined)
      updateValues.popularityScore = payload.popularityScore;
    if (payload.isFeatured !== undefined)
      updateValues.isFeatured = payload.isFeatured;
    if (payload.isTrending !== undefined)
      updateValues.isTrending = payload.isTrending;

    const res = await db
      .update(foodPlaces)
      .set(updateValues)
      .where(eq(foodPlaces.id, id))
      .returning();
    return res[0] ?? null;
  } catch (error) {
    console.error('Database update place failed:', error);
    throw new Error('Unable to update food place.', { cause: error });
  }
}

export async function deleteFoodPlace(id: number) {
  try {
    const res = await db
      .delete(foodPlaces)
      .where(eq(foodPlaces.id, id))
      .returning();
    return res.length > 0;
  } catch (error) {
    console.error('Database delete place failed:', error);
    throw new Error('Unable to delete food place.', { cause: error });
  }
}

export async function getAdminStats() {
  try {
    await ensureSeeded();
    const [
      placesTotal,
      verifiedTotal,
      localitiesTotal,
      favoritesTotal,
      tripsTotal,
      messagesTotal,
    ] = await Promise.all([
      db.select({ value: count() }).from(foodPlaces),
      db
        .select({ value: count() })
        .from(foodPlaces)
        .where(eq(foodPlaces.isVerified, true)),
      db.select({ value: count() }).from(localities),
      db.select({ value: count() }).from(favorites),
      db.select({ value: count() }).from(tripPlans),
      db.select({ value: count() }).from(contactMessages),
    ]);

    return {
      totalPlaces: Number(placesTotal[0]?.value ?? 0),
      verifiedPlaces: Number(verifiedTotal[0]?.value ?? 0),
      totalLocalities: Number(localitiesTotal[0]?.value ?? 0),
      totalFavorites: Number(favoritesTotal[0]?.value ?? 0),
      totalTripPlans: Number(tripsTotal[0]?.value ?? 0),
      totalMessages: Number(messagesTotal[0]?.value ?? 0),
    };
  } catch (error) {
    console.error('Database stats failed:', error);
    throw new Error('Unable to load dashboard stats.', { cause: error });
  }
}
