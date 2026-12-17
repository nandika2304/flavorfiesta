export type PageView =
  | 'home'
  | 'discover'
  | 'detail'
  | 'explore'
  | 'compare'
  | 'categories'
  | 'budget'
  | 'planner'
  | 'favorites'
  | 'about'
  | 'contact'
  | 'admin';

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
  famousDishPrices?: DishPriceItem[] | null;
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
  googlePlaceId?: string | null;
  zomatoUrl?: string | null;
  swiggyUrl?: string | null;
  officialWebsiteUrl?: string | null;
  onlineOrderingUrl?: string | null;
  linksLastCheckedAt?: string | null;
  linkHealthStatus?: Record<string, LinkCheckResult> | null;
  latitude: number;
  longitude: number;
  popularityScore: number;
  isFeatured: boolean;
  isTrending: boolean;
  createdAt?: string;
  distanceKm?: number | null;
}

export interface GoogleReviewSnippet {
  authorName: string;
  authorUri?: string | null;
  authorPhotoUri?: string | null;
  rating: number;
  text: string;
  relativePublishTimeDescription: string;
  publishTime?: string | null;
  googleMapsUri?: string | null;
}

export interface GooglePlaceLiveData {
  available: boolean;
  placeId: string | null;
  displayName?: string | null;
  formattedAddress?: string | null;
  rating: number | null;
  userRatingCount: number | null;
  googleMapsUri: string | null;
  reviewsUri: string | null;
  directionsUri?: string | null;
  openingHoursText?: string[] | null;
  reviews: GoogleReviewSnippet[];
  lastUpdatedAt: string | null;
  message?: string;
}

export interface GooglePlaceCandidate {
  id: string;
  displayName: string;
  formattedAddress: string;
  rating: number | null;
  userRatingCount: number | null;
  googleMapsUri: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface CommunityReview {
  id: number;
  foodPlaceId: number;
  foodPlaceName?: string;
  foodPlaceLocality?: string;
  userId: number | null;
  authorName: string;
  rating: number;
  comment: string;
  dishImageUrl: string | null;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  moderatedAt?: string | null;
}

export interface CommunityReviewSummary {
  averageRating: number | null;
  totalReviews: number;
  reviews: CommunityReview[];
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
  areaName?: string;
  city?: string;
  address?: string;
  description: string;
  imageUrl: string;
  famousCategories: string[];
  avgBudget: number;
  latitude: number;
  longitude: number;
  status?: string;
  isFeatured?: boolean;
  placeCount: number;
  featuredPlaces: FoodPlace[];
  budgetFriendlyPlaces: FoodPlace[];
}

export interface AreaAdminItem {
  id: number;
  areaName: string;
  slug: string;
  city: string;
  description: string;
  address: string;
  latitude: number;
  longitude: number;
  imageUrl: string;
  famousCategories: string[];
  avgBudget: number;
  status: string;
  isFeatured: boolean;
  placeCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface LocalitySubmissionItem {
  id: number;
  userId: number | null;
  areaName: string;
  city: string;
  description: string;
  address: string;
  latitude: number;
  longitude: number;
  imageUrl: string;
  famousCategories: string[];
  featuredFoodPlaces: string[];
  approvalStatus: 'pending' | 'approved' | 'rejected';
  adminNotes: string | null;
  submitterName?: string;
  submitterEmail?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserCustomCover {
  id: number;
  userId: number;
  entityType: 'food_place' | 'area';
  entityId: number;
  imageUrl: string;
  updatedAt: string;
}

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
  place: FoodPlace;
  famousDishPrices: DishPriceItem[];
  googleRating: number | null;
  googleReviewCount: number | null;
  googleMapsUri: string | null;
  googleReviewsUri: string | null;
  flavorFiestaRating: number | null;
  flavorFiestaReviewCount: number;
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
  overallComparisonScore: number;
  scoredWeightCoverage: number;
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
  placesWithGoogleId: number;
  totalLocalities: number;
  pendingLocalitySubmissions: number;
  totalFavorites: number;
  totalTripPlans: number;
  totalMessages: number;
  pendingReviews: number;
  approvedReviews: number;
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
  label?: string,
  placeId?: string | null
): string {
  const params = new URLSearchParams({
    api: '1',
    destination: label ? `${label}, Delhi` : `${lat},${lng}`,
    travelmode: 'driving',
  });
  if (placeId) {
    params.set('destination_place_id', placeId);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function getGoogleMapsPlaceUrl(
  lat: number,
  lng: number,
  label: string,
  placeId?: string | null
): string {
  const params = new URLSearchParams({
    api: '1',
    query: `${label}, Delhi`,
  });
  if (placeId) {
    params.set('query_place_id', placeId);
  } else {
    params.set('query', `${lat},${lng}`);
  }
  return `https://www.google.com/maps/search/?${params.toString()}`;
}

export function deriveDishPriceList(place: FoodPlace): DishPriceItem[] {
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
