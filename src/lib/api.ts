import type {
  AdminStats,
  AppUser,
  AreaAdminItem,
  CommunityReview,
  CommunityReviewSummary,
  ComparisonPreferences,
  ComparisonResponse,
  ComparisonWeights,
  ContactMessage,
  FoodPlace,
  GeneratedTripPlan,
  GooglePlaceCandidate,
  GooglePlaceLiveData,
  LinkCheckResult,
  LocalityItem,
  LocalitySubmissionItem,
  RecommendationFormValues,
  RecommendationResult,
  SavedTripPlan,
  UserCustomCover,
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
    apiFetch<{
      user: AppUser;
      favoriteIds: number[];
      customCovers: UserCustomCover[];
    }>('/api/me', {}, token),

  getLocalities: (search?: string) => {
    const qs = search?.trim()
      ? `?search=${encodeURIComponent(search.trim())}`
      : '';
    return apiFetch<{ localities: LocalityItem[] }>(`/api/localities${qs}`);
  },

  uploadImageWithProgress: (
    token: string,
    dataUrl: string,
    onProgress?: (percent: number) => void
  ): Promise<{ id: string; url: string; mimeType: string; sizeBytes: number }> =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/uploads/image', true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && onProgress) {
          const pct = Math.min(95, Math.round((evt.loaded / evt.total) * 100));
          onProgress(pct);
        }
      };

      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) {
            onProgress?.(100);
            resolve(data);
          } else {
            reject(
              new Error(
                typeof data.error === 'string'
                  ? data.error
                  : `Upload failed (${xhr.status})`
              )
            );
          }
        } catch {
          reject(new Error('Unexpected response while uploading image.'));
        }
      };

      xhr.onerror = () =>
        reject(new Error('Network error while uploading image. Please try again.'));

      xhr.send(JSON.stringify({ dataUrl }));
    }),

  getCustomCovers: (token: string) =>
    apiFetch<{ customCovers: UserCustomCover[] }>('/api/custom-covers', {}, token),

  saveCoverImage: (
    token: string,
    payload: {
      entityType: 'food_place' | 'area';
      entityId: number;
      imageUrl: string;
      applyGlobally?: boolean;
    }
  ) =>
    apiFetch<{ scope: 'global' | 'personal'; imageUrl: string }>(
      '/api/cover-image',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token
    ),

  removeCoverImage: (
    token: string,
    payload: {
      entityType: 'food_place' | 'area';
      entityId: number;
      defaultImageUrl?: string;
      applyGlobally?: boolean;
    }
  ) =>
    apiFetch<{ removed: boolean }>(
      '/api/cover-image',
      {
        method: 'DELETE',
        body: JSON.stringify(payload),
      },
      token
    ),

  compareFoodPlaces: (payload: {
    placeIds: number[];
    preferences: ComparisonPreferences;
    weights: ComparisonWeights;
  }) =>
    apiFetch<ComparisonResponse>('/api/compare', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  submitLocality: (
    token: string,
    payload: {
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
  ) =>
    apiFetch<{
      mode: 'published' | 'pending_approval';
      area?: AreaAdminItem;
      submission?: LocalitySubmissionItem;
      message: string;
    }>(
      '/api/localities/submit',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),

  getMyLocalitySubmissions: (token: string) =>
    apiFetch<{ submissions: LocalitySubmissionItem[] }>(
      '/api/localities/my-submissions',
      {},
      token
    ),

  getFoodPlaces: (
    params?: Record<string, string | number | boolean | undefined>
  ) => {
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

  getFoodPlaceGoogleDetails: (idOrSlug: string | number) =>
    apiFetch<{ google: GooglePlaceLiveData }>(
      `/api/food-places/${encodeURIComponent(String(idOrSlug))}/google-details`
    ),

  getFoodPlaceReviews: (
    idOrSlug: string | number,
    sort: 'recent' | 'highest' | 'lowest' = 'recent'
  ) =>
    apiFetch<CommunityReviewSummary>(
      `/api/food-places/${encodeURIComponent(String(idOrSlug))}/reviews?sort=${sort}`
    ),

  submitCommunityReview: (
    idOrSlug: string | number,
    payload: {
      authorName: string;
      rating: number;
      comment: string;
      dishImageUrl?: string;
    },
    token?: string | null
  ) =>
    apiFetch<{ review: CommunityReview; message: string }>(
      `/api/food-places/${encodeURIComponent(String(idOrSlug))}/reviews`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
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
      reviews: CommunityReview[];
      areas: AreaAdminItem[];
      localitySubmissions: LocalitySubmissionItem[];
      googlePlacesConfigured: boolean;
    }>('/api/admin/overview', {}, token),

  createAreaAdmin: (token: string, payload: Record<string, unknown>) =>
    apiFetch<{ area: AreaAdminItem }>(
      '/api/admin/areas',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),

  updateAreaAdmin: (
    token: string,
    id: number,
    payload: Record<string, unknown>
  ) =>
    apiFetch<{ area: AreaAdminItem }>(
      `/api/admin/areas/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token
    ),

  deleteAreaAdmin: (token: string, id: number) =>
    apiFetch<{ deleted: boolean }>(
      `/api/admin/areas/${id}`,
      { method: 'DELETE' },
      token
    ),

  moderateLocalitySubmissionAdmin: (
    token: string,
    id: number,
    payload: {
      status: 'approved' | 'rejected';
      adminNotes?: string;
      isFeatured?: boolean;
    }
  ) =>
    apiFetch<{
      submission: LocalitySubmissionItem;
      area: AreaAdminItem | null;
    }>(
      `/api/admin/locality-submissions/${id}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
      token
    ),

  deleteLocalitySubmissionAdmin: (token: string, id: number) =>
    apiFetch<{ deleted: boolean }>(
      `/api/admin/locality-submissions/${id}`,
      { method: 'DELETE' },
      token
    ),

  searchGooglePlacesAdmin: (token: string, query: string, locality?: string) =>
    apiFetch<{
      available: boolean;
      candidates: GooglePlaceCandidate[];
      message?: string;
    }>(
      '/api/admin/google-places/search',
      {
        method: 'POST',
        body: JSON.stringify({ query, locality }),
      },
      token
    ),

  refreshGooglePlaceAdmin: (token: string, id: number) =>
    apiFetch<{ google: GooglePlaceLiveData }>(
      `/api/admin/food-places/${id}/refresh-google`,
      { method: 'POST' },
      token
    ),

  checkPlaceLinksAdmin: (token: string, id: number) =>
    apiFetch<{
      place: FoodPlace;
      healthStatus: Record<string, LinkCheckResult>;
    }>(
      `/api/admin/food-places/${id}/check-links`,
      { method: 'POST' },
      token
    ),

  moderateReviewAdmin: (
    token: string,
    reviewId: number,
    status: 'approved' | 'rejected'
  ) =>
    apiFetch<{ review: CommunityReview }>(
      `/api/admin/reviews/${reviewId}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
      token
    ),

  deleteReviewAdmin: (token: string, reviewId: number) =>
    apiFetch<{ deleted: boolean }>(
      `/api/admin/reviews/${reviewId}`,
      { method: 'DELETE' },
      token
    ),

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
