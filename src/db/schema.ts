import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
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

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  role: text('role').notNull().default('user'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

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

export const foodPlaces = pgTable('food_places', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  locality: text('locality').notNull(),
  address: text('address').notNull(),
  description: text('description').notNull(),
  shortDescription: text('short_description').notNull(),
  imageUrl: text('image_url').notNull(),
  galleryImages: jsonb('gallery_images').$type<string[]>().notNull(),
  estimatedPricePerPerson: integer('estimated_price_per_person').notNull(),
  minPrice: integer('min_price').notNull(),
  maxPrice: integer('max_price').notNull(),
  famousDishes: jsonb('famous_dishes').$type<string[]>().notNull(),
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
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
  popularityScore: integer('popularity_score').notNull().default(80),
  isFeatured: boolean('is_featured').notNull().default(false),
  isTrending: boolean('is_trending').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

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
  (table) => [uniqueIndex('favorites_user_place_idx').on(table.userId, table.foodPlaceId)]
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
}));

export const foodPlacesRelations = relations(foodPlaces, ({ many }) => ({
  favorites: many(favorites),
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
