import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export interface TripStop {
  placeId: number;
  slug: string;
  name: string;
  mealSlot: string;
  estimatedCostPerPerson: number;
  dishSuggestion: string;
  locality: string;
  latitude: number;
  longitude: number;
  imageUrl: string;
}

export interface DishPriceItem {
  name: string;
  price: number;
}

export interface LinkCheckResult {
  status: 'ok' | 'broken' | 'blocked' | 'missing';
  httpStatus?: number | null;
  checkedAt: string;
  message?: string;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  role: text('role').notNull().default('user'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Legacy localities table kept intact for backwards compatibility
export const localities = pgTable('localities', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  imageUrl: text('image_url').notNull(),
  famousCategories: jsonb('famous_categories').$type<string[]>().notNull(),
  avgBudget: integer('avg_budget').notNull(),
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
});

// Approved & managed Delhi localities/areas table
export const areas = pgTable(
  'areas',
  {
    id: serial('id').primaryKey(),
    areaName: text('area_name').notNull(),
    slug: text('slug').notNull().unique(),
    city: text('city').notNull().default('Delhi'),
    description: text('description').notNull(),
    address: text('address').notNull(),
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
    imageUrl: text('image_url').notNull(),
    famousCategories: jsonb('famous_categories')
      .$type<string[]>()
      .notNull()
      .default([]),
    avgBudget: integer('avg_budget').notNull().default(400),
    status: text('status').notNull().default('approved'),
    isFeatured: boolean('is_featured').notNull().default(false),
    createdBy: integer('created_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('areas_status_idx').on(table.status),
    index('areas_name_city_idx').on(table.areaName, table.city),
  ]
);

// Pending user-submitted locality proposals requiring admin approval
export const localitySubmissions = pgTable(
  'locality_submissions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    areaName: text('area_name').notNull(),
    city: text('city').notNull().default('Delhi'),
    description: text('description').notNull(),
    address: text('address').notNull(),
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
    imageUrl: text('image_url').notNull(),
    famousCategories: jsonb('famous_categories')
      .$type<string[]>()
      .notNull()
      .default([]),
    featuredFoodPlaces: jsonb('featured_food_places')
      .$type<string[]>()
      .notNull()
      .default([]),
    approvalStatus: text('approval_status').notNull().default('pending'),
    adminNotes: text('admin_notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('locality_submissions_status_idx').on(table.approvalStatus),
  ]
);

export const foodPlaces = pgTable('food_places', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  locality: text('locality').notNull(),
  areaId: integer('area_id').references(() => areas.id, {
    onDelete: 'set null',
  }),
  address: text('address').notNull(),
  description: text('description').notNull(),
  shortDescription: text('short_description').notNull(),
  imageUrl: text('image_url').notNull(),
  galleryImages: jsonb('gallery_images').$type<string[]>().notNull(),
  estimatedPricePerPerson: integer('estimated_price_per_person').notNull(),
  minPrice: integer('min_price').notNull(),
  maxPrice: integer('max_price').notNull(),
  famousDishes: jsonb('famous_dishes').$type<string[]>().notNull(),
  famousDishPrices: jsonb('famous_dish_prices').$type<DishPriceItem[]>(),
  cuisine: text('cuisine').notNull(),
  categories: jsonb('categories').$type<string[]>().notNull(),
  dietaryType: text('dietary_type').notNull(),
  atmosphere: text('atmosphere').notNull(),
  mealTime: text('meal_time').notNull(),
  isVerified: boolean('is_verified').notNull().default(false),
  dataSource: text('data_source').notNull().default('demo'),
  rating: doublePrecision('rating'),
  openingHours: text('opening_hours'),
  website: text('website'),
  googlePlaceId: text('google_place_id'),
  zomatoUrl: text('zomato_url'),
  swiggyUrl: text('swiggy_url'),
  officialWebsiteUrl: text('official_website_url'),
  onlineOrderingUrl: text('online_ordering_url'),
  linksLastCheckedAt: timestamp('links_last_checked_at'),
  linkHealthStatus: jsonb('link_health_status').$type<
    Record<string, LinkCheckResult>
  >(),
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
  popularityScore: integer('popularity_score').notNull().default(80),
  isFeatured: boolean('is_featured').notNull().default(false),
  isTrending: boolean('is_trending').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Persistent image storage for uploaded cover images (optimized JPEG/PNG/WEBP)
export const uploadedImages = pgTable('uploaded_images', {
  id: text('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  dataBase64: text('data_base64').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Per-user custom cover overrides (allows regular users to personalize covers persistently without altering global listings)
export const userCustomCovers = pgTable(
  'user_custom_covers',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    entityType: text('entity_type').notNull(), // 'food_place' | 'area'
    entityId: integer('entity_id').notNull(),
    imageUrl: text('image_url').notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('user_custom_covers_unique_idx').on(
      table.userId,
      table.entityType,
      table.entityId
    ),
  ]
);

export const reviews = pgTable(
  'reviews',
  {
    id: serial('id').primaryKey(),
    foodPlaceId: integer('food_place_id')
      .references(() => foodPlaces.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    authorName: text('author_name').notNull(),
    rating: integer('rating').notNull(),
    comment: text('comment').notNull(),
    dishImageUrl: text('dish_image_url'),
    status: text('status').notNull().default('pending'),
    contentHash: text('content_hash').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    moderatedAt: timestamp('moderated_at'),
  },
  (table) => [
    index('reviews_food_place_status_idx').on(table.foodPlaceId, table.status),
    index('reviews_content_hash_idx').on(table.foodPlaceId, table.contentHash),
  ]
);

export const favorites = pgTable(
  'favorites',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    foodPlaceId: integer('food_place_id')
      .references(() => foodPlaces.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('favorites_user_place_idx').on(table.userId, table.foodPlaceId),
  ]
);

export const tripPlans = pgTable('trip_plans', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  locality: text('locality').notNull(),
  totalBudget: integer('total_budget').notNull(),
  peopleCount: integer('people_count').notNull(),
  dietaryPreference: text('dietary_preference').notNull(),
  stops: jsonb('stops').$type<TripStop[]>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const contactMessages = pgTable('contact_messages', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  suggestedLocality: text('suggested_locality'),
  status: text('status').notNull().default('new'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  favorites: many(favorites),
  tripPlans: many(tripPlans),
  reviews: many(reviews),
  areas: many(areas),
  localitySubmissions: many(localitySubmissions),
  uploadedImages: many(uploadedImages),
  customCovers: many(userCustomCovers),
}));

export const areasRelations = relations(areas, ({ one, many }) => ({
  creator: one(users, {
    fields: [areas.createdBy],
    references: [users.id],
  }),
  foodPlaces: many(foodPlaces),
}));

export const localitySubmissionsRelations = relations(
  localitySubmissions,
  ({ one }) => ({
    user: one(users, {
      fields: [localitySubmissions.userId],
      references: [users.id],
    }),
  })
);

export const foodPlacesRelations = relations(foodPlaces, ({ one, many }) => ({
  area: one(areas, {
    fields: [foodPlaces.areaId],
    references: [areas.id],
  }),
  favorites: many(favorites),
  reviews: many(reviews),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  foodPlace: one(foodPlaces, {
    fields: [reviews.foodPlaceId],
    references: [foodPlaces.id],
  }),
  user: one(users, {
    fields: [reviews.userId],
    references: [users.id],
  }),
}));

export const favoritesRelations = relations(favorites, ({ one }) => ({
  user: one(users, {
    fields: [favorites.userId],
    references: [users.id],
  }),
  foodPlace: one(foodPlaces, {
    fields: [favorites.foodPlaceId],
    references: [foodPlaces.id],
  }),
}));

export const tripPlansRelations = relations(tripPlans, ({ one }) => ({
  user: one(users, {
    fields: [tripPlans.userId],
    references: [users.id],
  }),
}));
