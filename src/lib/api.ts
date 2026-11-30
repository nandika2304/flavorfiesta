import type {
  AdminStats,
  AppUser,
  ContactMessage,
  FoodPlace,
  GeneratedTripPlan,
  LocalityItem,
  RecommendationFormValues,
  RecommendationResult,
  SavedTripPlan,
} from '../types.ts';

async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string'
        ? data.error
        : `Request failed with status ${res.status}`
    );
  }
  return data as T;
}

export const api = {
  getMe: (token: string) =>
    apiFetch<{ user: AppUser; favoriteIds: number[] }>('/api/me', {}, token),

  getLocalities: () =>
    apiFetch<{ localities: LocalityItem[] }>('/api/localities'),

  getFoodPlaces: (params?: Record<string, string | number | boolean | undefined>) => {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== '' && v !== null) {
          query.set(k, String(v));
        }
      });
    }
    const qs = query.toString();
    return apiFetch<{ places: FoodPlace[] }>(
      `/api/food-places${qs ? `?${qs}` : ''}`
    );
  },

  getFoodPlaceDetail: (idOrSlug: string | number) =>
    apiFetch<{ place: FoodPlace; nearby: FoodPlace[] }>(
      `/api/food-places/${encodeURIComponent(String(idOrSlug))}`
    ),

  getRecommendations: (values: RecommendationFormValues) =>
    apiFetch<{
      query: {
        locality: string;
        budgetPerPerson: number;
        peopleCount: number;
        totalGroupBudget: number;
      };
      results: RecommendationResult[];
    }>('/api/recommendations', {
      method: 'POST',
      body: JSON.stringify(values),
    }),

  generateTripPlan: (payload: {
    locality: string;
    totalBudget: number;
    peopleCount: number;
    dietaryPreference: string;
    stopsCount: number;
  }) =>
    apiFetch<{ plan: GeneratedTripPlan }>('/api/trip-planner', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getFavorites: (token: string) =>
    apiFetch<{ favorites: FoodPlace[] }>('/api/favorites', {}, token),

  toggleFavorite: (token: string, foodPlaceId: number) =>
    apiFetch<{ favorited: boolean; foodPlaceId: number }>(
      '/api/favorites/toggle',
      {
        method: 'POST',
        body: JSON.stringify({ foodPlaceId }),
      },
      token
    ),

  getSavedTripPlans: (token: string) =>
    apiFetch<{ plans: SavedTripPlan[] }>('/api/trip-plans', {}, token),

  saveTripPlan: (token: string, plan: GeneratedTripPlan) =>
    apiFetch<{ plan: SavedTripPlan }>(
      '/api/trip-plans',
      {
        method: 'POST',
        body: JSON.stringify(plan),
      },
      token
    ),

  deleteTripPlan: (token: string, planId: number) =>
    apiFetch<{ deleted: boolean }>(
      `/api/trip-plans/${planId}`,
      { method: 'DELETE' },
      token
    ),

  submitContact: (payload: {
    name: string;
    email: string;
    subject: string;
    message: string;
    suggestedLocality?: string;
  }) =>
    apiFetch<{ submission: ContactMessage }>('/api/contact', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAdminOverview: (token: string) =>
    apiFetch<{
      stats: AdminStats;
      places: FoodPlace[];
      messages: ContactMessage[];
    }>('/api/admin/overview', {}, token),

  createFoodPlace: (token: string, payload: Record<string, unknown>) =>
    apiFetch<{ place: FoodPlace }>(
      '/api/admin/food-places',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),

  updateFoodPlace: (
    token: string,
    id: number,
    payload: Record<string, unknown>
  ) =>
    apiFetch<{ place: FoodPlace }>(
      `/api/admin/food-places/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token
    ),

  deleteFoodPlace: (token: string, id: number) =>
    apiFetch<{ deleted: boolean }>(
      `/api/admin/food-places/${id}`,
      { method: 'DELETE' },
      token
    ),

  updateMessageStatus: (token: string, id: number, status: string) =>
    apiFetch<{ message: ContactMessage }>(
      `/api/admin/messages/${id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
      token
    ),
};
