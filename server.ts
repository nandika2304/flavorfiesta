import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import defaultFirebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import {
  computeRecommendations,
  createApprovedArea,
  createCommunityReview,
  createContactMessage,
  createFoodPlace,
  createLocalitySubmission,
  deleteApprovedArea,
  deleteCommunityReview,
  deleteFoodPlace,
  deleteLocalitySubmission,
  deleteUserCustomCover,
  deleteUserTripPlan,
  generateFoodTripPlan,
  getAdminStats,
  getFoodPlaceByIdOrSlug,
  getFoodPlaceDetails,
  getPlaceCommunityReviews,
  getUserCustomCovers,
  getUserFavoritePlaceIds,
  getUserFavoritePlaces,
  getUserTripPlans,
  listAllAreasForAdmin,
  listAllReviewsForAdmin,
  listContactMessages,
  listFoodPlaces,
  listLocalitiesWithStats,
  listLocalitySubmissionsForAdmin,
  listPlacesWithGooglePlaceId,
  listUserLocalitySubmissions,
  moderateCommunityReview,
  moderateLocalitySubmission,
  saveUserTripPlan,
  toggleUserFavorite,
  updateApprovedArea,
  updateAreaCoverImage,
  updateContactMessageStatus,
  updateFoodPlace,
  updateFoodPlaceCoverImage,
  updateFoodPlaceLinkHealth,
  upsertUserCustomCover,
  type FoodPlaceMutationPayload,
} from './src/db/queries.ts';
import type { DishPriceItem } from './src/db/schema.ts';
import { compareFoodPlaces } from './src/lib/comparisonEngine.ts';
import {
  fetchGooglePlaceLiveDetails,
  hasGooglePlacesKeyConfigured,
  invalidateGooglePlaceCache,
  searchGooglePlaceCandidates,
} from './src/lib/googlePlaces.ts';
import {
  getUploadedImageById,
  saveUploadedImage,
} from './src/lib/imageStorage.ts';
import { checkExternalLinkSafetyAndHealth } from './src/lib/linkChecker.ts';
import {
  optionalAuth,
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from './src/middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProd = process.env.NODE_ENV === 'production';

function resolveServerPort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    } else if (args[i].startsWith('--port=')) {
      const parsed = Number(args[i].slice('--port='.length));
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    }
  }
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT) || 3000;
  if (!isProd && envPort && nginxPort && envPort === nginxPort) {
    return defaultAppPort;
  }
  return Number.isInteger(envPort) && envPort > 0 ? envPort : defaultAppPort;
}

const PORT = resolveServerPort();

// Lightweight per-IP rate limiter for public review submissions
const reviewSubmitRateMap = new Map<string, number[]>();
const REVIEW_WINDOW_MS = 15 * 60 * 1000;
const MAX_REVIEWS_PER_WINDOW = 5;

function isRateLimitedForReview(ipKey: string): boolean {
  const now = Date.now();
  const timestamps = (reviewSubmitRateMap.get(ipKey) || []).filter(
    (ts) => now - ts < REVIEW_WINDOW_MS
  );
  if (timestamps.length >= MAX_REVIEWS_PER_WINDOW) {
    reviewSubmitRateMap.set(ipKey, timestamps);
    return true;
  }
  timestamps.push(now);
  reviewSubmitRateMap.set(ipKey, timestamps);
  return false;
}

function isValidHttpUrl(value: string | null | undefined): boolean {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isSafeImagePath(value: string | null | undefined): boolean {
  if (!value) return true;
  if (value.startsWith('/src/assets/images/')) return true;
  if (/^\/api\/uploads\/[0-9a-f-]{36}$/i.test(value)) return true;
  return isValidHttpUrl(value);
}

function isValidGooglePlaceId(value: string | null | undefined): boolean {
  if (!value) return true;
  return /^[A-Za-z0-9_-]{10,200}$/.test(value);
}

function sanitizeString(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function parseNumber(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function parseStringArray(value: unknown, maxItems = 15): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => sanitizeString(item, 80))
      .filter(Boolean)
      .slice(0, maxItems);
  }
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, maxItems);
  }
  return [];
}

function parseDishPrices(value: unknown): DishPriceItem[] | null {
  if (!Array.isArray(value)) return null;
  const parsed: DishPriceItem[] = [];
  for (const item of value.slice(0, 15)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as { name?: unknown; price?: unknown };
    const name = sanitizeString(obj.name, 80);
    const price = Math.round(parseNumber(obj.price, 0));
    if (name && price >= 10 && price <= 50000) {
      parsed.push({ name, price });
    }
  }
  return parsed.length > 0 ? parsed : null;
}

function startPeriodicGoogleRatingsRefresh() {
  const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
  setInterval(() => {
    if (!hasGooglePlacesKeyConfigured()) return;
    void (async () => {
      try {
        const linkedPlaces = await listPlacesWithGooglePlaceId();
        for (const p of linkedPlaces) {
          if (!p.googlePlaceId) continue;
          await fetchGooglePlaceLiveDetails(p.googlePlaceId, {
            forceRefresh: true,
            fallbackName: p.name,
            lat: p.latitude,
            lng: p.longitude,
          });
        }
      } catch (err) {
        console.warn('Periodic Google Places refresh skipped:', err);
      }
    })();
  }, SIX_HOURS_MS);
}

