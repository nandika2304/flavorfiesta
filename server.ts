import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  computeRecommendations,
  createContactMessage,
  createFoodPlace,
  deleteFoodPlace,
  deleteUserTripPlan,
  generateFoodTripPlan,
  getAdminStats,
  getFoodPlaceDetails,
  getUserFavoritePlaceIds,
  getUserFavoritePlaces,
  getUserTripPlans,
  listContactMessages,
  listFoodPlaces,
  listLocalitiesWithStats,
  saveUserTripPlan,
  toggleUserFavorite,
  updateContactMessageStatus,
  updateFoodPlace,
  type FoodPlaceMutationPayload,
} from './src/db/queries.ts';
import {
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from './src/middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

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
  return isValidHttpUrl(value);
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Current authenticated user profile
  app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = req.dbUser!;
      const favoriteIds = await getUserFavoritePlaceIds(dbUser.id);
      res.json({
        user: dbUser,
        favoriteIds,
      });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to load profile';
      res.status(500).json({ error: message });
    }
  });

  // Public: Localities with stats
  app.get('/api/localities', async (_req, res) => {
    try {
      const data = await listLocalitiesWithStats();
      res.json({ localities: data });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to load localities';
      res.status(500).json({ error: message });
    }
  });

  // Public: List food places with filters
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

  // Public: Single food place detail + nearby places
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

  // Public: Personalized recommendation engine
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

  // Public: Food Trip Planner generator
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

  // Authenticated: Favorites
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

  // Authenticated: Saved Trip Plans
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

      if (!title || !locality || totalBudget <= 0 || peopleCount <= 0 || stops.length === 0) {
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

  // Public: Contact / Suggest a Food Place
  app.post('/api/contact', async (req, res) => {
    try {
      const body = req.body ?? {};
      const name = sanitizeString(body.name, 100);
      const email = sanitizeString(body.email, 140);
      const subject = sanitizeString(body.subject, 140);
      const message = sanitizeString(body.message, 2000);
      const suggestedLocality = sanitizeString(body.suggestedLocality, 80);

      if (!name || !email || !email.includes('@') || !subject || !message) {
        return res
          .status(400)
          .json({ error: 'Please complete your name, valid email, subject, and message.' });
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

  // Admin: Dashboard overview & messages
  app.get(
    '/api/admin/overview',
    requireAuth,
    requireAdmin,
    async (_req, res) => {
      try {
        const [stats, places, messages] = await Promise.all([
          getAdminStats(),
          listFoodPlaces({ sort: 'newest' }),
          listContactMessages(),
        ]);
        res.json({ stats, places, messages });
      } catch (error: unknown) {
        const message =
          error instanceof Error
            ? error.message
            : 'Failed to load admin overview';
        res.status(500).json({ error: message });
      }
    }
  );

  // Admin: Create food place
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
        const website = sanitizeString(body.website, 300) || null;

        if (!name || !locality || !address || !shortDescription || !cuisine) {
          return res.status(400).json({
            error: 'Name, locality, address, short description, and cuisine are required.',
          });
        }
        if (!isValidHttpUrl(website)) {
          return res
            .status(400)
            .json({ error: 'Website must be a valid http or https URL.' });
        }
        if (!isSafeImagePath(imageUrl)) {
          return res
            .status(400)
            .json({ error: 'Image URL must be a safe http(s) URL or bundled asset.' });
        }

        const estimatedPricePerPerson = parseNumber(body.estimatedPricePerPerson, 300);
        const minPrice = parseNumber(body.minPrice, Math.max(50, Math.round(estimatedPricePerPerson * 0.65)));
        const maxPrice = parseNumber(body.maxPrice, Math.round(estimatedPricePerPerson * 1.4));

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
          famousDishes: parseStringArray(body.famousDishes, 12),
          cuisine,
          categories: parseStringArray(body.categories, 10),
          dietaryType: sanitizeString(body.dietaryType, 40) || 'Both',
          atmosphere: sanitizeString(body.atmosphere, 60) || 'Casual Dining',
          mealTime: sanitizeString(body.mealTime, 40) || 'All Day',
          isVerified: Boolean(body.isVerified),
          rating:
            body.isVerified && body.rating !== '' && body.rating !== null && body.rating !== undefined
              ? Math.max(1, Math.min(5, parseNumber(body.rating, 4.5)))
              : null,
          openingHours: body.isVerified
            ? sanitizeString(body.openingHours, 140) || null
            : null,
          website,
          latitude: parseNumber(body.latitude, 28.6315),
          longitude: parseNumber(body.longitude, 77.2167),
          popularityScore: Math.max(1, Math.min(100, parseNumber(body.popularityScore, 85))),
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

  // Admin: Update food place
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
        const website =
          body.website !== undefined
            ? sanitizeString(body.website, 300) || null
            : undefined;
        const imageUrl =
          body.imageUrl !== undefined
            ? sanitizeString(body.imageUrl, 400) || undefined
            : undefined;

        if (website !== undefined && !isValidHttpUrl(website)) {
          return res
            .status(400)
            .json({ error: 'Website must be a valid http or https URL.' });
        }
        if (imageUrl !== undefined && !isSafeImagePath(imageUrl)) {
          return res.status(400).json({ error: 'Invalid image URL.' });
        }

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
          website,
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
        res.json({ place: updated });
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Failed to update food place';
        res.status(500).json({ error: message });
      }
    }
  );

  // Admin: Delete food place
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

  // Admin: Mark contact message resolved
  app.patch(
    '/api/admin/messages/:id',
    requireAuth,
    requireAdmin,
    async (req, res) => {
      try {
        const id = Number(req.params.id);
        const status = sanitizeString(req.body?.status, 30);
        if (!Number.isInteger(id) || id <= 0 || !['new', 'reviewed', 'resolved'].includes(status)) {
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

  // Vite dev middleware or production static assets
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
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
