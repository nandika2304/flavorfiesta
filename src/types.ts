export type PageView =
  | 'home'
  | 'discover'
  | 'detail'
  | 'explore'
  | 'categories'
  | 'budget'
  | 'planner'
  | 'favorites'
  | 'about'
  | 'contact'
  | 'admin';

export interface FoodPlace {
  id: number;
  slug: string;
  name: string;
  locality: string;
  address: string;
  description: string;
  shortDescription: string;
  imageUrl: string;
  galleryImages: string[];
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
  dataSource: string;
  rating: number | null;
  openingHours: string | null;
  website: string | null;
  latitude: number;
  longitude: number;
  popularityScore: number;
  isFeatured: boolean;
  isTrending: boolean;
  createdAt?: string;
  distanceKm?: number | null;
}

export interface RecommendationResult extends FoodPlace {
  matchScore: number;
  exactLocality: boolean;
  estimatedGroupTotal: number;
  recommendationReason: string;
}

export interface LocalityItem {
  id: number;
  slug: string;
  name: string;
  description: string;
  imageUrl: string;
  famousCategories: string[];
  avgBudget: number;
  latitude: number;
  longitude: number;
  placeCount: number;
  featuredPlaces: FoodPlace[];
  budgetFriendlyPlaces: FoodPlace[];
}

export interface RecommendationFormValues {
  locality: string;
  budgetPerPerson: number;
  categories: string[];
  cuisine: string;
  dietaryPreference: string;
  peopleCount: number;
  craving: string;
  atmosphere: string;
  distancePreference: 'strict' | 'nearby' | 'citywide';
}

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

export interface GeneratedTripPlan {
  title: string;
  locality: string;
  totalBudget: number;
  peopleCount: number;
  budgetPerPerson: number;
  dietaryPreference: string;
  estimatedCostPerPerson: number;
  totalEstimatedGroupCost: number;
  remainingBudget: number;
  stops: TripStop[];
}

export interface SavedTripPlan {
  id: number;
  title: string;
  locality: string;
  totalBudget: number;
  peopleCount: number;
  dietaryPreference: string;
  stops: TripStop[];
  createdAt: string;
}

export interface AppUser {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  role: string;
}

export interface ContactMessage {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  suggestedLocality: string | null;
  status: string;
  createdAt: string;
}

export interface AdminStats {
  totalPlaces: number;
  verifiedPlaces: number;
  totalLocalities: number;
  totalFavorites: number;
  totalTripPlans: number;
  totalMessages: number;
}

export const DELHI_LOCALITIES = [
  'Kamla Nagar',
  'Chandni Chowk',
  'Connaught Place',
  'Majnu Ka Tilla',
  'Hudson Lane',
  'Lajpat Nagar',
  'Jama Masjid',
  'Rajouri Garden',
  'Hauz Khas',
  'Karol Bagh',
  'Paharganj',
  'Saket',
] as const;

export const FOOD_CATEGORIES = [
  'Street Food',
  'North Indian',
  'South Indian',
  'Chinese',
  'Mughlai',
  'Punjabi',
  'Momos',
  'Chaat',
  'Fast Food',
  'Desserts',
  'Cafes',
  'Vegetarian',
  'Non-vegetarian',
] as const;

export const BUDGET_TIERS = [
  {
    id: 'under-200',
    label: '₹100–₹200',
    min: 100,
    max: 200,
    caption: 'Iconic street chaat, jalebis, and student favourites',
  },
  {
    id: '200-400',
    label: '₹200–₹400',
    min: 200,
    max: 400,
    caption: 'Chole bhature, momos, thalis, and Old Delhi snacks',
  },
  {
    id: '400-700',
    label: '₹400–₹700',
    min: 400,
    max: 700,
    caption: 'Mughlai feasts, Hudson Lane cafes, and Punjabi platters',
  },
  {
    id: '700-1200',
    label: '₹700–₹1,200',
    min: 700,
    max: 1200,
    caption: 'Connaught Place dining rooms and artisanal South Delhi lounges',
  },
  {
    id: '1200-plus',
    label: '₹1,200+',
    min: 1200,
    max: 5000,
    caption: 'Contemporary tasting menus and celebratory Delhi evenings',
  },
] as const;

export const ATMOSPHERE_OPTIONS = [
  'Any',
  'Street Stall',
  'Casual Dining',
  'Heritage Kitchen',
  'Cafe Lounge',
  'Family Restaurant',
] as const;

export const CUISINE_OPTIONS = [
  'Any',
  'Delhi Street Food',
  'North Indian',
  'Mughlai',
  'Punjabi',
  'South Indian',
  'Tibetan & Himalayan',
  'Chinese',
  'Cafe & Bakery',
  'Indian Desserts',
] as const;

export const ASSET_IMAGE_OPTIONS = [
  {
    label: 'Delhi Street Feast',
    value: '/src/assets/images/hero_delhi_feast_1796057804625.jpg',
  },
  {
    label: 'Aloo Tikki & Chaat',
    value: '/src/assets/images/street_food_chaat_1796057805767.jpg',
  },
  {
    label: 'Mughlai Kebabs & Biryani',
    value: '/src/assets/images/mughlai_kebabs_biryani_1796057812703.jpg',
  },
  {
    label: 'Himalayan Momos & Thukpa',
    value: '/src/assets/images/tibetan_momos_bowl_1796057824161.jpg',
  },
  {
    label: 'North Indian & Punjabi Spread',
    value: '/src/assets/images/north_indian_thali_1796057808156.jpg',
  },
  {
    label: 'Saffron Jalebi & Cafe',
    value: '/src/assets/images/delhi_desserts_cafe_1796057805824.jpg',
  },
] as const;

export function getGoogleMapsDirectionsUrl(
  lat: number,
  lng: number,
  label?: string
): string {
  const dest = `${lat},${lng}`;
  const query = label ? `&destination_place_id=&travelmode=driving` : '';
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}${query}`;
}

export function getGoogleMapsPlaceUrl(lat: number, lng: number, label: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${label}, Delhi`)}&center=${lat},${lng}`;
}
