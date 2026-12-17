import crypto from 'node:crypto';
import { and, asc, count, desc, eq, gte, isNotNull, sql } from 'drizzle-orm';
import { db, withDbRetry } from './index.ts';
import {
  areas,
  contactMessages,
  favorites,
  foodPlaces,
  localities,
  localitySubmissions,
  reviews,
  tripPlans,
  userCustomCovers,
  users,
  type DishPriceItem,
  type LinkCheckResult,
  type TripStop,
} from './schema.ts';
import { IMAGES, SEED_FOOD_PLACES, SEED_LOCALITIES } from './seedData.ts';

let seedPromise: Promise<void> | null = null;
let seeded = false;

let schemaChecked = false;

async function ensureSchemaTablesIfMissing(): Promise<void> {
  if (schemaChecked) return;
  const check = await db.execute(
    sql`SELECT to_regclass('public.localities') AS loc, to_regclass('public.areas') AS areas, to_regclass('public.uploaded_images') AS imgs`
  );
  const row = check.rows?.[0] as
    | { loc: string | null; areas: string | null; imgs: string | null }
    | undefined;
  if (row?.loc && row?.areas && row?.imgs) {
    schemaChecked = true;
    return;
  }

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      uid TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL,
      display_name TEXT,
      role TEXT NOT NULL DEFAULT 'user',
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS localities (
      id SERIAL PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      image_url TEXT NOT NULL,
      famous_categories JSONB NOT NULL,
      avg_budget INTEGER NOT NULL,
      latitude DOUBLE PRECISION NOT NULL,
      longitude DOUBLE PRECISION NOT NULL
    );
    CREATE TABLE IF NOT EXISTS areas (
      id SERIAL PRIMARY KEY,
      area_name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      city TEXT NOT NULL DEFAULT 'Delhi',
      description TEXT NOT NULL,
      address TEXT NOT NULL,
      latitude DOUBLE PRECISION NOT NULL,
      longitude DOUBLE PRECISION NOT NULL,
      image_url TEXT NOT NULL,
      famous_categories JSONB NOT NULL DEFAULT '[]'::jsonb,
      avg_budget INTEGER NOT NULL DEFAULT 400,
      status TEXT NOT NULL DEFAULT 'approved',
      is_featured BOOLEAN NOT NULL DEFAULT FALSE,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS areas_status_idx ON areas(status);
    CREATE INDEX IF NOT EXISTS areas_name_city_idx ON areas(area_name, city);
    CREATE TABLE IF NOT EXISTS locality_submissions (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      area_name TEXT NOT NULL,
      city TEXT NOT NULL DEFAULT 'Delhi',
      description TEXT NOT NULL,
      address TEXT NOT NULL,
      latitude DOUBLE PRECISION NOT NULL,
      longitude DOUBLE PRECISION NOT NULL,
      image_url TEXT NOT NULL,
      famous_categories JSONB NOT NULL DEFAULT '[]'::jsonb,
      featured_food_places JSONB NOT NULL DEFAULT '[]'::jsonb,
      approval_status TEXT NOT NULL DEFAULT 'pending',
      admin_notes TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS locality_submissions_status_idx ON locality_submissions(approval_status);
    CREATE TABLE IF NOT EXISTS food_places (
      id SERIAL PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      locality TEXT NOT NULL,
      area_id INTEGER REFERENCES areas(id) ON DELETE SET NULL,
      address TEXT NOT NULL,
      description TEXT NOT NULL,
      short_description TEXT NOT NULL,
      image_url TEXT NOT NULL,
      gallery_images JSONB NOT NULL,
      estimated_price_per_person INTEGER NOT NULL,
      min_price INTEGER NOT NULL,
      max_price INTEGER NOT NULL,
      famous_dishes JSONB NOT NULL,
      famous_dish_prices JSONB,
      cuisine TEXT NOT NULL,
      categories JSONB NOT NULL,
      dietary_type TEXT NOT NULL,
      atmosphere TEXT NOT NULL,
      meal_time TEXT NOT NULL,
      is_verified BOOLEAN NOT NULL DEFAULT FALSE,
      data_source TEXT NOT NULL DEFAULT 'demo',
      rating DOUBLE PRECISION,
      opening_hours TEXT,
      website TEXT,
      google_place_id TEXT,
      zomato_url TEXT,
      swiggy_url TEXT,
      official_website_url TEXT,
      online_ordering_url TEXT,
      links_last_checked_at TIMESTAMP,
      link_health_status JSONB,
      latitude DOUBLE PRECISION NOT NULL,
      longitude DOUBLE PRECISION NOT NULL,
      popularity_score INTEGER NOT NULL DEFAULT 80,
      is_featured BOOLEAN NOT NULL DEFAULT FALSE,
      is_trending BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS uploaded_images (
      id TEXT PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      data_base64 TEXT NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS user_custom_covers (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      entity_type TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      image_url TEXT NOT NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS user_custom_covers_unique_idx ON user_custom_covers(user_id, entity_type, entity_id);
    CREATE TABLE IF NOT EXISTS reviews (
      id SERIAL PRIMARY KEY,
      food_place_id INTEGER NOT NULL REFERENCES food_places(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      author_name TEXT NOT NULL,
      rating INTEGER NOT NULL,
      comment TEXT NOT NULL,
      dish_image_url TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      content_hash TEXT NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      moderated_at TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS reviews_food_place_status_idx ON reviews(food_place_id, status);
    CREATE INDEX IF NOT EXISTS reviews_content_hash_idx ON reviews(food_place_id, content_hash);
    CREATE TABLE IF NOT EXISTS favorites (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      food_place_id INTEGER NOT NULL REFERENCES food_places(id) ON DELETE CASCADE,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS favorites_user_place_idx ON favorites(user_id, food_place_id);
    CREATE TABLE IF NOT EXISTS trip_plans (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      locality TEXT NOT NULL,
      total_budget INTEGER NOT NULL,
      people_count INTEGER NOT NULL,
      dietary_preference TEXT NOT NULL,
      stops JSONB NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS contact_messages (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      suggested_locality TEXT,
      status TEXT NOT NULL DEFAULT 'new',
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
  `);
  schemaChecked = true;
}

export async function ensureSeeded(): Promise<void> {
  if (seeded) return;
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      await withDbRetry(async () => {
        await ensureSchemaTablesIfMissing();

        const [{ value: locCount }] = await db
          .select({ value: count() })
          .from(localities);

        if (Number(locCount) === 0) {
          await db
            .insert(localities)
            .values(SEED_LOCALITIES)
            .onConflictDoNothing({ target: localities.slug });
        }

        const [{ value: areaCount }] = await db
          .select({ value: count() })
          .from(areas);

        if (Number(areaCount) === 0) {
          await db
            .insert(areas)
            .values(
              SEED_LOCALITIES.map((loc, idx) => ({
                areaName: loc.name,
                slug: loc.slug,
                city: 'Delhi',
                description: loc.description,
                address: `${loc.name}, New Delhi, Delhi`,
                latitude: loc.latitude,
                longitude: loc.longitude,
                imageUrl: loc.imageUrl,
                famousCategories: loc.famousCategories,
                avgBudget: loc.avgBudget,
                status: 'approved',
                isFeatured: idx < 8,
              }))
            )
            .onConflictDoNothing({ target: areas.slug });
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

        // Backfill food_places.areaId where missing
        const [allAreas, unlinkedPlaces] = await Promise.all([
          db.select({ id: areas.id, areaName: areas.areaName }).from(areas),
          db
            .select({ id: foodPlaces.id, locality: foodPlaces.locality, areaId: foodPlaces.areaId })
            .from(foodPlaces),
        ]);
        const areaMap = new Map(
          allAreas.map((a) => [a.areaName.toLowerCase(), a.id])
        );
        for (const p of unlinkedPlaces) {
          if (p.areaId === null) {
            const matchedAreaId = areaMap.get(p.locality.toLowerCase());
            if (matchedAreaId) {
              await db
                .update(foodPlaces)
                .set({ areaId: matchedAreaId })
                .where(eq(foodPlaces.id, p.id));
            }
          }
        }
      });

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

export async function listLocalitiesWithStats(search?: string) {
  try {
    await ensureSeeded();
    const [approvedAreas, allPlaces] = await withDbRetry(() =>
      Promise.all([
        db
          .select()
          .from(areas)
          .where(eq(areas.status, 'approved'))
          .orderBy(desc(areas.isFeatured), asc(areas.areaName)),
        db.select().from(foodPlaces),
      ])
    );

    const searchLower = (search || '').trim().toLowerCase();
    const filtered = searchLower
      ? approvedAreas.filter(
          (a) =>
            a.areaName.toLowerCase().includes(searchLower) ||
            a.city.toLowerCase().includes(searchLower) ||
            a.description.toLowerCase().includes(searchLower) ||
            a.address.toLowerCase().includes(searchLower) ||
            a.famousCategories.some((c) => c.toLowerCase().includes(searchLower))
        )
      : approvedAreas;

    return filtered.map((area) => {
      const places = allPlaces
        .filter(
          (p) =>
            p.areaId === area.id ||
            p.locality.toLowerCase() === area.areaName.toLowerCase()
        )
        .sort((a, b) => b.popularityScore - a.popularityScore);
      const budgetFriendly = [...places]
        .sort((a, b) => a.estimatedPricePerPerson - b.estimatedPricePerPerson)
        .slice(0, 2);
      const computedAvgBudget =
        places.length > 0
          ? Math.round(
              places.reduce((s, p) => s + p.estimatedPricePerPerson, 0) /
                places.length
            )
          : area.avgBudget;

      return {
        id: area.id,
        slug: area.slug,
        name: area.areaName,
        areaName: area.areaName,
        city: area.city,
        address: area.address,
        description: area.description,
        imageUrl: area.imageUrl,
        famousCategories: area.famousCategories,
        avgBudget: computedAvgBudget,
        latitude: area.latitude,
        longitude: area.longitude,
        status: area.status,
        isFeatured: area.isFeatured,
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
    let places = await withDbRetry(() =>
      db.select().from(foodPlaces).orderBy(desc(foodPlaces.popularityScore))
    );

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

export async function getFoodPlaceByIdOrSlug(idOrSlug: string) {
  await ensureSeeded();
  const numericId = Number(idOrSlug);
  const isNumeric = Number.isInteger(numericId) && String(numericId) === idOrSlug;

  const rows = await withDbRetry(() =>
    db
      .select()
      .from(foodPlaces)
      .where(isNumeric ? eq(foodPlaces.id, numericId) : eq(foodPlaces.slug, idOrSlug))
      .limit(1)
  );
  return rows[0] ?? null;
}

export async function getFoodPlaceDetails(idOrSlug: string) {
  try {
    const place = await getFoodPlaceByIdOrSlug(idOrSlug);
    if (!place) return null;

    const allPlaces = await withDbRetry(() => db.select().from(foodPlaces));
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

export async function listPlacesWithGooglePlaceId() {
  await ensureSeeded();
  return withDbRetry(() =>
    db
      .select({
        id: foodPlaces.id,
        name: foodPlaces.name,
        googlePlaceId: foodPlaces.googlePlaceId,
        latitude: foodPlaces.latitude,
        longitude: foodPlaces.longitude,
      })
      .from(foodPlaces)
      .where(isNotNull(foodPlaces.googlePlaceId))
  );
}

// ============================================================================
// Flavor Fiesta Community Reviews (strictly separate from Google Reviews)
// ============================================================================

export async function getPlaceCommunityReviews(
  foodPlaceId: number,
  sort: 'recent' | 'highest' | 'lowest' = 'recent'
) {
  try {
    const orderClause =
      sort === 'highest'
        ? [desc(reviews.rating), desc(reviews.createdAt)]
        : sort === 'lowest'
          ? [asc(reviews.rating), desc(reviews.createdAt)]
          : [desc(reviews.createdAt)];

    const approvedReviews = await withDbRetry(() =>
      db
        .select()
        .from(reviews)
        .where(
          and(
            eq(reviews.foodPlaceId, foodPlaceId),
            eq(reviews.status, 'approved')
          )
        )
        .orderBy(...orderClause)
    );

    const totalReviews = approvedReviews.length;
    const averageRating =
      totalReviews > 0
        ? Math.round(
            (approvedReviews.reduce((sum, r) => sum + r.rating, 0) /
              totalReviews) *
              10
          ) / 10
        : null;

    return {
      averageRating,
      totalReviews,
      reviews: approvedReviews,
    };
  } catch (error) {
    console.error('Community reviews query failed:', error);
    throw new Error('Unable to load community reviews right now.', {
      cause: error,
    });
  }
}

export async function createCommunityReview(payload: {
  foodPlaceId: number;
  userId?: number | null;
  authorName: string;
  rating: number;
  comment: string;
  dishImageUrl?: string | null;
}) {
  const normalized = `${payload.authorName.trim().toLowerCase()}::${payload.comment
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')}`;
  const contentHash = crypto.createHash('sha256').update(normalized).digest('hex');

  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  return withDbRetry(async () => {
    const duplicate = await db
      .select({ id: reviews.id })
      .from(reviews)
      .where(
        and(
          eq(reviews.foodPlaceId, payload.foodPlaceId),
          eq(reviews.contentHash, contentHash),
          gte(reviews.createdAt, oneDayAgo)
        )
      )
      .limit(1);

    if (duplicate.length > 0) {
      throw new Error(
        'DUPLICATE_REVIEW: It looks like this exact review was already submitted recently.'
      );
    }

    if (payload.userId) {
      const tenMinsAgo = new Date(Date.now() - 10 * 60 * 1000);
      const recentByUser = await db
        .select({ id: reviews.id })
        .from(reviews)
        .where(
          and(
            eq(reviews.foodPlaceId, payload.foodPlaceId),
            eq(reviews.userId, payload.userId),
            gte(reviews.createdAt, tenMinsAgo)
          )
        )
        .limit(1);

      if (recentByUser.length > 0) {
        throw new Error(
          'RATE_LIMITED: You recently submitted a review for this food place. Please wait a few minutes before submitting another.'
        );
      }
    }

    const inserted = await db
      .insert(reviews)
      .values({
        foodPlaceId: payload.foodPlaceId,
        userId: payload.userId ?? null,
        authorName: payload.authorName,
        rating: payload.rating,
        comment: payload.comment,
        dishImageUrl: payload.dishImageUrl ?? null,
        status: 'pending',
        contentHash,
      })
      .returning();

    return inserted[0];
  });
}

export async function listAllReviewsForAdmin() {
  try {
    const rows = await withDbRetry(() =>
      db
        .select({
          id: reviews.id,
          foodPlaceId: reviews.foodPlaceId,
          foodPlaceName: foodPlaces.name,
          foodPlaceLocality: foodPlaces.locality,
          userId: reviews.userId,
          authorName: reviews.authorName,
          rating: reviews.rating,
          comment: reviews.comment,
          dishImageUrl: reviews.dishImageUrl,
          status: reviews.status,
          createdAt: reviews.createdAt,
          moderatedAt: reviews.moderatedAt,
        })
        .from(reviews)
        .innerJoin(foodPlaces, eq(reviews.foodPlaceId, foodPlaces.id))
        .orderBy(desc(reviews.createdAt))
    );
    return rows;
  } catch (error) {
    console.error('Admin reviews list failed:', error);
    throw new Error('Unable to load customer reviews.', { cause: error });
  }
}

export async function moderateCommunityReview(
  reviewId: number,
  status: 'approved' | 'rejected'
) {
  return withDbRetry(async () => {
    const updated = await db
      .update(reviews)
      .set({
        status,
        moderatedAt: new Date(),
      })
      .where(eq(reviews.id, reviewId))
      .returning();
    return updated[0] ?? null;
  });
}

export async function deleteCommunityReview(reviewId: number) {
  return withDbRetry(async () => {
    const deleted = await db
      .delete(reviews)
      .where(eq(reviews.id, reviewId))
      .returning();
    return deleted.length > 0;
  });
}

// ============================================================================
// Recommendation Engine & Food Trip Planner
// ============================================================================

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
    const [allPlaces, approvedAreas] = await withDbRetry(() =>
      Promise.all([
        db.select().from(foodPlaces),
        db.select().from(areas).where(eq(areas.status, 'approved')),
      ])
    );

    const targetLoc = approvedAreas.find(
      (l) => l.areaName.toLowerCase() === input.locality.trim().toLowerCase()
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

        if (cuisineTerm && cuisineTerm !== 'any') {
          if (
            place.cuisine.toLowerCase().includes(cuisineTerm) ||
            place.categories.some((c) => c.toLowerCase().includes(cuisineTerm))
          ) {
            score += 10;
            reasons.push(`specialises in ${place.cuisine}`);
          }
        }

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

        if (atmosphere && atmosphere !== 'any') {
          if (place.atmosphere.toLowerCase() === atmosphere) {
            score += 8;
            reasons.push(`${place.atmosphere.toLowerCase()} setting`);
          }
        }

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
    const [allPlaces, approvedAreas] = await withDbRetry(() =>
      Promise.all([
        db.select().from(foodPlaces),
        db.select().from(areas).where(eq(areas.status, 'approved')),
      ])
    );

    const peopleCount = Math.max(1, Math.min(20, Number(input.peopleCount) || 2));
    const totalBudget = Math.max(200, Number(input.totalBudget) || 1200);
    const budgetPerPerson = Math.floor(totalBudget / peopleCount);
    const desiredStops = Math.max(2, Math.min(4, Number(input.stopsCount) || 3));
    const dietary = (input.dietaryPreference || 'Any').toLowerCase();

    const targetLoc = approvedAreas.find(
      (l) => l.areaName.toLowerCase() === input.locality.trim().toLowerCase()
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

// ============================================================================
// User Favorites, Trip Plans & Contact Submissions
// ============================================================================

export async function getUserFavoritePlaceIds(userId: number): Promise<number[]> {
  try {
    const rows = await withDbRetry(() =>
      db
        .select({ foodPlaceId: favorites.foodPlaceId })
        .from(favorites)
        .where(eq(favorites.userId, userId))
    );
    return rows.map((r) => r.foodPlaceId);
  } catch (error) {
    console.error('Database query failed:', error);
    throw new Error('Unable to load favorites.', { cause: error });
  }
}

export async function getUserFavoritePlaces(userId: number) {
  try {
    await ensureSeeded();
    const rows = await withDbRetry(() =>
      db
        .select({
          favoriteId: favorites.id,
          savedAt: favorites.createdAt,
          place: foodPlaces,
        })
        .from(favorites)
        .innerJoin(foodPlaces, eq(favorites.foodPlaceId, foodPlaces.id))
        .where(eq(favorites.userId, userId))
        .orderBy(desc(favorites.createdAt))
    );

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
    return await withDbRetry(async () => {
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
    });
  } catch (error) {
    console.error('Database favorite toggle failed:', error);
    throw new Error('Unable to update favorite status.', { cause: error });
  }
}

export async function getUserTripPlans(userId: number) {
  try {
    return await withDbRetry(() =>
      db
        .select()
        .from(tripPlans)
        .where(eq(tripPlans.userId, userId))
        .orderBy(desc(tripPlans.createdAt))
    );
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
    const res = await withDbRetry(() =>
      db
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
        .returning()
    );
    return res[0];
  } catch (error) {
    console.error('Database trip save failed:', error);
    throw new Error('Unable to save trip plan.', { cause: error });
  }
}

export async function deleteUserTripPlan(userId: number, planId: number) {
  try {
    const deleted = await withDbRetry(() =>
      db
        .delete(tripPlans)
        .where(and(eq(tripPlans.id, planId), eq(tripPlans.userId, userId)))
        .returning()
    );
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
    const res = await withDbRetry(() =>
      db
        .insert(contactMessages)
        .values({
          name: payload.name,
          email: payload.email,
          subject: payload.subject,
          message: payload.message,
          suggestedLocality: payload.suggestedLocality || null,
        })
        .returning()
    );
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
    return await withDbRetry(() =>
      db
        .select()
        .from(contactMessages)
        .orderBy(desc(contactMessages.createdAt))
    );
  } catch (error) {
    console.error('Database query failed:', error);
    throw new Error('Unable to load contact messages.', { cause: error });
  }
}

export async function updateContactMessageStatus(id: number, status: string) {
  try {
    const res = await withDbRetry(() =>
      db
        .update(contactMessages)
        .set({ status })
        .where(eq(contactMessages.id, id))
        .returning()
    );
    return res[0] ?? null;
  } catch (error) {
    console.error('Database update failed:', error);
    throw new Error('Unable to update message status.', { cause: error });
  }
}

// ============================================================================
// Admin Food Place Mutations & Link Health Updates
// ============================================================================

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
  famousDishPrices?: DishPriceItem[] | null;
  cuisine: string;
  categories: string[];
  dietaryType: string;
  atmosphere: string;
  mealTime: string;
  isVerified: boolean;
  rating?: number | null;
  openingHours?: string | null;
  website?: string | null;
  googlePlaceId?: string | null;
  zomatoUrl?: string | null;
  swiggyUrl?: string | null;
  officialWebsiteUrl?: string | null;
  onlineOrderingUrl?: string | null;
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
    const officialSite = payload.officialWebsiteUrl ?? payload.website ?? null;
    const res = await withDbRetry(() =>
      db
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
          famousDishPrices: payload.famousDishPrices ?? null,
          cuisine: payload.cuisine,
          categories: payload.categories,
          dietaryType: payload.dietaryType,
          atmosphere: payload.atmosphere,
          mealTime: payload.mealTime,
          isVerified: payload.isVerified,
          dataSource: payload.isVerified ? 'admin_verified' : 'demo',
          rating: payload.isVerified ? (payload.rating ?? null) : null,
          openingHours: payload.isVerified ? (payload.openingHours ?? null) : null,
          website: officialSite,
          officialWebsiteUrl: officialSite,
          googlePlaceId: payload.googlePlaceId ?? null,
          zomatoUrl: payload.zomatoUrl ?? null,
          swiggyUrl: payload.swiggyUrl ?? null,
          onlineOrderingUrl: payload.onlineOrderingUrl ?? null,
          latitude: payload.latitude,
          longitude: payload.longitude,
          popularityScore: payload.popularityScore,
          isFeatured: payload.isFeatured,
          isTrending: payload.isTrending,
        })
        .returning()
    );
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
    if (payload.famousDishPrices !== undefined)
      updateValues.famousDishPrices = payload.famousDishPrices;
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
    if (payload.officialWebsiteUrl !== undefined) {
      updateValues.officialWebsiteUrl = payload.officialWebsiteUrl;
      updateValues.website = payload.officialWebsiteUrl;
    } else if (payload.website !== undefined) {
      updateValues.website = payload.website;
      updateValues.officialWebsiteUrl = payload.website;
    }
    if (payload.googlePlaceId !== undefined)
      updateValues.googlePlaceId = payload.googlePlaceId;
    if (payload.zomatoUrl !== undefined) updateValues.zomatoUrl = payload.zomatoUrl;
    if (payload.swiggyUrl !== undefined) updateValues.swiggyUrl = payload.swiggyUrl;
    if (payload.onlineOrderingUrl !== undefined)
      updateValues.onlineOrderingUrl = payload.onlineOrderingUrl;
    if (payload.latitude !== undefined) updateValues.latitude = payload.latitude;
    if (payload.longitude !== undefined)
      updateValues.longitude = payload.longitude;
    if (payload.popularityScore !== undefined)
      updateValues.popularityScore = payload.popularityScore;
    if (payload.isFeatured !== undefined)
      updateValues.isFeatured = payload.isFeatured;
    if (payload.isTrending !== undefined)
      updateValues.isTrending = payload.isTrending;

    const res = await withDbRetry(() =>
      db
        .update(foodPlaces)
        .set(updateValues)
        .where(eq(foodPlaces.id, id))
        .returning()
    );
    return res[0] ?? null;
  } catch (error) {
    console.error('Database update place failed:', error);
    throw new Error('Unable to update food place.', { cause: error });
  }
}

export async function updateFoodPlaceLinkHealth(
  id: number,
  healthStatus: Record<string, LinkCheckResult>
) {
  const res = await withDbRetry(() =>
    db
      .update(foodPlaces)
      .set({
        linkHealthStatus: healthStatus,
        linksLastCheckedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(foodPlaces.id, id))
      .returning()
  );
  return res[0] ?? null;
}

export async function deleteFoodPlace(id: number) {
  try {
    const res = await withDbRetry(() =>
      db.delete(foodPlaces).where(eq(foodPlaces.id, id)).returning()
    );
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
      withGoogleIdTotal,
      localitiesTotal,
      pendingLocalitiesTotal,
      favoritesTotal,
      tripsTotal,
      messagesTotal,
      pendingReviewsTotal,
      approvedReviewsTotal,
    ] = await withDbRetry(() =>
      Promise.all([
        db.select({ value: count() }).from(foodPlaces),
        db
          .select({ value: count() })
          .from(foodPlaces)
          .where(eq(foodPlaces.isVerified, true)),
        db
          .select({ value: count() })
          .from(foodPlaces)
          .where(isNotNull(foodPlaces.googlePlaceId)),
        db
          .select({ value: count() })
          .from(areas)
          .where(eq(areas.status, 'approved')),
        db
          .select({ value: count() })
          .from(localitySubmissions)
          .where(eq(localitySubmissions.approvalStatus, 'pending')),
        db.select({ value: count() }).from(favorites),
        db.select({ value: count() }).from(tripPlans),
        db.select({ value: count() }).from(contactMessages),
        db
          .select({ value: count() })
          .from(reviews)
          .where(eq(reviews.status, 'pending')),
        db
          .select({ value: count() })
          .from(reviews)
          .where(eq(reviews.status, 'approved')),
      ])
    );

    return {
      totalPlaces: Number(placesTotal[0]?.value ?? 0),
      verifiedPlaces: Number(verifiedTotal[0]?.value ?? 0),
      placesWithGoogleId: Number(withGoogleIdTotal[0]?.value ?? 0),
      totalLocalities: Number(localitiesTotal[0]?.value ?? 0),
      pendingLocalitySubmissions: Number(pendingLocalitiesTotal[0]?.value ?? 0),
      totalFavorites: Number(favoritesTotal[0]?.value ?? 0),
      totalTripPlans: Number(tripsTotal[0]?.value ?? 0),
      totalMessages: Number(messagesTotal[0]?.value ?? 0),
      pendingReviews: Number(pendingReviewsTotal[0]?.value ?? 0),
      approvedReviews: Number(approvedReviewsTotal[0]?.value ?? 0),
    };
  } catch (error) {
    console.error('Database stats failed:', error);
    throw new Error('Unable to load dashboard stats.', { cause: error });
  }
}

export interface LocalityPayload {
  areaName: string;
  city: string;
  description: string;
  address: string;
  latitude: number;
  longitude: number;
  imageUrl?: string;
  famousCategories: string[];
  featuredFoodPlaces?: string[];
  avgBudget?: number;
  isFeatured?: boolean;
}

function normalizeLocalityName(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function findDuplicateArea(
  areaName: string,
  city: string,
  latitude: number,
  longitude: number,
  excludeAreaId?: number
): Promise<{ duplicateType: 'approved' | 'pending'; matchedName: string } | null> {
  await ensureSeeded();
  const targetNorm = normalizeLocalityName(areaName);
  const targetCity = normalizeLocalityName(city || 'Delhi');

  const [existingAreas, pendingSubs] = await withDbRetry(() =>
    Promise.all([
      db.select().from(areas),
      db
        .select()
        .from(localitySubmissions)
        .where(eq(localitySubmissions.approvalStatus, 'pending')),
    ])
  );

  for (const area of existingAreas) {
    if (excludeAreaId && area.id === excludeAreaId) continue;
    const areaNorm = normalizeLocalityName(area.areaName);
    const cityNorm = normalizeLocalityName(area.city);
    if (areaNorm === targetNorm && cityNorm === targetCity) {
      return { duplicateType: 'approved', matchedName: area.areaName };
    }
    const dist = haversineKm(latitude, longitude, area.latitude, area.longitude);
    if (
      dist <= 0.35 &&
      (areaNorm.includes(targetNorm) || targetNorm.includes(areaNorm))
    ) {
      return { duplicateType: 'approved', matchedName: area.areaName };
    }
  }

  for (const sub of pendingSubs) {
    const subNorm = normalizeLocalityName(sub.areaName);
    const cityNorm = normalizeLocalityName(sub.city);
    if (subNorm === targetNorm && cityNorm === targetCity) {
      return { duplicateType: 'pending', matchedName: sub.areaName };
    }
  }

  return null;
}

export async function listAllAreasForAdmin() {
  try {
    await ensureSeeded();
    const [allAreas, allPlaces] = await withDbRetry(() =>
      Promise.all([
        db
          .select()
          .from(areas)
          .orderBy(desc(areas.isFeatured), asc(areas.areaName)),
        db
          .select({ id: foodPlaces.id, locality: foodPlaces.locality, areaId: foodPlaces.areaId })
          .from(foodPlaces),
      ])
    );

    return allAreas.map((area) => {
      const placeCount = allPlaces.filter(
        (p) =>
          p.areaId === area.id ||
          p.locality.toLowerCase() === area.areaName.toLowerCase()
      ).length;
      return { ...area, placeCount };
    });
  } catch (error) {
    console.error('Database listAllAreasForAdmin failed:', error);
    throw new Error('Unable to load localities for admin.', { cause: error });
  }
}

export async function createApprovedArea(
  payload: LocalityPayload,
  createdByUserId: number | null
) {
  try {
    await ensureSeeded();
    const duplicate = await findDuplicateArea(
      payload.areaName,
      payload.city,
      payload.latitude,
      payload.longitude
    );
    if (duplicate) {
      throw new Error(
        `DUPLICATE_LOCALITY: "${duplicate.matchedName}" already exists${
          duplicate.duplicateType === 'pending' ? ' in the pending approval queue' : ''
        }.`
      );
    }

    const slug = slugify(payload.areaName);
    const imageUrl = payload.imageUrl || IMAGES.hero;
    const rows = await withDbRetry(() =>
      db
        .insert(areas)
        .values({
          areaName: payload.areaName,
          slug,
          city: payload.city || 'Delhi',
          description: payload.description,
          address: payload.address,
          latitude: payload.latitude,
          longitude: payload.longitude,
          imageUrl,
          famousCategories: payload.famousCategories.length
            ? payload.famousCategories
            : ['Street Food', 'North Indian'],
          avgBudget: payload.avgBudget ?? 400,
          status: 'approved',
          isFeatured: Boolean(payload.isFeatured),
          createdBy: createdByUserId,
        })
        .returning()
    );
    return rows[0];
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('DUPLICATE_LOCALITY:')) {
      throw error;
    }
    console.error('Database createApprovedArea failed:', error);
    throw new Error('Unable to create locality.', { cause: error });
  }
}

export async function updateApprovedArea(
  id: number,
  payload: Partial<LocalityPayload> & { status?: string }
) {
  try {
    await ensureSeeded();
    const existingRows = await withDbRetry(() =>
      db.select().from(areas).where(eq(areas.id, id)).limit(1)
    );
    const existing = existingRows[0];
    if (!existing) return null;

    if (
      payload.areaName &&
      normalizeLocalityName(payload.areaName) !==
        normalizeLocalityName(existing.areaName)
    ) {
      const duplicate = await findDuplicateArea(
        payload.areaName,
        payload.city || existing.city,
        payload.latitude ?? existing.latitude,
        payload.longitude ?? existing.longitude,
        id
      );
      if (duplicate) {
        throw new Error(
          `DUPLICATE_LOCALITY: "${duplicate.matchedName}" already exists.`
        );
      }
    }

    const updateObj: Partial<typeof areas.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (payload.areaName !== undefined) updateObj.areaName = payload.areaName;
    if (payload.city !== undefined) updateObj.city = payload.city;
    if (payload.description !== undefined) updateObj.description = payload.description;
    if (payload.address !== undefined) updateObj.address = payload.address;
    if (payload.latitude !== undefined) updateObj.latitude = payload.latitude;
    if (payload.longitude !== undefined) updateObj.longitude = payload.longitude;
    if (payload.imageUrl !== undefined) updateObj.imageUrl = payload.imageUrl;
    if (payload.famousCategories !== undefined)
      updateObj.famousCategories = payload.famousCategories;
    if (payload.avgBudget !== undefined) updateObj.avgBudget = payload.avgBudget;
    if (payload.isFeatured !== undefined) updateObj.isFeatured = payload.isFeatured;
    if (payload.status !== undefined) updateObj.status = payload.status;

    const updated = await withDbRetry(() =>
      db.update(areas).set(updateObj).where(eq(areas.id, id)).returning()
    );

    // Keep linked food_places locality string in sync when area name changes
    if (
      updated[0] &&
      payload.areaName &&
      payload.areaName !== existing.areaName
    ) {
      await withDbRetry(() =>
        db
          .update(foodPlaces)
          .set({ locality: payload.areaName!, areaId: id })
          .where(eq(foodPlaces.locality, existing.areaName))
      );
    }

    return updated[0] ?? null;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('DUPLICATE_LOCALITY:')) {
      throw error;
    }
    console.error('Database updateApprovedArea failed:', error);
    throw new Error('Unable to update locality.', { cause: error });
  }
}

export async function deleteApprovedArea(id: number): Promise<boolean> {
  try {
    await ensureSeeded();
    const deleted = await withDbRetry(() =>
      db.delete(areas).where(eq(areas.id, id)).returning({ id: areas.id })
    );
    return deleted.length > 0;
  } catch (error) {
    console.error('Database deleteApprovedArea failed:', error);
    throw new Error('Unable to delete locality.', { cause: error });
  }
}

export async function createLocalitySubmission(
  userId: number,
  payload: LocalityPayload
) {
  try {
    await ensureSeeded();
    const duplicate = await findDuplicateArea(
      payload.areaName,
      payload.city,
      payload.latitude,
      payload.longitude
    );
    if (duplicate) {
      throw new Error(
        `DUPLICATE_LOCALITY: "${duplicate.matchedName}" already exists${
          duplicate.duplicateType === 'pending'
            ? ' as a pending submission awaiting review'
            : ' in Flavor Fiesta'
        }.`
      );
    }

    const rows = await withDbRetry(() =>
      db
        .insert(localitySubmissions)
        .values({
          userId,
          areaName: payload.areaName,
          city: payload.city || 'Delhi',
          description: payload.description,
          address: payload.address,
          latitude: payload.latitude,
          longitude: payload.longitude,
          imageUrl: payload.imageUrl || IMAGES.hero,
          famousCategories: payload.famousCategories.length
            ? payload.famousCategories
            : ['Street Food'],
          featuredFoodPlaces: payload.featuredFoodPlaces || [],
          approvalStatus: 'pending',
        })
        .returning()
    );
    return rows[0];
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('DUPLICATE_LOCALITY:')) {
      throw error;
    }
    console.error('Database createLocalitySubmission failed:', error);
    throw new Error('Unable to submit locality.', { cause: error });
  }
}

export async function listUserLocalitySubmissions(userId: number) {
  try {
    await ensureSeeded();
    return await withDbRetry(() =>
      db
        .select()
        .from(localitySubmissions)
        .where(eq(localitySubmissions.userId, userId))
        .orderBy(desc(localitySubmissions.createdAt))
    );
  } catch (error) {
    console.error('Database listUserLocalitySubmissions failed:', error);
    throw new Error('Unable to load your locality submissions.', { cause: error });
  }
}

export async function listLocalitySubmissionsForAdmin() {
  try {
    await ensureSeeded();
    const rows = await withDbRetry(() =>
      db
        .select({
          submission: localitySubmissions,
          submitterName: users.displayName,
          submitterEmail: users.email,
        })
        .from(localitySubmissions)
        .leftJoin(users, eq(localitySubmissions.userId, users.id))
        .orderBy(desc(localitySubmissions.createdAt))
    );
    return rows.map((r) => ({
      ...r.submission,
      submitterName: r.submitterName || r.submitterEmail?.split('@')[0] || 'Community Member',
      submitterEmail: r.submitterEmail || null,
    }));
  } catch (error) {
    console.error('Database listLocalitySubmissionsForAdmin failed:', error);
    throw new Error('Unable to load locality submissions.', { cause: error });
  }
}

export async function moderateLocalitySubmission(
  submissionId: number,
  action: 'approved' | 'rejected',
  adminNotes: string | null,
  isFeatured = false
) {
  try {
    await ensureSeeded();
    const rows = await withDbRetry(() =>
      db
        .select()
        .from(localitySubmissions)
        .where(eq(localitySubmissions.id, submissionId))
        .limit(1)
    );
    const sub = rows[0];
    if (!sub) return null;

    let createdArea: typeof areas.$inferSelect | null = null;
    if (action === 'approved') {
      // Check if an approved area with same name already exists
      const existingApproved = await withDbRetry(() =>
        db.select().from(areas)
      );
      const match = existingApproved.find(
        (a) =>
          normalizeLocalityName(a.areaName) ===
            normalizeLocalityName(sub.areaName) &&
          normalizeLocalityName(a.city) === normalizeLocalityName(sub.city)
      );
      if (match) {
        createdArea = match;
      } else {
        const inserted = await withDbRetry(() =>
          db
            .insert(areas)
            .values({
              areaName: sub.areaName,
              slug: slugify(sub.areaName),
              city: sub.city,
              description: sub.description,
              address: sub.address,
              latitude: sub.latitude,
              longitude: sub.longitude,
              imageUrl: sub.imageUrl,
              famousCategories: sub.famousCategories,
              avgBudget: 400,
              status: 'approved',
              isFeatured,
              createdBy: sub.userId,
            })
            .returning()
        );
        createdArea = inserted[0] ?? null;
      }
    }

    const updatedSub = await withDbRetry(() =>
      db
        .update(localitySubmissions)
        .set({
          approvalStatus: action,
          adminNotes: adminNotes || null,
          updatedAt: new Date(),
        })
        .where(eq(localitySubmissions.id, submissionId))
        .returning()
    );

    return {
      submission: updatedSub[0],
      area: createdArea,
    };
  } catch (error) {
    console.error('Database moderateLocalitySubmission failed:', error);
    throw new Error('Unable to update locality submission.', { cause: error });
  }
}

export async function deleteLocalitySubmission(id: number): Promise<boolean> {
  try {
    await ensureSeeded();
    const deleted = await withDbRetry(() =>
      db
        .delete(localitySubmissions)
        .where(eq(localitySubmissions.id, id))
        .returning({ id: localitySubmissions.id })
    );
    return deleted.length > 0;
  } catch (error) {
    console.error('Database deleteLocalitySubmission failed:', error);
    throw new Error('Unable to delete locality submission.', { cause: error });
  }
}

export async function getUserCustomCovers(userId: number) {
  try {
    await ensureSeeded();
    return await withDbRetry(() =>
      db
        .select()
        .from(userCustomCovers)
        .where(eq(userCustomCovers.userId, userId))
    );
  } catch (error) {
    console.error('Database getUserCustomCovers failed:', error);
    throw new Error('Unable to load custom cover images.', { cause: error });
  }
}

export async function upsertUserCustomCover(
  userId: number,
  entityType: 'food_place' | 'area',
  entityId: number,
  imageUrl: string
) {
  try {
    await ensureSeeded();
    const existing = await withDbRetry(() =>
      db
        .select()
        .from(userCustomCovers)
        .where(
          and(
            eq(userCustomCovers.userId, userId),
            eq(userCustomCovers.entityType, entityType),
            eq(userCustomCovers.entityId, entityId)
          )
        )
        .limit(1)
    );

    if (existing.length > 0) {
      const updated = await withDbRetry(() =>
        db
          .update(userCustomCovers)
          .set({ imageUrl, updatedAt: new Date() })
          .where(eq(userCustomCovers.id, existing[0].id))
          .returning()
      );
      return updated[0];
    }

    const inserted = await withDbRetry(() =>
      db
        .insert(userCustomCovers)
        .values({ userId, entityType, entityId, imageUrl })
        .returning()
    );
    return inserted[0];
  } catch (error) {
    console.error('Database upsertUserCustomCover failed:', error);
    throw new Error('Unable to save custom cover image.', { cause: error });
  }
}

export async function deleteUserCustomCover(
  userId: number,
  entityType: 'food_place' | 'area',
  entityId: number
): Promise<boolean> {
  try {
    await ensureSeeded();
    const deleted = await withDbRetry(() =>
      db
        .delete(userCustomCovers)
        .where(
          and(
            eq(userCustomCovers.userId, userId),
            eq(userCustomCovers.entityType, entityType),
            eq(userCustomCovers.entityId, entityId)
          )
        )
        .returning({ id: userCustomCovers.id })
    );
    return deleted.length > 0;
  } catch (error) {
    console.error('Database deleteUserCustomCover failed:', error);
    throw new Error('Unable to remove custom cover image.', { cause: error });
  }
}

export async function updateFoodPlaceCoverImage(
  foodPlaceId: number,
  imageUrl: string
) {
  try {
    await ensureSeeded();
    const updated = await withDbRetry(() =>
      db
        .update(foodPlaces)
        .set({ imageUrl, updatedAt: new Date() })
        .where(eq(foodPlaces.id, foodPlaceId))
        .returning()
    );
    return updated[0] ?? null;
  } catch (error) {
    console.error('Database updateFoodPlaceCoverImage failed:', error);
    throw new Error('Unable to update cover image.', { cause: error });
  }
}

export async function updateAreaCoverImage(areaId: number, imageUrl: string) {
  try {
    await ensureSeeded();
    const updated = await withDbRetry(() =>
      db
        .update(areas)
        .set({ imageUrl, updatedAt: new Date() })
        .where(eq(areas.id, areaId))
        .returning()
    );
    return updated[0] ?? null;
  } catch (error) {
    console.error('Database updateAreaCoverImage failed:', error);
    throw new Error('Unable to update locality cover image.', { cause: error });
  }
}