function resolveDistDir(): string {
  const cwdDist = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(path.join(cwdDist, 'index.html'))) {
    return cwdDist;
  }
  if (fs.existsSync(path.join(__dirname, 'index.html'))) {
    return __dirname;
  }
  return path.resolve(__dirname, 'dist');
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', port: PORT });
  });

  app.get('/api/public-config', (_req, res) => {
    res.json({
      googleMapsApiKey: (process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim(),
      firebaseConfig: {
        apiKey: (
          process.env.VITE_FIREBASE_API_KEY ||
          process.env.FIREBASE_API_KEY ||
          defaultFirebaseConfig.apiKey ||
          ''
        ).trim(),
        authDomain: (
          process.env.VITE_FIREBASE_AUTH_DOMAIN ||
          process.env.FIREBASE_AUTH_DOMAIN ||
          defaultFirebaseConfig.authDomain ||
          ''
        ).trim(),
        projectId: (
          process.env.VITE_FIREBASE_PROJECT_ID ||
          process.env.FIREBASE_PROJECT_ID ||
          defaultFirebaseConfig.projectId ||
          ''
        ).trim(),
        storageBucket: (
          process.env.VITE_FIREBASE_STORAGE_BUCKET ||
          process.env.FIREBASE_STORAGE_BUCKET ||
          defaultFirebaseConfig.storageBucket ||
          ''
        ).trim(),
        messagingSenderId: (
          process.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
          process.env.FIREBASE_MESSAGING_SENDER_ID ||
          defaultFirebaseConfig.messagingSenderId ||
          ''
        ).trim(),
        appId: (
          process.env.VITE_FIREBASE_APP_ID ||
          process.env.FIREBASE_APP_ID ||
          defaultFirebaseConfig.appId ||
          ''
        ).trim(),
      },
    });
  });

  app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = req.dbUser!;
      const [favoriteIds, customCovers] = await Promise.all([
        getUserFavoritePlaceIds(dbUser.id),
        getUserCustomCovers(dbUser.id),
      ]);
      res.json({ user: dbUser, favoriteIds, customCovers });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to load profile';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/localities', async (req, res) => {
    try {
      const search = sanitizeString(req.query.search, 100);
      const data = await listLocalitiesWithStats(search || undefined);
      res.json({ localities: data });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to load localities';
      res.status(500).json({ error: message });
    }
  });

  // Persistent image upload & serving (magic-byte validated JPG/PNG/WEBP, max 5 MB)
  app.post('/api/uploads/image', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
      if (!dataUrl) {
        return res.status(400).json({ error: 'Image payload is required.' });
      }
      const saved = await saveUploadedImage({
        dataUrlOrBase64: dataUrl,
        userId: req.dbUser!.id,
      });
      res.status(201).json(saved);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to upload image.';
      res.status(400).json({ error: message });
    }
  });

  app.get('/api/uploads/:id', async (req, res) => {
    try {
      const id = sanitizeString(req.params.id, 64);
      const image = await getUploadedImageById(id);
      if (!image) {
        return res.status(404).json({ error: 'Image not found.' });
      }
      res.setHeader('Content-Type', image.mimeType);
      res.setHeader('Content-Length', String(image.buffer.length));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.send(image.buffer);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to serve image.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/custom-covers', requireAuth, async (req: AuthRequest, res) => {
    try {
      const covers = await getUserCustomCovers(req.dbUser!.id);
      res.json({ customCovers: covers });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to load custom covers.';
      res.status(500).json({ error: message });
    }
  });

  app.put('/api/cover-image', requireAuth, async (req: AuthRequest, res) => {
    try {
      const entityTypeRaw = sanitizeString(req.body?.entityType, 20);
      const entityId = Number(req.body?.entityId);
      const imageUrl = sanitizeString(req.body?.imageUrl, 400);
      const applyGlobally = req.body?.applyGlobally !== false;

      if (
        (entityTypeRaw !== 'food_place' && entityTypeRaw !== 'area') ||
        !Number.isInteger(entityId) ||
        entityId <= 0
      ) {
        return res.status(400).json({ error: 'Valid entityType and entityId are required.' });
      }
      if (!imageUrl || !isSafeImagePath(imageUrl)) {
        return res.status(400).json({ error: 'Valid image URL is required.' });
      }

      const isAdminUser = req.dbUser?.role === 'admin';
      if (isAdminUser && applyGlobally) {
        if (entityTypeRaw === 'food_place') {
          const updated = await updateFoodPlaceCoverImage(entityId, imageUrl);
          if (!updated) {
            return res.status(404).json({ error: 'Food place not found.' });
          }
          // Also remove any personal override for this admin so the global image takes effect immediately
          await deleteUserCustomCover(req.dbUser!.id, 'food_place', entityId);
          return res.json({ scope: 'global', imageUrl: updated.imageUrl, place: updated });
        } else {
          const updated = await updateAreaCoverImage(entityId, imageUrl);
          if (!updated) {
            return res.status(404).json({ error: 'Locality not found.' });
          }
          await deleteUserCustomCover(req.dbUser!.id, 'area', entityId);
          return res.json({ scope: 'global', imageUrl: updated.imageUrl, area: updated });
        }
      }

      const saved = await upsertUserCustomCover(
        req.dbUser!.id,
        entityTypeRaw,
        entityId,
        imageUrl
      );
      return res.json({ scope: 'personal', imageUrl: saved.imageUrl, customCover: saved });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to save cover image.';
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/cover-image', requireAuth, async (req: AuthRequest, res) => {
    try {
      const entityTypeRaw = sanitizeString(req.body?.entityType, 20);
      const entityId = Number(req.body?.entityId);
      const defaultFallback = sanitizeString(req.body?.defaultImageUrl, 400);
      const applyGlobally = req.body?.applyGlobally === true;

      if (
        (entityTypeRaw !== 'food_place' && entityTypeRaw !== 'area') ||
        !Number.isInteger(entityId) ||
        entityId <= 0
      ) {
        return res.status(400).json({ error: 'Valid entityType and entityId are required.' });
      }

      await deleteUserCustomCover(req.dbUser!.id, entityTypeRaw, entityId);

      if (
        req.dbUser?.role === 'admin' &&
        applyGlobally &&
        defaultFallback &&
        isSafeImagePath(defaultFallback)
      ) {
        if (entityTypeRaw === 'food_place') {
          await updateFoodPlaceCoverImage(entityId, defaultFallback);
        } else {
          await updateAreaCoverImage(entityId, defaultFallback);
        }
      }

      res.json({ removed: true });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to remove custom cover image.';
      res.status(500).json({ error: message });
    }
  });

  // Smart Food Place Comparison API (2-4 places, honest data-driven weighted scoring)
  app.post('/api/compare', async (req, res) => {
    try {
      const body = req.body ?? {};
      const rawIds = Array.isArray(body.placeIds) ? body.placeIds : [];
      const placeIds: number[] = Array.from(
        new Set(
          rawIds
            .map((id: unknown) => Number(id))
            .filter((n: number) => Number.isInteger(n) && n > 0)
        )
      ).slice(0, 4) as number[];

      if (placeIds.length < 2) {
        return res.status(400).json({
          error: 'Please select between 2 and 4 food places to compare.',
        });
      }

      const prefs = body.preferences ?? {};
      const weights = body.weights ?? {};

      const result = await compareFoodPlaces({
        placeIds,
        preferences: {
          budgetPerPerson: Math.max(50, Math.min(25000, parseNumber(prefs.budgetPerPerson, 500))),
          peopleCount: Math.max(1, Math.min(30, parseNumber(prefs.peopleCount, 2))),
          dietaryPreference: sanitizeString(prefs.dietaryPreference, 40) || 'Any',
          cuisine: sanitizeString(prefs.cuisine, 60) || 'Any',
          categories: parseStringArray(prefs.categories, 10),
          craving: sanitizeString(prefs.craving, 100),
          preferredLocality: sanitizeString(prefs.preferredLocality, 80) || 'All Delhi',
          atmosphere: sanitizeString(prefs.atmosphere, 60) || 'Any',
        },
        weights: {
          taste: parseNumber(weights.taste, 30),
          price: parseNumber(weights.price, 25),
          preference: parseNumber(weights.preference, 25),
          ratings: parseNumber(weights.ratings, 10),
          location: parseNumber(weights.location, 10),
        },
      });

      res.json(result);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to compare food places.';
      res.status(400).json({ error: message });
    }
  });

  // Create Locality: Admins publish immediately to `areas`; regular users submit to `locality_submissions` for approval
  app.post('/api/localities/submit', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body ?? {};
      const areaName = sanitizeString(body.areaName, 100);
      const city = sanitizeString(body.city, 60) || 'Delhi';
      const description = sanitizeString(body.description, 800);
      const address = sanitizeString(body.address, 240);
      const latitude = parseNumber(body.latitude, 28.6139);
      const longitude = parseNumber(body.longitude, 77.209);
      const imageUrl = sanitizeString(body.imageUrl, 400);
      const famousCategories = parseStringArray(body.famousCategories, 10);
      const featuredFoodPlaces = parseStringArray(body.featuredFoodPlaces, 10);
      const avgBudget = Math.max(100, Math.min(10000, parseNumber(body.avgBudget, 400)));

      if (areaName.length < 2) {
        return res.status(400).json({ error: 'Locality name must be at least 2 characters.' });
      }
      if (description.length < 10) {
        return res.status(400).json({
          error: 'Please provide a short description (at least 10 characters).',
        });
      }
      if (address.length < 4) {
        return res.status(400).json({ error: 'Please provide the full address or area location.' });
      }
      if (latitude < 27.5 || latitude > 29.5 || longitude < 76.0 || longitude > 78.5) {
        return res.status(400).json({
          error: 'Coordinates should be within the Delhi NCR region (lat ~28.4–28.9, lng ~76.8–77.6).',
        });
      }
      if (imageUrl && !isSafeImagePath(imageUrl)) {
        return res.status(400).json({ error: 'Invalid cover image URL.' });
      }

      if (req.dbUser?.role === 'admin') {
        const created = await createApprovedArea(
          {
            areaName,
            city,
            description,
            address,
            latitude,
            longitude,
            imageUrl: imageUrl || undefined,
            famousCategories,
            avgBudget,
            isFeatured: Boolean(body.isFeatured),
          },
          req.dbUser.id
        );
        return res.status(201).json({
          mode: 'published',
          area: created,
          message: `"${created.areaName}" has been published immediately and is now live across Flavor Fiesta.`,
        });
      }

      const submitted = await createLocalitySubmission(req.dbUser!.id, {
        areaName,
        city,
        description,
        address,
        latitude,
        longitude,
        imageUrl: imageUrl || undefined,
        famousCategories,
        featuredFoodPlaces,
        avgBudget,
      });

      return res.status(201).json({
        mode: 'pending_approval',
        submission: submitted,
        message: `"${submitted.areaName}" has been submitted for admin approval. It will appear publicly once reviewed.`,
      });
    } catch (error: unknown) {
      if (error instanceof Error && error.message.startsWith('DUPLICATE_LOCALITY:')) {
        return res.status(409).json({
          error: error.message.replace('DUPLICATE_LOCALITY:', '').trim(),
        });
      }
      const message =
        error instanceof Error ? error.message : 'Failed to save locality.';
      res.status(500).json({ error: message });
    }
  });

  app.get(
    '/api/localities/my-submissions',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        const submissions = await listUserLocalitySubmissions(req.dbUser!.id);
        res.json({ submissions });
      } catch (error: unknown) {
        const message =
          error instanceof Error
            ? error.message
            : 'Failed to load your locality submissions.';
        res.status(500).json({ error: message });
      }
    }
  );

  app.get('/api/food-places', async (req, res) => {
    try {
      const search = sanitizeString(req.query.search, 120);
      const locality = sanitizeString(req.query.locality, 80);
      const category = sanitizeString(req.query.category, 80);
      const dietary = sanitizeString(req.query.dietary, 40);
      const minBudget =
        req.query.minBudget !== undefined && req.query.minBudget !== ''
          ? Number(req.query.minBudget)
          : undefined;
      const maxBudget =
        req.query.maxBudget !== undefined && req.query.maxBudget !== ''
          ? Number(req.query.maxBudget)
          : undefined;
      const featured = req.query.featured === 'true';
      const trending = req.query.trending === 'true';
      const sortRaw = sanitizeString(req.query.sort, 30);
      const sort =
        sortRaw === 'price_asc' ||
        sortRaw === 'price_desc' ||
        sortRaw === 'newest'
          ? sortRaw
          : 'popularity';

      const places = await listFoodPlaces({
        search: search || undefined,
        locality: locality || undefined,
        category: category || undefined,
        dietary: dietary || undefined,
        minBudget,
        maxBudget,
        featured: featured || undefined,
        trending: trending || undefined,
        sort,
      });

      res.json({ places });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to load food places';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/food-places/:idOrSlug', async (req, res) => {
    try {
      const idOrSlug = sanitizeString(req.params.idOrSlug, 120);
      if (!idOrSlug) {
        return res.status(400).json({ error: 'Invalid food place identifier.' });
      }
      const result = await getFoodPlaceDetails(idOrSlug);
      if (!result) {
        return res.status(404).json({ error: 'Food place not found.' });
      }
      res.json(result);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to load details';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/food-places/:idOrSlug/google-details', async (req, res) => {
    try {
      const idOrSlug = sanitizeString(req.params.idOrSlug, 120);
      if (!idOrSlug) {
        return res.status(400).json({ error: 'Invalid food place identifier.' });
      }
      const place = await getFoodPlaceByIdOrSlug(idOrSlug);
      if (!place) {
        return res.status(404).json({ error: 'Food place not found.' });
      }
      const googleData = await fetchGooglePlaceLiveDetails(place.googlePlaceId, {
        fallbackName: place.name,
        lat: place.latitude,
        lng: place.longitude,
      });
      res.json({ google: googleData });
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to retrieve Google Places data';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/food-places/:idOrSlug/reviews', async (req, res) => {
    try {
      const idOrSlug = sanitizeString(req.params.idOrSlug, 120);
      const place = await getFoodPlaceByIdOrSlug(idOrSlug);
      if (!place) {
        return res.status(404).json({ error: 'Food place not found.' });
      }
      const sortRaw = sanitizeString(req.query.sort, 20);
      const sort =
        sortRaw === 'highest' || sortRaw === 'lowest' ? sortRaw : 'recent';
      const summary = await getPlaceCommunityReviews(place.id, sort);
      res.json(summary);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to load reviews';
      res.status(500).json({ error: message });
    }
  });

  app.post(
    '/api/food-places/:idOrSlug/reviews',
    optionalAuth,
    async (req: AuthRequest, res) => {
      try {
        const idOrSlug = sanitizeString(req.params.idOrSlug, 120);
        const place = await getFoodPlaceByIdOrSlug(idOrSlug);
        if (!place) {
          return res.status(404).json({ error: 'Food place not found.' });
        }

        const ipKey = req.ip || req.socket.remoteAddress || 'unknown';
        if (isRateLimitedForReview(ipKey)) {
          return res.status(429).json({
            error:
              'Too many review submissions in a short period. Please wait a few minutes and try again.',
          });
        }

        const body = req.body ?? {};
        const fallbackName =
          req.dbUser?.displayName || req.dbUser?.email?.split('@')[0] || '';
        const authorName = sanitizeString(body.authorName || fallbackName, 80);
        const rating = Math.round(parseNumber(body.rating, 0));
        const comment = sanitizeString(body.comment, 1500);
        const dishImageUrl = sanitizeString(body.dishImageUrl, 400) || null;

        if (authorName.length < 2) {
          return res.status(400).json({
            error: 'Please enter a display name (at least 2 characters).',
          });
        }
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
          return res
            .status(400)
            .json({ error: 'Please select a star rating between 1 and 5.' });
        }
        if (comment.length < 10) {
          return res.status(400).json({
            error:
              'Please write a short review of at least 10 characters sharing your experience.',
          });
        }
        if (dishImageUrl && !isSafeImagePath(dishImageUrl)) {
          return res.status(400).json({
            error: 'Optional dish image must be a valid http or https URL.',
          });
        }

        const created = await createCommunityReview({
          foodPlaceId: place.id,
          userId: req.dbUser?.id ?? null,
          authorName,
          rating,
          comment,
          dishImageUrl,
        });

        res.status(201).json({
          review: created,
          message:
            'Thank you! Your review has been submitted and will appear publicly once approved by our team.',
        });
      } catch (error: unknown) {
        if (error instanceof Error) {
          if (error.message.startsWith('DUPLICATE_REVIEW:')) {
            return res.status(409).json({
              error: error.message.replace('DUPLICATE_REVIEW:', '').trim(),
            });
          }
          if (error.message.startsWith('RATE_LIMITED:')) {
            return res.status(429).json({
              error: error.message.replace('RATE_LIMITED:', '').trim(),
            });
          }
        }
        const message =
          error instanceof Error ? error.message : 'Failed to submit review';
        res.status(500).json({ error: message });
      }
    }
  );

  app.post('/api/recommendations', async (req, res) => {
    try {
      const body = req.body ?? {};
      const locality = sanitizeString(body.locality, 80) || 'All Delhi';
      const budgetPerPerson = parseNumber(body.budgetPerPerson, 500);
      if (budgetPerPerson < 50 || budgetPerPerson > 25000) {
        return res
          .status(400)
          .json({ error: 'Budget per person must be between ₹50 and ₹25,000.' });
      }

      const distancePrefRaw = sanitizeString(body.distancePreference, 20);
      const distancePreference =
        distancePrefRaw === 'strict' || distancePrefRaw === 'citywide'
          ? distancePrefRaw
          : 'nearby';

      const data = await computeRecommendations({
        locality,
        budgetPerPerson,
        categories: parseStringArray(body.categories, 13),
        cuisine: sanitizeString(body.cuisine, 60),
        dietaryPreference: sanitizeString(body.dietaryPreference, 40) || 'Any',
        peopleCount: parseNumber(body.peopleCount, 2),
        craving: sanitizeString(body.craving, 100),
        atmosphere: sanitizeString(body.atmosphere, 60) || 'Any',
        distancePreference,
      });

      res.json(data);
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to generate recommendations';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/trip-planner', async (req, res) => {
    try {
      const body = req.body ?? {};
      const locality = sanitizeString(body.locality, 80) || 'Kamla Nagar';
      const totalBudget = parseNumber(body.totalBudget, 1500);
      const peopleCount = parseNumber(body.peopleCount, 2);
      const stopsCount = parseNumber(body.stopsCount, 3);

      if (totalBudget < 100 || totalBudget > 200000) {
        return res
          .status(400)
          .json({ error: 'Total budget must be between ₹100 and ₹2,00,000.' });
      }
      if (peopleCount < 1 || peopleCount > 30) {
        return res
          .status(400)
          .json({ error: 'Number of people must be between 1 and 30.' });
      }

      const plan = await generateFoodTripPlan({
        locality,
        totalBudget,
        peopleCount,
        dietaryPreference: sanitizeString(body.dietaryPreference, 40) || 'Any',
        stopsCount,
      });

      res.json({ plan });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to build trip plan';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/favorites', requireAuth, async (req: AuthRequest, res) => {
    try {
      const places = await getUserFavoritePlaces(req.dbUser!.id);
      res.json({ favorites: places });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to load favorites';
      res.status(500).json({ error: message });
    }
  });

  app.post(
    '/api/favorites/toggle',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        const foodPlaceId = Number(req.body?.foodPlaceId);
        if (!Number.isInteger(foodPlaceId) || foodPlaceId <= 0) {
          return res.status(400).json({ error: 'Valid foodPlaceId is required.' });
        }
        const result = await toggleUserFavorite(req.dbUser!.id, foodPlaceId);
        res.json(result);
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Failed to toggle favorite';
        res.status(500).json({ error: message });
      }
    }
  );

  app.get('/api/trip-plans', requireAuth, async (req: AuthRequest, res) => {
    try {
      const plans = await getUserTripPlans(req.dbUser!.id);
      res.json({ plans });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to load trip plans';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/trip-plans', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body ?? {};
      const title = sanitizeString(body.title, 120);
      const locality = sanitizeString(body.locality, 80);
      const totalBudget = parseNumber(body.totalBudget, 0);
      const peopleCount = parseNumber(body.peopleCount, 0);
      const dietaryPreference = sanitizeString(body.dietaryPreference, 40) || 'Any';
      const stops = Array.isArray(body.stops) ? body.stops.slice(0, 6) : [];

      if (
        !title ||
        !locality ||
        totalBudget <= 0 ||
        peopleCount <= 0 ||
        stops.length === 0
      ) {
        return res
          .status(400)
          .json({ error: 'Invalid trip plan details provided.' });
      }

      const saved = await saveUserTripPlan(req.dbUser!.id, {
        title,
        locality,
        totalBudget,
        peopleCount,
        dietaryPreference,
        stops,
      });

      res.status(201).json({ plan: saved });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to save trip plan';
      res.status(500).json({ error: message });
    }
  });

  app.delete(
    '/api/trip-plans/:id',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        const planId = Number(req.params.id);
        if (!Number.isInteger(planId) || planId <= 0) {
          return res.status(400).json({ error: 'Invalid trip plan ID.' });
        }
        const deleted = await deleteUserTripPlan(req.dbUser!.id, planId);
        if (!deleted) {
          return res.status(404).json({ error: 'Trip plan not found.' });
        }
        res.json({ deleted: true });
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Failed to delete trip plan';
        res.status(500).json({ error: message });
      }
    }
  );

  app.post('/api/contact', async (req, res) => {
    try {
      const body = req.body ?? {};
      const name = sanitizeString(body.name, 100);
      const email = sanitizeString(body.email, 140);
      const subject = sanitizeString(body.subject, 140);
      const message = sanitizeString(body.message, 2000);
      const suggestedLocality = sanitizeString(body.suggestedLocality, 80);

      if (!name || !email || !email.includes('@') || !subject || !message) {
        return res.status(400).json({
          error:
            'Please complete your name, valid email, subject, and message.',
        });
      }

      const created = await createContactMessage({
        name,
        email,
        subject,
        message,
        suggestedLocality: suggestedLocality || null,
      });

      res.status(201).json({ submission: created });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to send message';
      res.status(500).json({ error: message });
    }
  });

  // Admin endpoints (strictly auth + admin protected)
  app.get(
    '/api/admin/overview',
    requireAuth,
    requireAdmin,
    async (_req, res) => {
      try {
        const [stats, places, messages, customerReviews, allAreas, locSubmissions] =
          await Promise.all([
            getAdminStats(),
            listFoodPlaces({ sort: 'newest' }),
            listContactMessages(),
            listAllReviewsForAdmin(),
            listAllAreasForAdmin(),
            listLocalitySubmissionsForAdmin(),
          ]);
        res.json({
          stats,
          places,
          messages,
          reviews: customerReviews,
          areas: allAreas,
          localitySubmissions: locSubmissions,
          googlePlacesConfigured: hasGooglePlacesKeyConfigured(),
        });
      } catch (error: unknown) {
        const message =
          error instanceof Error
            ? error.message
            : 'Failed to load admin overview';
        res.status(500).json({ error: message });
      }
    }
  );

  // Admin Areas & Locality Approvals management
  app.post(
    '/api/admin/areas',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res) => {
      try {
        const body = req.body ?? {};
        const areaName = sanitizeString(body.areaName, 100);
        const city = sanitizeString(body.city, 60) || 'Delhi';
        const description = sanitizeString(body.description, 800);
        const address = sanitizeString(body.address, 240);
        const latitude = parseNumber(body.latitude, 28.6139);
        const longitude = parseNumber(body.longitude, 77.209);
        const imageUrl = sanitizeString(body.imageUrl, 400);
        const famousCategories = parseStringArray(body.famousCategories, 10);
        const avgBudget = Math.max(100, Math.min(10000, parseNumber(body.avgBudget, 400)));

        if (!areaName || !description || !address) {
          return res.status(400).json({
            error: 'Locality name, description, and address are required.',
          });
        }
        if (imageUrl && !isSafeImagePath(imageUrl)) {
          return res.status(400).json({ error: 'Invalid cover image URL.' });
        }

        const created = await createApprovedArea(
          {
            areaName,
            city,
            description,
            address,
            latitude,
            longitude,
            imageUrl: imageUrl || undefined,
            famousCategories,
            avgBudget,
            isFeatured: Boolean(body.isFeatured),
          },
          req.dbUser?.id ?? null
        );
        res.status(201).json({ area: created });
      } catch (error: unknown) {
        if (error instanceof Error && error.message.startsWith('DUPLICATE_LOCALITY:')) {
          return res.status(409).json({
            error: error.message.replace('DUPLICATE_LOCALITY:', '').trim(),
          });
        }
        const message =
          error instanceof Error ? error.message : 'Failed to create locality';
        res.status(500).json({ error: message });
      }
    }
  );

  app.put(
    '/api/admin/areas/:id',
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          return res.status(400).json({ error: 'Invalid locality ID.' });
        }
        const body = req.body ?? {};
        const imageUrl =
          body.imageUrl !== undefined
            ? sanitizeString(body.imageUrl, 400) || undefined
            : undefined;
        if (imageUrl !== undefined && !isSafeImagePath(imageUrl)) {
          return res.status(400).json({ error: 'Invalid cover image URL.' });
        }

        const updated = await updateApprovedArea(id, {
          areaName:
            body.areaName !== undefined ? sanitizeString(body.areaName, 100) : undefined,
          city: body.city !== undefined ? sanitizeString(body.city, 60) : undefined,
          description:
            body.description !== undefined
              ? sanitizeString(body.description, 800)
              : undefined,
          address:
            body.address !== undefined ? sanitizeString(body.address, 240) : undefined,
          latitude:
            body.latitude !== undefined ? parseNumber(body.latitude, 28.6139) : undefined,
          longitude:
            body.longitude !== undefined ? parseNumber(body.longitude, 77.209) : undefined,
          imageUrl,
          famousCategories:
            body.famousCategories !== undefined
              ? parseStringArray(body.famousCategories, 10)
              : undefined,
          avgBudget:
            body.avgBudget !== undefined
              ? Math.max(100, Math.min(10000, parseNumber(body.avgBudget, 400)))
              : undefined,
          isFeatured:
            body.isFeatured !== undefined ? Boolean(body.isFeatured) : undefined,
          status:
            body.status === 'approved' || body.status === 'hidden'
              ? body.status
              : undefined,
        });

        if (!updated) {
          return res.status(404).json({ error: 'Locality not found.' });
        }
        res.json({ area: updated });
      } catch (error: unknown) {
        if (error instanceof Error && error.message.startsWith('DUPLICATE_LOCALITY:')) {
          return res.status(409).json({
            error: error.message.replace('DUPLICATE_LOCALITY:', '').trim(),
          });
        }
        const message =
          error instanceof Error ? error.message : 'Failed to update locality';
        res.status(500).json({ error: message });
      }
    }
  );

  app.delete(
    '/api/admin/areas/:id',
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          return res.status(400).json({ error: 'Invalid locality ID.' });
        }
        const deleted = await deleteApprovedArea(id);
        if (!deleted) {
          return res.status(404).json({ error: 'Locality not found.' });
        }
        res.json({ deleted: true });
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Failed to delete locality';
        res.status(500).json({ error: message });
      }
    }
  );

  app.patch(
    '/api/admin/locality-submissions/:id',
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const id = Number(req.params.id);
        const status = sanitizeString(req.body?.status, 20);
        const adminNotes = sanitizeString(req.body?.adminNotes, 400) || null;
        const isFeatured = Boolean(req.body?.isFeatured);

        if (
          !Number.isInteger(id) ||
          id <= 0 ||
          (status !== 'approved' && status !== 'rejected')
        ) {
          return res.status(400).json({
            error: 'Valid submission ID and status (approved/rejected) required.',
          });
        }

        const result = await moderateLocalitySubmission(
          id,
          status,
          adminNotes,
          isFeatured
        );
        if (!result) {
          return res.status(404).json({ error: 'Locality submission not found.' });
        }
        res.json(result);
      } catch (error: unknown) {
        const message =
          error instanceof Error
            ? error.message
            : 'Failed to moderate locality submission';
        res.status(500).json({ error: message });
      }
    }
  );

  app.delete(
    '/api/admin/locality-submissions/:id',
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          return res.status(400).json({ error: 'Invalid submission ID.' });
        }
        const deleted = await deleteLocalitySubmission(id);
        if (!deleted) {
          return res.status(404).json({ error: 'Submission not found.' });
        }
        res.json({ deleted: true });
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Failed to delete submission';
        res.status(500).json({ error: message });
      }
    }
  );

  app.post(
    '/api/admin/google-places/search',
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const query = sanitizeString(req.body?.query, 120);
        const locality = sanitizeString(req.body?.locality, 80);
        if (!query) {
          return res.status(400).json({ error: 'Search query is required.' });
        }
        const result = await searchGooglePlaceCandidates(query, locality);
        res.json(result);
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Google Place search failed';
        res.status(500).json({ error: message });
      }
    }
  );

  app.post(
    '/api/admin/food-places/:id/refresh-google',
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          return res.status(400).json({ error: 'Invalid food place ID.' });
        }
        const place = await getFoodPlaceByIdOrSlug(String(id));
        if (!place) {
          return res.status(404).json({ error: 'Food place not found.' });
        }
        const google = await fetchGooglePlaceLiveDetails(place.googlePlaceId, {
          forceRefresh: true,
          fallbackName: place.name,
          lat: place.latitude,
          lng: place.longitude,
        });
        res.json({ google });
      } catch (error: unknown) {
        const message =
          error instanceof Error
            ? error.message
            : 'Failed to refresh Google Places data';
        res.status(500).json({ error: message });
      }
    }
  );

  app.post(
    '/api/admin/food-places/:id/check-links',
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          return res.status(400).json({ error: 'Invalid food place ID.' });
        }
        const place = await getFoodPlaceByIdOrSlug(String(id));
        if (!place) {
          return res.status(404).json({ error: 'Food place not found.' });
        }

        const [zomato, swiggy, officialWebsite, onlineOrdering] =
          await Promise.all([
            checkExternalLinkSafetyAndHealth(place.zomatoUrl),
            checkExternalLinkSafetyAndHealth(place.swiggyUrl),
            checkExternalLinkSafetyAndHealth(
              place.officialWebsiteUrl || place.website
            ),
            checkExternalLinkSafetyAndHealth(place.onlineOrderingUrl),
          ]);

        const healthStatus = {
          zomatoUrl: zomato,
          swiggyUrl: swiggy,
          officialWebsiteUrl: officialWebsite,
          onlineOrderingUrl: onlineOrdering,
        };

        const updated = await updateFoodPlaceLinkHealth(id, healthStatus);
        res.json({ place: updated, healthStatus });
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Link health check failed';
        res.status(500).json({ error: message });
      }
    }
  );

  app.patch(
    '/api/admin/reviews/:id',
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const id = Number(req.params.id);
        const status = sanitizeString(req.body?.status, 20);
        if (
          !Number.isInteger(id) ||
          id <= 0 ||
          (status !== 'approved' && status !== 'rejected')
        ) {
          return res.status(400).json({
            error: 'Valid review ID and status (approved/rejected) required.',
          });
        }
        const updated = await moderateCommunityReview(id, status);
        if (!updated) {
          return res.status(404).json({ error: 'Review not found.' });
        }
        res.json({ review: updated });
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Failed to moderate review';
        res.status(500).json({ error: message });
      }
    }
  );

  app.delete(
    '/api/admin/reviews/:id',
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          return res.status(400).json({ error: 'Invalid review ID.' });
        }
        const deleted = await deleteCommunityReview(id);
        if (!deleted) {
          return res.status(404).json({ error: 'Review not found.' });
        }
        res.json({ deleted: true });
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Failed to delete review';
        res.status(500).json({ error: message });
      }
    }
  );

  app.post(
    '/api/admin/food-places',
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const body = req.body ?? {};
        const name = sanitizeString(body.name, 120);
        const locality = sanitizeString(body.locality, 80);
        const address = sanitizeString(body.address, 240);
        const shortDescription = sanitizeString(body.shortDescription, 280);
        const description = sanitizeString(body.description, 2000);
        const cuisine = sanitizeString(body.cuisine, 80);
        const imageUrl = sanitizeString(body.imageUrl, 400);
        const googlePlaceId = sanitizeString(body.googlePlaceId, 200) || null;
        const officialWebsiteUrl =
          sanitizeString(body.officialWebsiteUrl ?? body.website, 350) || null;
        const zomatoUrl = sanitizeString(body.zomatoUrl, 350) || null;
        const swiggyUrl = sanitizeString(body.swiggyUrl, 350) || null;
        const onlineOrderingUrl =
          sanitizeString(body.onlineOrderingUrl, 350) || null;

        if (!name || !locality || !address || !shortDescription || !cuisine) {
          return res.status(400).json({
            error:
              'Name, locality, address, short description, and cuisine are required.',
          });
        }
        if (!isValidGooglePlaceId(googlePlaceId)) {
          return res.status(400).json({
            error: 'Google Place ID format looks invalid.',
          });
        }
        for (const [label, urlVal] of [
          ['Official website', officialWebsiteUrl],
          ['Zomato link', zomatoUrl],
          ['Swiggy link', swiggyUrl],
          ['Online ordering link', onlineOrderingUrl],
        ] as const) {
          if (!isValidHttpUrl(urlVal)) {
            return res
              .status(400)
              .json({ error: `${label} must be a valid http or https URL.` });
          }
        }
        if (!isSafeImagePath(imageUrl)) {
          return res.status(400).json({
            error: 'Image URL must be a safe http(s) URL or bundled asset.',
          });
        }

        const estimatedPricePerPerson = parseNumber(
          body.estimatedPricePerPerson,
          300
        );
        const minPrice = parseNumber(
          body.minPrice,
          Math.max(50, Math.round(estimatedPricePerPerson * 0.65))
        );
        const maxPrice = parseNumber(
          body.maxPrice,
          Math.round(estimatedPricePerPerson * 1.4)
        );

        const parsedDishPrices = parseDishPrices(body.famousDishPrices);
        const parsedFamousDishes =
          parseStringArray(body.famousDishes, 12).length > 0
            ? parseStringArray(body.famousDishes, 12)
            : (parsedDishPrices || []).map((d) => d.name);

        const payload: FoodPlaceMutationPayload = {
          name,
          locality,
          address,
          shortDescription,
          description: description || shortDescription,
          imageUrl: imageUrl || undefined,
          estimatedPricePerPerson,
          minPrice,
          maxPrice,
          famousDishes: parsedFamousDishes,
          famousDishPrices: parsedDishPrices,
          cuisine,
          categories: parseStringArray(body.categories, 10),
          dietaryType: sanitizeString(body.dietaryType, 40) || 'Both',
          atmosphere: sanitizeString(body.atmosphere, 60) || 'Casual Dining',
          mealTime: sanitizeString(body.mealTime, 40) || 'All Day',
          isVerified: Boolean(body.isVerified),
          rating:
            body.isVerified &&
            body.rating !== '' &&
            body.rating !== null &&
            body.rating !== undefined
              ? Math.max(1, Math.min(5, parseNumber(body.rating, 4.5)))
              : null,
          openingHours: body.isVerified
            ? sanitizeString(body.openingHours, 140) || null
            : null,
          website: officialWebsiteUrl,
          officialWebsiteUrl,
          googlePlaceId,
          zomatoUrl,
          swiggyUrl,
          onlineOrderingUrl,
          latitude: parseNumber(body.latitude, 28.6315),
          longitude: parseNumber(body.longitude, 77.2167),
          popularityScore: Math.max(
            1,
            Math.min(100, parseNumber(body.popularityScore, 85))
          ),
          isFeatured: Boolean(body.isFeatured),
          isTrending: Boolean(body.isTrending),
        };

        const created = await createFoodPlace(payload);
        res.status(201).json({ place: created });
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Failed to create food place';
        res.status(500).json({ error: message });
      }
    }
  );

  app.put(
    '/api/admin/food-places/:id',
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          return res.status(400).json({ error: 'Invalid food place ID.' });
        }

        const body = req.body ?? {};
        const officialWebsiteUrl =
          body.officialWebsiteUrl !== undefined
            ? sanitizeString(body.officialWebsiteUrl, 350) || null
            : body.website !== undefined
              ? sanitizeString(body.website, 350) || null
              : undefined;
        const zomatoUrl =
          body.zomatoUrl !== undefined
            ? sanitizeString(body.zomatoUrl, 350) || null
            : undefined;
        const swiggyUrl =
          body.swiggyUrl !== undefined
            ? sanitizeString(body.swiggyUrl, 350) || null
            : undefined;
        const onlineOrderingUrl =
          body.onlineOrderingUrl !== undefined
            ? sanitizeString(body.onlineOrderingUrl, 350) || null
            : undefined;
        const googlePlaceId =
          body.googlePlaceId !== undefined
            ? sanitizeString(body.googlePlaceId, 200) || null
            : undefined;
        const imageUrl =
          body.imageUrl !== undefined
            ? sanitizeString(body.imageUrl, 400) || undefined
            : undefined;

        if (googlePlaceId !== undefined && !isValidGooglePlaceId(googlePlaceId)) {
          return res
            .status(400)
            .json({ error: 'Google Place ID format looks invalid.' });
        }
        for (const [label, urlVal] of [
          ['Official website', officialWebsiteUrl],
          ['Zomato link', zomatoUrl],
          ['Swiggy link', swiggyUrl],
          ['Online ordering link', onlineOrderingUrl],
        ] as const) {
          if (urlVal !== undefined && !isValidHttpUrl(urlVal)) {
            return res
              .status(400)
              .json({ error: `${label} must be a valid http or https URL.` });
          }
        }
        if (imageUrl !== undefined && !isSafeImagePath(imageUrl)) {
          return res.status(400).json({ error: 'Invalid image URL.' });
        }

        const parsedDishPrices =
          body.famousDishPrices !== undefined
            ? parseDishPrices(body.famousDishPrices)
            : undefined;

        const updated = await updateFoodPlace(id, {
          name: body.name !== undefined ? sanitizeString(body.name, 120) : undefined,
          locality:
            body.locality !== undefined ? sanitizeString(body.locality, 80) : undefined,
          address:
            body.address !== undefined ? sanitizeString(body.address, 240) : undefined,
          shortDescription:
            body.shortDescription !== undefined
              ? sanitizeString(body.shortDescription, 280)
              : undefined,
          description:
            body.description !== undefined
              ? sanitizeString(body.description, 2000)
              : undefined,
          imageUrl,
          estimatedPricePerPerson:
            body.estimatedPricePerPerson !== undefined
              ? parseNumber(body.estimatedPricePerPerson, 300)
              : undefined,
          minPrice:
            body.minPrice !== undefined ? parseNumber(body.minPrice, 150) : undefined,
          maxPrice:
            body.maxPrice !== undefined ? parseNumber(body.maxPrice, 500) : undefined,
          famousDishes:
            body.famousDishes !== undefined
              ? parseStringArray(body.famousDishes, 12)
              : undefined,
          famousDishPrices: parsedDishPrices,
          cuisine:
            body.cuisine !== undefined ? sanitizeString(body.cuisine, 80) : undefined,
          categories:
            body.categories !== undefined
              ? parseStringArray(body.categories, 10)
              : undefined,
          dietaryType:
            body.dietaryType !== undefined
              ? sanitizeString(body.dietaryType, 40)
              : undefined,
          atmosphere:
            body.atmosphere !== undefined
              ? sanitizeString(body.atmosphere, 60)
              : undefined,
          mealTime:
            body.mealTime !== undefined ? sanitizeString(body.mealTime, 40) : undefined,
          isVerified:
            body.isVerified !== undefined ? Boolean(body.isVerified) : undefined,
          rating:
            body.rating !== undefined
              ? body.rating === null || body.rating === ''
                ? null
                : Math.max(1, Math.min(5, parseNumber(body.rating, 4.5)))
              : undefined,
          openingHours:
            body.openingHours !== undefined
              ? sanitizeString(body.openingHours, 140) || null
              : undefined,
          website: officialWebsiteUrl,
          officialWebsiteUrl,
          googlePlaceId,
          zomatoUrl,
          swiggyUrl,
          onlineOrderingUrl,
          latitude:
            body.latitude !== undefined ? parseNumber(body.latitude, 28.6315) : undefined,
          longitude:
            body.longitude !== undefined
              ? parseNumber(body.longitude, 77.2167)
              : undefined,
          popularityScore:
            body.popularityScore !== undefined
              ? Math.max(1, Math.min(100, parseNumber(body.popularityScore, 85)))
              : undefined,
          isFeatured:
            body.isFeatured !== undefined ? Boolean(body.isFeatured) : undefined,
          isTrending:
            body.isTrending !== undefined ? Boolean(body.isTrending) : undefined,
        });

        if (!updated) {
          return res.status(404).json({ error: 'Food place not found.' });
        }
        if (googlePlaceId !== undefined) {
          invalidateGooglePlaceCache(googlePlaceId);
        }
        res.json({ place: updated });
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Failed to update food place';
        res.status(500).json({ error: message });
      }
    }
  );

  app.delete(
    '/api/admin/food-places/:id',
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          return res.status(400).json({ error: 'Invalid food place ID.' });
        }
        const deleted = await deleteFoodPlace(id);
        if (!deleted) {
          return res.status(404).json({ error: 'Food place not found.' });
        }
        res.json({ deleted: true });
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Failed to delete food place';
        res.status(500).json({ error: message });
      }
    }
  );

  app.patch(
    '/api/admin/messages/:id',
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const id = Number(req.params.id);
        const status = sanitizeString(req.body?.status, 30);
        if (
          !Number.isInteger(id) ||
          id <= 0 ||
          !['new', 'reviewed', 'resolved'].includes(status)
        ) {
          return res.status(400).json({ error: 'Invalid status update request.' });
        }
        const updated = await updateContactMessageStatus(id, status);
        if (!updated) {
          return res.status(404).json({ error: 'Message not found.' });
        }
        res.json({ message: updated });
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Failed to update message';
        res.status(500).json({ error: message });
      }
    }
  );

  startPeriodicGoogleRatingsRefresh();

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const distDir = resolveDistDir();
  const hasBuiltClient = fs.existsSync(path.join(distDir, 'index.html'));
  const isDevExplicit =
    process.env.NODE_ENV === 'development' || process.argv.includes('--dev');
  const serveStaticProd = isProd || (!isDevExplicit && hasBuiltClient);

  if (!serveStaticProd) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vitePromise = import('vite').then(({ createServer: createViteServer }) =>
      createViteServer({
        server: {
          middlewareMode: true,
          hmr: !disableHmr,
          ws: disableHmr ? false : undefined,
          watch: disableHmr ? null : {},
        },
        appType: 'spa',
      })
    );
    vitePromise.catch((err) => {
      console.error('Failed to initialize Vite dev middleware:', err);
    });
    app.use((req, res, next) => {
      vitePromise
        .then((vite) => vite.middlewares(req, res, next))
        .catch(next);
    });
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Flavor Fiesta server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
