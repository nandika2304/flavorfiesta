import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Link2,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { CoverImageCustomizerModal } from '../components/CoverImageCustomizerModal.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { api } from '../lib/api.ts';
import {
  ASSET_IMAGE_OPTIONS,
  ATMOSPHERE_OPTIONS,
  DELHI_LOCALITIES,
  FOOD_CATEGORIES,
  type AdminStats,
  type AreaAdminItem,
  type CommunityReview,
  type ContactMessage,
  type DishPriceItem,
  type FoodPlace,
  type GooglePlaceCandidate,
  type LinkCheckResult,
  type LocalitySubmissionItem,
} from '../types.ts';

interface AdminDashboardPageProps {
  onPlacesMutated: () => void;
  onOpenCreateLocality?: () => void;
}

type AdminTab = 'places' | 'localities' | 'reviews' | 'links' | 'messages';
type ReviewFilter = 'all' | 'pending' | 'approved' | 'rejected';
const CREATE_LOCALITY_SENTINEL = '__CREATE_NEW_LOCALITY__';

const EMPTY_FORM = {
  name: '',
  locality: 'Kamla Nagar',
  address: '',
  shortDescription: '',
  description: '',
  imageUrl: ASSET_IMAGE_OPTIONS[0].value as string,
  customImageUrl: '',
  estimatedPricePerPerson: 350,
  minPrice: 200,
  maxPrice: 550,
  dishesAndPricesText: 'Chole Bhature : 140\nSweet Lassi : 90',
  cuisine: 'North Indian',
  categories: ['Street Food', 'North Indian'] as string[],
  dietaryType: 'Vegetarian',
  atmosphere: 'Casual Dining',
  mealTime: 'All Day',
  isVerified: true,
  openingHours: '10:00 AM – 10:00 PM',
  googlePlaceId: '',
  zomatoUrl: '',
  swiggyUrl: '',
  officialWebsiteUrl: '',
  onlineOrderingUrl: '',
  latitude: 28.6814,
  longitude: 77.2046,
  popularityScore: 88,
  isFeatured: false,
  isTrending: false,
};

function isSafeDisplayImage(url: string | null | undefined): url is string {
  if (!url) return false;
  if (url.startsWith('/src/assets/')) return true;
  if (/^\/api\/uploads\/[0-9a-f-]{36}$/i.test(url)) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function serializeDishesAndPrices(place: FoodPlace): string {
  if (place.famousDishPrices && place.famousDishPrices.length > 0) {
    return place.famousDishPrices
      .map((item) => `${item.name} : ${item.price}`)
      .join('\n');
  }
  return place.famousDishes.join('\n');
}

function parseDishesAndPrices(text: string): {
  famousDishes: string[];
  famousDishPrices: DishPriceItem[] | null;
} {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const famousDishes: string[] = [];
  const dishPrices: DishPriceItem[] = [];

  for (const line of lines.slice(0, 12)) {
    const match = line.match(/^(.+?)\s*[:–—-]\s*₹?\s*(\d{2,5})$/);
    if (match) {
      const dishName = match[1].trim();
      const price = Number(match[2]);
      if (dishName) {
        famousDishes.push(dishName);
        if (Number.isFinite(price) && price >= 10 && price <= 50000) {
          dishPrices.push({ name: dishName, price });
        }
      }
    } else {
      famousDishes.push(line);
    }
  }

  return {
    famousDishes,
    famousDishPrices: dishPrices.length > 0 ? dishPrices : null,
  };
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Never';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function renderLinkCell(
  url: string | null | undefined,
  health?: LinkCheckResult
) {
  if (!url) {
    return <span className="text-xs text-stone-400">Not set</span>;
  }
  const status = health?.status;
  const statusColor =
    status === 'ok'
      ? 'text-emerald-700 font-semibold'
      : status === 'broken'
        ? 'text-red-700 font-semibold'
        : status === 'blocked'
          ? 'text-amber-700 font-semibold'
          : 'text-[#7C2D12]';
  const statusLabel =
    status === 'ok'
      ? `OK (${health?.httpStatus ?? 200})`
      : status === 'broken'
        ? `Broken${health?.httpStatus ? ` (${health.httpStatus})` : ''}`
        : status === 'blocked'
          ? `Bot-protected (${health?.httpStatus ?? 403})`
          : 'Unchecked';

  return (
    <div className="space-y-0.5">
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-xs font-medium text-[#7C2D12] hover:text-[#EA580C] max-w-[150px] truncate"
        title={url}
      >
        <span className="truncate">{url.replace(/^https?:\/\//, '')}</span>
        <ExternalLink className="w-3 h-3 shrink-0" />
      </a>
      <p className={`text-[11px] ${statusColor}`} title={health?.message}>
        {statusLabel}
      </p>
    </div>
  );
}

export function AdminDashboardPage({
  onPlacesMutated,
  onOpenCreateLocality,
}: AdminDashboardPageProps) {
  const { firebaseUser, appUser, getToken, signInWithGoogle } = useAuth();
  const [tab, setTab] = useState<AdminTab>('places');
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('pending');

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [places, setPlaces] = useState<FoodPlace[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [reviews, setReviews] = useState<CommunityReview[]>([]);
  const [areasList, setAreasList] = useState<AreaAdminItem[]>([]);
  const [localitySubmissions, setLocalitySubmissions] = useState<
    LocalitySubmissionItem[]
  >([]);
  const [googlePlacesConfigured, setGooglePlacesConfigured] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Per-row async action states
  const [refreshingGoogleId, setRefreshingGoogleId] = useState<number | null>(
    null
  );
  const [checkingLinksId, setCheckingLinksId] = useState<number | null>(null);
  const [moderatingReviewId, setModeratingReviewId] = useState<number | null>(
    null
  );
  const [moderatingSubmissionId, setModeratingSubmissionId] = useState<
    number | null
  >(null);
  const [submissionNotes, setSubmissionNotes] = useState<
    Record<number, string>
  >({});

  // Place Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [showPlaceCoverModal, setShowPlaceCoverModal] = useState(false);

  // Area Edit / Cover Customizer Modal state
  const [editingArea, setEditingArea] = useState<AreaAdminItem | null>(null);
  const [savingArea, setSavingArea] = useState(false);
  const [customizingAreaCover, setCustomizingAreaCover] =
    useState<AreaAdminItem | null>(null);

  // Google Place ID candidate lookup inside modal
  const [searchingGoogle, setSearchingGoogle] = useState(false);
  const [googleCandidates, setGoogleCandidates] = useState<
    GooglePlaceCandidate[]
  >([]);
  const [googleSearchMsg, setGoogleSearchMsg] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    const token = await getToken();
    if (!token || appUser?.role !== 'admin') return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAdminOverview(token);
      setStats(data.stats);
      setPlaces(data.places);
      setMessages(data.messages);
      setReviews(data.reviews || []);
      setAreasList(data.areas || []);
      setLocalitySubmissions(data.localitySubmissions || []);
      setGooglePlacesConfigured(Boolean(data.googlePlacesConfigured));
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to load admin data.'
      );
    } finally {
      setLoading(false);
    }
  }, [getToken, appUser?.role]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setGoogleCandidates([]);
    setGoogleSearchMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (place: FoodPlace) => {
    const isPresetImage = ASSET_IMAGE_OPTIONS.some(
      (opt) => opt.value === place.imageUrl
    );
    setEditingId(place.id);
    setForm({
      name: place.name,
      locality: place.locality,
      address: place.address,
      shortDescription: place.shortDescription,
      description: place.description,
      imageUrl: isPresetImage
        ? place.imageUrl
        : ASSET_IMAGE_OPTIONS[0].value,
      customImageUrl: isPresetImage ? '' : place.imageUrl,
      estimatedPricePerPerson: place.estimatedPricePerPerson,
      minPrice: place.minPrice,
      maxPrice: place.maxPrice,
      dishesAndPricesText: serializeDishesAndPrices(place),
      cuisine: place.cuisine,
      categories: place.categories,
      dietaryType: place.dietaryType,
      atmosphere: place.atmosphere,
      mealTime: place.mealTime,
      isVerified: place.isVerified,
      openingHours: place.openingHours || '',
      googlePlaceId: place.googlePlaceId || '',
      zomatoUrl: place.zomatoUrl || '',
      swiggyUrl: place.swiggyUrl || '',
      officialWebsiteUrl: place.officialWebsiteUrl || place.website || '',
      onlineOrderingUrl: place.onlineOrderingUrl || '',
      latitude: place.latitude,
      longitude: place.longitude,
      popularityScore: place.popularityScore,
      isFeatured: place.isFeatured,
      isTrending: place.isTrending,
    });
    setGoogleCandidates([]);
    setGoogleSearchMsg(null);
    setModalOpen(true);
  };

  const toggleFormCategory = (cat: string) => {
    setForm((prev) => ({
      ...prev,
      categories: prev.categories.includes(cat)
        ? prev.categories.filter((c) => c !== cat)
        : [...prev.categories, cat],
    }));
  };

  const handleSearchGoogleCandidates = async () => {
    const token = await getToken();
    if (!token) return;
    if (!form.name.trim()) {
      setGoogleSearchMsg('Enter a Place Name first to search Google Places.');
      return;
    }
    setSearchingGoogle(true);
    setGoogleSearchMsg(null);
    setGoogleCandidates([]);
    try {
      const res = await api.searchGooglePlacesAdmin(
        token,
        form.name.trim(),
        form.locality
      );
      setGoogleCandidates(res.candidates || []);
      if (!res.available) {
        setGoogleSearchMsg(
          res.message ||
            'Google Places API key is not configured on the server.'
        );
      } else if (res.candidates.length === 0) {
        setGoogleSearchMsg(
          'No matching Google Places results found in Delhi. Verify the business name or paste the Place ID manually.'
        );
      }
    } catch (err: unknown) {
      setGoogleSearchMsg(
        err instanceof Error ? err.message : 'Google Places lookup failed.'
      );
    } finally {
      setSearchingGoogle(false);
    }
  };

  const handleApplyGoogleCandidate = (candidate: GooglePlaceCandidate) => {
    setForm((prev) => ({
      ...prev,
      googlePlaceId: candidate.id,
      address: prev.address || candidate.formattedAddress,
      latitude:
        typeof candidate.latitude === 'number'
          ? Number(candidate.latitude.toFixed(5))
          : prev.latitude,
      longitude:
        typeof candidate.longitude === 'number'
          ? Number(candidate.longitude.toFixed(5))
          : prev.longitude,
    }));
    setGoogleSearchMsg(`Matched Google Place ID for "${candidate.displayName}".`);
  };

  const handleSavePlace = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = await getToken();
    if (!token) return;
    setSaving(true);
    setError(null);
    setNotice(null);

    try {
      const { famousDishes, famousDishPrices } = parseDishesAndPrices(
        form.dishesAndPricesText
      );
      const chosenImage = form.customImageUrl.trim() || form.imageUrl;

      const payload = {
        name: form.name,
        locality: form.locality,
        address: form.address,
        shortDescription: form.shortDescription,
        description: form.description,
        imageUrl: chosenImage,
        estimatedPricePerPerson: form.estimatedPricePerPerson,
        minPrice: form.minPrice,
        maxPrice: form.maxPrice,
        famousDishes,
        famousDishPrices,
        cuisine: form.cuisine,
        categories: form.categories,
        dietaryType: form.dietaryType,
        atmosphere: form.atmosphere,
        mealTime: form.mealTime,
        isVerified: form.isVerified,
        openingHours: form.isVerified ? form.openingHours || null : null,
        googlePlaceId: form.googlePlaceId.trim() || null,
        zomatoUrl: form.zomatoUrl.trim() || null,
        swiggyUrl: form.swiggyUrl.trim() || null,
        officialWebsiteUrl: form.officialWebsiteUrl.trim() || null,
        onlineOrderingUrl: form.onlineOrderingUrl.trim() || null,
        latitude: form.latitude,
        longitude: form.longitude,
        popularityScore: form.popularityScore,
        isFeatured: form.isFeatured,
        isTrending: form.isTrending,
      };

      if (editingId) {
        await api.updateFoodPlace(token, editingId, payload);
        setNotice(`Updated "${form.name}".`);
      } else {
        await api.createFoodPlace(token, payload);
        setNotice(`Created "${form.name}".`);
      }
      setModalOpen(false);
      await loadAdminData();
      onPlacesMutated();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to save food place.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePlace = async (id: number) => {
    const token = await getToken();
    if (!token) return;
    setError(null);
    setNotice(null);
    try {
      await api.deleteFoodPlace(token, id);
      setNotice('Food place removed.');
      await loadAdminData();
      onPlacesMutated();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to delete food place.'
      );
    }
  };

  const handleRefreshGoogle = async (place: FoodPlace) => {
    const token = await getToken();
    if (!token) return;
    setRefreshingGoogleId(place.id);
    setError(null);
    setNotice(null);
    try {
      const res = await api.refreshGooglePlaceAdmin(token, place.id);
      if (res.google.available && typeof res.google.rating === 'number') {
        setNotice(
          `Refreshed Google data for ${place.name}: ${res.google.rating.toFixed(1)}/5 (${(res.google.userRatingCount ?? 0).toLocaleString('en-IN')} reviews).`
        );
      } else {
        setNotice(
          res.google.message ||
            `Google rating currently unavailable for ${place.name}.`
        );
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Google data refresh failed.'
      );
    } finally {
      setRefreshingGoogleId(null);
    }
  };

  const handleCheckLinks = async (place: FoodPlace) => {
    const token = await getToken();
    if (!token) return;
    setCheckingLinksId(place.id);
    setError(null);
    setNotice(null);
    try {
      const res = await api.checkPlaceLinksAdmin(token, place.id);
      setPlaces((prev) =>
        prev.map((p) => (p.id === place.id ? res.place : p))
      );
      const brokenCount = Object.values(res.healthStatus).filter(
        (r) => r.status === 'broken'
      ).length;
      const okCount = Object.values(res.healthStatus).filter(
        (r) => r.status === 'ok'
      ).length;
      setNotice(
        `Link check for ${place.name} complete: ${okCount} OK, ${brokenCount} broken.`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Link check failed.');
    } finally {
      setCheckingLinksId(null);
    }
  };

  const handleModerateReview = async (
    reviewId: number,
    status: 'approved' | 'rejected'
  ) => {
    const token = await getToken();
    if (!token) return;
    setModeratingReviewId(reviewId);
    setError(null);
    try {
      const res = await api.moderateReviewAdmin(token, reviewId, status);
      setReviews((prev) =>
        prev.map((r) =>
          r.id === reviewId
            ? {
                ...r,
                status: res.review.status,
                moderatedAt: res.review.moderatedAt,
              }
            : r
        )
      );
      await loadAdminData();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to moderate review.'
      );
    } finally {
      setModeratingReviewId(null);
    }
  };

  const handleDeleteReview = async (reviewId: number) => {
    const token = await getToken();
    if (!token) return;
    setModeratingReviewId(reviewId);
    setError(null);
    try {
      await api.deleteReviewAdmin(token, reviewId);
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      await loadAdminData();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to delete review.'
      );
    } finally {
      setModeratingReviewId(null);
    }
  };

  const handleUpdateMessageStatus = async (id: number, status: string) => {
    const token = await getToken();
    if (!token) return;
    try {
      await api.updateMessageStatus(token, id, status);
      setMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, status } : m))
      );
    } catch (err) {
      console.error('Failed to update message status:', err);
    }
  };

  const handleModerateSubmission = async (
    submissionId: number,
    status: 'approved' | 'rejected',
    isFeatured = false
  ) => {
    const token = await getToken();
    if (!token) return;
    setModeratingSubmissionId(submissionId);
    setError(null);
    setNotice(null);
    try {
      const notes = submissionNotes[submissionId] || '';
      const res = await api.moderateLocalitySubmissionAdmin(token, submissionId, {
        status,
        adminNotes: notes || undefined,
        isFeatured,
      });
      setNotice(
        status === 'approved'
          ? `Approved "${res.submission.areaName}" — now live in all locality dropdowns and Explore Delhi.`
          : `Marked "${res.submission.areaName}" as rejected.`
      );
      await loadAdminData();
      onPlacesMutated();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to moderate locality submission.'
      );
    } finally {
      setModeratingSubmissionId(null);
    }
  };

  const handleDeleteSubmission = async (submissionId: number) => {
    const token = await getToken();
    if (!token) return;
    setError(null);
    try {
      await api.deleteLocalitySubmissionAdmin(token, submissionId);
      setNotice('Locality submission deleted.');
      await loadAdminData();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to delete submission.'
      );
    }
  };

  const handleToggleAreaFeatured = async (area: AreaAdminItem) => {
    const token = await getToken();
    if (!token) return;
    setError(null);
    try {
      await api.updateAreaAdmin(token, area.id, {
        isFeatured: !area.isFeatured,
      });
      setNotice(
        `${area.areaName} ${!area.isFeatured ? 'marked as featured' : 'removed from featured'}.`
      );
      await loadAdminData();
      onPlacesMutated();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to update locality.'
      );
    }
  };

  const handleSaveEditedArea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingArea) return;
    const token = await getToken();
    if (!token) return;
    setSavingArea(true);
    setError(null);
    try {
      await api.updateAreaAdmin(token, editingArea.id, {
        areaName: editingArea.areaName,
        city: editingArea.city,
        description: editingArea.description,
        address: editingArea.address,
        latitude: editingArea.latitude,
        longitude: editingArea.longitude,
        avgBudget: editingArea.avgBudget,
        imageUrl: editingArea.imageUrl,
        famousCategories: editingArea.famousCategories,
        isFeatured: editingArea.isFeatured,
      });
      setNotice(`Updated locality "${editingArea.areaName}".`);
      setEditingArea(null);
      await loadAdminData();
      onPlacesMutated();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to save locality changes.'
      );
    } finally {
      setSavingArea(false);
    }
  };

  const handleDeleteArea = async (area: AreaAdminItem) => {
    const token = await getToken();
    if (!token) return;
    setError(null);
    try {
      await api.deleteAreaAdmin(token, area.id);
      setNotice(`Deleted locality "${area.areaName}".`);
      await loadAdminData();
      onPlacesMutated();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to delete locality.'
      );
    }
  };

  if (!firebaseUser) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <ShieldCheck className="w-10 h-10 text-[#F97316] mx-auto mb-3" />
        <h1 className="font-display text-3xl font-semibold text-[#292524]">
          Admin Dashboard Sign-In
        </h1>
        <p className="text-sm text-[#57534E] mt-2">
          Sign in with your administrator Google account to manage Google Place
          IDs, verified ordering links, dish prices, and customer reviews.
        </p>
        <button
          type="button"
          onClick={() => void signInWithGoogle()}
          className="mt-6 px-6 py-2.5 rounded-lg bg-[#7C2D12] hover:bg-[#EA580C] text-white text-sm font-semibold transition-colors"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  if (appUser?.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <ShieldCheck className="w-10 h-10 text-stone-400 mx-auto mb-3" />
        <h1 className="font-display text-2xl font-semibold text-[#292524]">
          Administrator Access Required
        </h1>
        <p className="text-sm text-[#57534E] mt-2">
          Signed in as <strong>{appUser?.email || firebaseUser.email}</strong>.
          Only Flavor Fiesta administrators can manage database listings and
          moderate reviews.
        </p>
      </div>
    );
  }

  const filteredReviews =
    reviewFilter === 'all'
      ? reviews
      : reviews.filter((r) => r.status === reviewFilter);

  const placesWithBrokenLinks = places.filter((p) =>
    Object.values(p.linkHealthStatus || {}).some((s) => s.status === 'broken')
  ).length;

  const placesMissingAllLinks = places.filter(
    (p) =>
      !p.zomatoUrl &&
      !p.swiggyUrl &&
      !p.officialWebsiteUrl &&
      !p.website &&
      !p.onlineOrderingUrl
  ).length;

  const previewImageSrc = form.customImageUrl.trim() || form.imageUrl;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] font-semibold text-[#EA580C]">
            Flavor Fiesta Editorial &amp; Operations Console
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#292524] mt-1">
            Admin Dashboard
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {onOpenCreateLocality && (
            <button
              type="button"
              onClick={onOpenCreateLocality}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#7C2D12]/25 bg-white hover:border-[#F97316] text-[#7C2D12] text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4 text-[#F97316]" />
              + Create New Locality
            </button>
          )}
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Food Place
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 mb-5 flex items-center justify-between gap-4">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-red-600 hover:text-red-900"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {notice && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 mb-5 flex items-center justify-between gap-4">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-emerald-700 hover:text-emerald-950"
            aria-label="Dismiss notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Metrics Row */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3.5 mb-8">
          {[
            { label: 'Food Places', value: stats.totalPlaces },
            { label: 'Verified Spots', value: stats.verifiedPlaces },
            { label: 'Google Linked', value: stats.placesWithGoogleId },
            { label: 'Pending Reviews', value: stats.pendingReviews },
            { label: 'Approved Reviews', value: stats.approvedReviews },
            { label: 'Saved Places', value: stats.totalFavorites },
            { label: 'Trip Plans', value: stats.totalTripPlans },
            { label: 'Messages', value: stats.totalMessages },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="bg-white rounded-xl border border-stone-200/80 p-4"
            >
              <p className="text-[11px] uppercase tracking-[0.06em] text-[#78716C] font-semibold">
                {kpi.label}
              </p>
              <p className="font-display text-2xl font-semibold text-[#7C2D12] mt-1 tabular-nums">
                {kpi.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white border border-stone-200 w-fit mb-6">
        {(
          [
            { id: 'places', label: `Food Places (${places.length})` },
            {
              id: 'localities',
              label: `Localities & Approvals (${areasList.length})${
                stats?.pendingLocalitySubmissions
                  ? ` · ${stats.pendingLocalitySubmissions} pending`
                  : ''
              }`,
            },
            {
              id: 'reviews',
              label: `Customer Reviews (${reviews.length})${
                stats?.pendingReviews ? ` · ${stats.pendingReviews} pending` : ''
              }`,
            },
            {
              id: 'links',
              label: `Link Health (${placesWithBrokenLinks} broken)`,
            },
            { id: 'messages', label: `Messages (${messages.length})` },
          ] as Array<{ id: AdminTab; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === item.id
                ? 'bg-[#7C2D12] text-white'
                : 'text-[#57534E] hover:text-[#292524]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-64 rounded-xl bg-stone-200/70 animate-pulse" />
      ) : tab === 'places' ? (
        <div className="bg-white rounded-2xl border border-stone-200/80 overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-xs font-semibold text-[#78716C] bg-stone-50/70">
                <th className="py-3.5 px-4">Food Place</th>
                <th className="py-3.5 px-4">Locality</th>
                <th className="py-3.5 px-4">Price</th>
                <th className="py-3.5 px-4">Google Place ID</th>
                <th className="py-3.5 px-4">Ordering Links</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {places.map((place) => {
                const configuredLinkCount = [
                  place.zomatoUrl,
                  place.swiggyUrl,
                  place.officialWebsiteUrl || place.website,
                  place.onlineOrderingUrl,
                ].filter(Boolean).length;
                const hasBroken = Object.values(
                  place.linkHealthStatus || {}
                ).some((s) => s.status === 'broken');

                return (
                  <tr key={place.id} className="hover:bg-[#FFF7ED]/40">
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#292524]">
                        {place.name}
                      </p>
                      <p className="text-xs text-[#78716C]">
                        {place.cuisine}
                        {place.isFeatured ? ' · Featured' : ''}
                        {place.isTrending ? ' · Trending' : ''}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-[#57534E] whitespace-nowrap">
                      {place.locality}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[#292524] tabular-nums whitespace-nowrap">
                      ₹{place.estimatedPricePerPerson}
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      {place.googlePlaceId ? (
                        <span
                          className="font-medium text-emerald-700"
                          title={place.googlePlaceId}
                        >
                          Linked ({place.googlePlaceId.slice(0, 10)}…)
                        </span>
                      ) : (
                        <span className="text-stone-400">Not linked</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap tabular-nums">
                      <span
                        className={
                          hasBroken
                            ? 'font-semibold text-red-700'
                            : configuredLinkCount > 0
                              ? 'font-medium text-[#7C2D12]'
                              : 'text-stone-400'
                        }
                      >
                        {configuredLinkCount}/4 set
                        {hasBroken ? ' · Broken' : ''}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <span
                        className={
                          place.isVerified
                            ? 'font-semibold text-emerald-700'
                            : 'text-[#78716C]'
                        }
                      >
                        {place.isVerified ? 'Verified' : 'Demo Listing'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {place.googlePlaceId && (
                          <button
                            type="button"
                            disabled={refreshingGoogleId === place.id}
                            onClick={() => void handleRefreshGoogle(place)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-[#57534E] hover:text-[#EA580C] disabled:opacity-50"
                            title="Refresh live Google rating & reviews cache"
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 ${
                                refreshingGoogleId === place.id
                                  ? 'animate-spin'
                                  : ''
                              }`}
                            />
                            Google
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={checkingLinksId === place.id}
                          onClick={() => void handleCheckLinks(place)}
                          className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-[#57534E] hover:text-[#7C2D12] disabled:opacity-50"
                          title="Verify external ordering URLs"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          {checkingLinksId === place.id
                            ? 'Checking...'
                            : 'Links'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(place)}
                          className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-[#7C2D12] hover:text-[#EA580C]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeletePlace(place.id)}
                          className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-stone-500 hover:text-red-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : tab === 'reviews' ? (
        <div className="space-y-5">
          {/* Review Status Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              {(['pending', 'approved', 'rejected', 'all'] as ReviewFilter[]).map(
                (f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setReviewFilter(f)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors capitalize ${
                      reviewFilter === f
                        ? 'bg-[#F97316] text-white border-[#F97316]'
                        : 'bg-white text-[#57534E] border-stone-200 hover:border-[#F97316]'
                    }`}
                  >
                    {f} (
                    {f === 'all'
                      ? reviews.length
                      : reviews.filter((r) => r.status === f).length}
                    )
                  </button>
                )
              )}
            </div>
            <p className="text-xs text-[#78716C]">
              Approved Flavor Fiesta reviews display publicly and never mix with
              Google ratings.
            </p>
          </div>

          {filteredReviews.length === 0 ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-sm text-[#78716C]">
              No customer reviews match the &ldquo;{reviewFilter}&rdquo; filter.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredReviews.map((rev) => (
                <div
                  key={rev.id}
                  className="bg-white rounded-2xl border border-stone-200/80 p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-5"
                >
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#78716C]">
                      <strong className="text-[#7C2D12]">
                        {rev.foodPlaceName || `Place #${rev.foodPlaceId}`}
                      </strong>
                      {rev.foodPlaceLocality && (
                        <span>· {rev.foodPlaceLocality}</span>
                      )}
                      <span>·</span>
                      <span className="font-semibold text-[#292524]">
                        {rev.authorName}
                      </span>
                      <span>·</span>
                      <span className="tabular-nums">
                        {formatShortDate(rev.createdAt)}
                      </span>
                      <span>·</span>
                      <span
                        className={`font-semibold uppercase tracking-wide ${
                          rev.status === 'approved'
                            ? 'text-emerald-700'
                            : rev.status === 'rejected'
                              ? 'text-red-700'
                              : 'text-[#EA580C]'
                        }`}
                      >
                        {rev.status}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3.5 h-3.5 ${
                            s <= rev.rating
                              ? 'text-[#F97316] fill-[#F97316]'
                              : 'text-stone-300'
                          }`}
                        />
                      ))}
                      <span className="ml-1 text-xs font-semibold text-[#292524] tabular-nums">
                        {rev.rating}/5
                      </span>
                    </div>

                    <p className="text-sm text-[#292524] leading-relaxed whitespace-pre-line">
                      {rev.comment}
                    </p>

                    {isSafeDisplayImage(rev.dishImageUrl) && (
                      <div className="pt-1">
                        <img
                          src={rev.dishImageUrl}
                          alt={`Review attachment by ${rev.authorName}`}
                          referrerPolicy="no-referrer"
                          className="w-32 h-20 rounded-lg object-cover border border-stone-200"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {rev.status !== 'approved' && (
                      <button
                        type="button"
                        disabled={moderatingReviewId === rev.id}
                        onClick={() =>
                          void handleModerateReview(rev.id, 'approved')
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve
                      </button>
                    )}
                    {rev.status !== 'rejected' && (
                      <button
                        type="button"
                        disabled={moderatingReviewId === rev.id}
                        onClick={() =>
                          void handleModerateReview(rev.id, 'rejected')
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-[#57534E] text-xs font-semibold transition-colors disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={moderatingReviewId === rev.id}
                      onClick={() => void handleDeleteReview(rev.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 hover:border-red-300 text-stone-600 hover:text-red-700 text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'links' ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-stone-200/80 p-4">
              <p className="text-xs font-medium text-[#78716C]">
                Places with Broken Links
              </p>
              <p className="font-display text-2xl font-semibold text-red-700 mt-1 tabular-nums">
                {placesWithBrokenLinks}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-stone-200/80 p-4">
              <p className="text-xs font-medium text-[#78716C]">
                Places Missing All Ordering Links
              </p>
              <p className="font-display text-2xl font-semibold text-[#7C2D12] mt-1 tabular-nums">
                {placesMissingAllLinks}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-stone-200/80 p-4">
              <p className="text-xs font-medium text-[#78716C]">
                Google Places API Proxy
              </p>
              <p className="text-sm font-semibold text-[#292524] mt-2">
                {googlePlacesConfigured
                  ? 'Configured & Active'
                  : 'API Key Not Set on Server'}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200/80 overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-stone-200 text-xs font-semibold text-[#78716C] bg-stone-50/70">
                  <th className="py-3.5 px-4">Food Place</th>
                  <th className="py-3.5 px-4">Zomato</th>
                  <th className="py-3.5 px-4">Swiggy</th>
                  <th className="py-3.5 px-4">Official Website</th>
                  <th className="py-3.5 px-4">Direct Ordering</th>
                  <th className="py-3.5 px-4">Last Checked</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {places.map((place) => {
                  const health = place.linkHealthStatus || {};
                  return (
                    <tr key={place.id} className="hover:bg-[#FFF7ED]/40">
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#292524]">
                          {place.name}
                        </p>
                        <p className="text-xs text-[#78716C]">
                          {place.locality}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        {renderLinkCell(place.zomatoUrl, health.zomatoUrl)}
                      </td>
                      <td className="py-3.5 px-4">
                        {renderLinkCell(place.swiggyUrl, health.swiggyUrl)}
                      </td>
                      <td className="py-3.5 px-4">
                        {renderLinkCell(
                          place.officialWebsiteUrl || place.website,
                          health.officialWebsiteUrl
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {renderLinkCell(
                          place.onlineOrderingUrl,
                          health.onlineOrderingUrl
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#78716C] whitespace-nowrap tabular-nums">
                        {formatShortDate(place.linksLastCheckedAt)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={checkingLinksId === place.id}
                            onClick={() => void handleCheckLinks(place)}
                            className="px-3 py-1.5 rounded-lg bg-[#FFF7ED] hover:bg-[#F97316] text-[#7C2D12] hover:text-white text-xs font-semibold transition-colors disabled:opacity-50"
                          >
                            {checkingLinksId === place.id
                              ? 'Checking...'
                              : 'Check Links'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(place)}
                            className="px-2.5 py-1.5 text-xs font-semibold text-[#7C2D12] hover:text-[#EA580C]"
                          >
                            Edit Links
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {messages.length === 0 ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center text-sm text-[#78716C]">
              No user messages or place suggestions yet.
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className="bg-white rounded-xl border border-stone-200/80 p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div>
                  <p className="text-xs text-[#78716C]">
                    <strong className="text-[#292524]">{msg.name}</strong> ·{' '}
                    {msg.email}
                    {msg.suggestedLocality ? ` · ${msg.suggestedLocality}` : ''}
                    {' · '}
                    <span className="font-semibold text-[#7C2D12]">
                      {msg.status}
                    </span>
                  </p>
                  <h3 className="font-display text-lg font-semibold text-[#292524] mt-1">
                    {msg.subject}
                  </h3>
                  <p className="text-sm text-[#57534E] mt-1.5 whitespace-pre-wrap">
                    {msg.message}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {msg.status !== 'resolved' && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleUpdateMessageStatus(msg.id, 'resolved')
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFF7ED] text-[#7C2D12] hover:bg-[#F97316] hover:text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Mark Resolved
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {!loading && tab === 'localities' && (
        <div className="space-y-8">
          {/* Pending Community Locality Proposals */}
          <section className="bg-white rounded-2xl border border-stone-200/80 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#292524]">
                  Community Locality Proposals ({localitySubmissions.length})
                </h2>
                <p className="text-xs text-[#57534E] mt-0.5">
                  Review user-submitted Delhi areas. Approved localities are published immediately into dropdowns, Explore Delhi, and recommendations.
                </p>
              </div>
              {onOpenCreateLocality && (
                <button
                  type="button"
                  onClick={onOpenCreateLocality}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  + Create New Locality
                </button>
              )}
            </div>

            {localitySubmissions.length === 0 ? (
              <p className="text-sm text-[#78716C] py-4">
                No community locality proposals submitted yet.
              </p>
            ) : (
              <div className="space-y-4">
                {localitySubmissions.map((sub) => (
                  <div
                    key={sub.id}
                    className="rounded-xl border border-stone-200 p-4 flex flex-col lg:flex-row gap-4 justify-between bg-[#FFF7ED]/30"
                  >
                    <div className="flex gap-4 min-w-0 flex-1">
                      <img
                        src={sub.imageUrl}
                        alt={sub.areaName}
                        className="w-24 h-20 rounded-xl object-cover shrink-0 border border-stone-200"
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-lg font-semibold text-[#292524]">
                            {sub.areaName}, {sub.city}
                          </h3>
                          <span
                            className={`text-[11px] font-semibold uppercase tracking-wide ${
                              sub.approvalStatus === 'approved'
                                ? 'text-emerald-700'
                                : sub.approvalStatus === 'rejected'
                                  ? 'text-red-700'
                                  : 'text-[#EA580C]'
                            }`}
                          >
                            · {sub.approvalStatus}
                          </span>
                        </div>
                        <p className="text-xs text-[#57534E]">
                          Submitted by <strong>{sub.submitterName}</strong>
                          {sub.submitterEmail ? ` (${sub.submitterEmail})` : ''} ·{' '}
                          {formatShortDate(sub.createdAt)}
                        </p>
                        <p className="text-xs text-[#292524]/85 leading-relaxed">
                          {sub.description}
                        </p>
                        <p className="text-[11px] text-[#78716C]">
                          Address: {sub.address} · Coords: {sub.latitude.toFixed(4)},{' '}
                          {sub.longitude.toFixed(4)}
                        </p>
                        {sub.famousCategories.length > 0 && (
                          <p className="text-[11px] text-[#7C2D12]">
                            Categories: {sub.famousCategories.join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="lg:w-72 shrink-0 flex flex-col gap-2 justify-between">
                      <input
                        type="text"
                        value={submissionNotes[sub.id] ?? sub.adminNotes ?? ''}
                        onChange={(e) =>
                          setSubmissionNotes((prev) => ({
                            ...prev,
                            [sub.id]: e.target.value,
                          }))
                        }
                        placeholder="Optional admin notes..."
                        className="w-full h-9 px-3 rounded-lg border border-stone-300 bg-white text-xs"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        {sub.approvalStatus !== 'approved' && (
                          <button
                            type="button"
                            disabled={moderatingSubmissionId === sub.id}
                            onClick={() =>
                              void handleModerateSubmission(sub.id, 'approved', false)
                            }
                            className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Approve
                          </button>
                        )}
                        {sub.approvalStatus !== 'rejected' && (
                          <button
                            type="button"
                            disabled={moderatingSubmissionId === sub.id}
                            onClick={() =>
                              void handleModerateSubmission(sub.id, 'rejected', false)
                            }
                            className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteSubmission(sub.id)}
                          className="p-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
                          aria-label={`Delete ${sub.areaName} submission`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Approved Localities Management Table */}
          <section className="bg-white rounded-2xl border border-stone-200/80 overflow-x-auto">
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#292524]">
                  Approved Delhi Localities ({areasList.length})
                </h2>
                <p className="text-xs text-[#57534E]">
                  Edit details, customize cover photography, feature areas, or remove duplicates.
                </p>
              </div>
            </div>

            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-stone-200 text-xs font-semibold text-[#78716C] bg-stone-50/70">
                  <th className="py-3 px-4">Locality</th>
                  <th className="py-3 px-4">Avg. Budget</th>
                  <th className="py-3 px-4">Food Places</th>
                  <th className="py-3 px-4">Featured</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {areasList.map((area) => (
                  <tr key={area.id} className="hover:bg-[#FFF7ED]/40">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={area.imageUrl}
                          alt={area.areaName}
                          className="w-12 h-9 rounded-lg object-cover border border-stone-200 shrink-0"
                        />
                        <div>
                          <p className="font-semibold text-[#292524]">
                            {area.areaName}
                          </p>
                          <p className="text-xs text-[#78716C] truncate max-w-xs">
                            {area.city} · {area.famousCategories.slice(0, 3).join(' · ')}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-semibold tabular-nums text-[#292524]">
                      ₹{area.avgBudget}
                    </td>
                    <td className="py-3 px-4 tabular-nums text-[#57534E]">
                      {area.placeCount}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => void handleToggleAreaFeatured(area)}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                          area.isFeatured
                            ? 'bg-[#7C2D12] text-white'
                            : 'bg-stone-100 text-[#57534E] hover:bg-[#FFF7ED]'
                        }`}
                      >
                        {area.isFeatured ? 'Featured' : 'Standard'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCustomizingAreaCover(area)}
                          className="px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs font-semibold text-[#7C2D12] hover:border-[#F97316] inline-flex items-center gap-1"
                        >
                          <Camera className="w-3.5 h-3.5 text-[#F97316]" />
                          Cover
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingArea(area)}
                          className="p-1.5 rounded-lg border border-stone-200 text-[#57534E] hover:text-[#7C2D12] hover:border-[#F97316]"
                          aria-label={`Edit ${area.areaName}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteArea(area)}
                          className="p-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
                          aria-label={`Delete ${area.areaName}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {/* Create / Edit Food Place Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-stone-200">
              <h2 className="font-display text-2xl font-semibold text-[#292524]">
                {editingId ? 'Edit Food Place' : 'Add New Delhi Food Place'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 text-stone-500 hover:text-[#292524]"
                aria-label="Close form"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSavePlace(e)}
              className="mt-5 space-y-5"
            >
              {/* Basic Identity */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#7C2D12] mb-1">
                    Place Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#7C2D12] mb-1">
                    Locality *
                  </label>
                  <select
                    value={form.locality}
                    onChange={(e) => {
                      if (e.target.value === CREATE_LOCALITY_SENTINEL) {
                        onOpenCreateLocality?.();
                        return;
                      }
                      setForm({ ...form, locality: e.target.value });
                    }}
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 bg-white text-sm"
                  >
                    {(areasList.length > 0
                      ? areasList.map((a) => a.areaName)
                      : [...DELHI_LOCALITIES]
                    ).map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                    {onOpenCreateLocality && (
                      <option value={CREATE_LOCALITY_SENTINEL}>
                        + Create New Locality
                      </option>
                    )}
                  </select>
                </div>
              </div>

              {/* Google Place ID Matcher */}
              <div className="p-4 rounded-xl bg-[#FFF7ED] border border-[#FDBA74]/70 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#7C2D12] inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#F97316]" />
                      Google Place ID (Live Google Ratings &amp; Reviews)
                    </p>
                    <p className="text-[11px] text-[#57534E] mt-0.5">
                      Match the exact Delhi business to retrieve authentic
                      Google ratings via Places API. Leave empty if unverified.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={searchingGoogle}
                    onClick={() => void handleSearchGoogleCandidates()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7C2D12] hover:bg-[#EA580C] text-white text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 self-start sm:self-auto"
                  >
                    <Search className="w-3.5 h-3.5" />
                    {searchingGoogle ? 'Searching...' : 'Find on Google Maps'}
                  </button>
                </div>

                <input
                  type="text"
                  value={form.googlePlaceId}
                  onChange={(e) =>
                    setForm({ ...form, googlePlaceId: e.target.value })
                  }
                  placeholder="e.g. ChIJ... (official Google Place ID)"
                  className="w-full h-10 px-3 rounded-lg border border-stone-300 bg-white text-sm font-mono"
                />

                {googleSearchMsg && (
                  <p className="text-xs text-[#7C2D12] font-medium">
                    {googleSearchMsg}
                  </p>
                )}

                {googleCandidates.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#78716C]">
                      Select exact matching business:
                    </p>
                    {googleCandidates.map((cand) => (
                      <div
                        key={cand.id}
                        className="p-3 rounded-lg bg-white border border-stone-200 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#292524] truncate">
                            {cand.displayName}
                          </p>
                          <p className="text-[11px] text-[#57534E] truncate">
                            {cand.formattedAddress}
                          </p>
                          <p className="text-[11px] text-[#78716C] tabular-nums">
                            ID: {cand.id}
                            {typeof cand.rating === 'number'
                              ? ` · ${cand.rating.toFixed(1)}/5 (${(cand.userRatingCount ?? 0).toLocaleString('en-IN')} reviews)`
                              : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleApplyGoogleCandidate(cand)}
                          className="px-3 py-1.5 rounded-md bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold whitespace-nowrap shrink-0"
                        >
                          Use Place ID
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#7C2D12] mb-1">
                  Address *
                </label>
                <input
                  type="text"
                  required
                  value={form.address}
                  onChange={(e) =>
                    setForm({ ...form, address: e.target.value })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#7C2D12] mb-1">
                  Short Description *
                </label>
                <input
                  type="text"
                  required
                  value={form.shortDescription}
                  onChange={(e) =>
                    setForm({ ...form, shortDescription: e.target.value })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#7C2D12] mb-1">
                  Full Description (About Section)
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  className="w-full p-3 rounded-lg border border-stone-300 text-sm"
                />
              </div>

              {/* Pricing */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#7C2D12] mb-1">
                    Est. Price / Person (₹)
                  </label>
                  <input
                    type="number"
                    required
                    min={50}
                    value={form.estimatedPricePerPerson}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        estimatedPricePerPerson: Number(e.target.value),
                      })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    Min Price (₹)
                  </label>
                  <input
                    type="number"
                    required
                    min={30}
                    value={form.minPrice}
                    onChange={(e) =>
                      setForm({ ...form, minPrice: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    Max Price (₹)
                  </label>
                  <input
                    type="number"
                    required
                    min={50}
                    value={form.maxPrice}
                    onChange={(e) =>
                      setForm({ ...form, maxPrice: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm tabular-nums"
                  />
                </div>
              </div>

              {/* Cuisine & Famous Dishes with Individual Prices */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#7C2D12] mb-1">
                    Cuisine *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.cuisine}
                    onChange={(e) =>
                      setForm({ ...form, cuisine: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#7C2D12] mb-1">
                    Famous Dishes &amp; Prices (one per line: Dish : Price)
                  </label>
                  <textarea
                    rows={4}
                    value={form.dishesAndPricesText}
                    onChange={(e) =>
                      setForm({ ...form, dishesAndPricesText: e.target.value })
                    }
                    placeholder={'Chole Bhature : 140\nSpecial Lassi : 90'}
                    className="w-full p-2.5 rounded-lg border border-stone-300 text-sm font-mono"
                  />
                </div>
              </div>

              {/* Categories */}
              <div>
                <span className="block text-xs font-semibold text-[#7C2D12] mb-1.5">
                  Food Categories
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {FOOD_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleFormCategory(cat)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium border ${
                        form.categories.includes(cat)
                          ? 'bg-[#F97316] text-white border-[#F97316]'
                          : 'bg-white text-[#57534E] border-stone-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Dietary, Atmosphere, Coordinates */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    Dietary Type
                  </label>
                  <select
                    value={form.dietaryType}
                    onChange={(e) =>
                      setForm({ ...form, dietaryType: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 bg-white text-sm"
                  >
                    <option value="Vegetarian">Vegetarian</option>
                    <option value="Non-Vegetarian">Non-Vegetarian</option>
                    <option value="Both">Both</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    Atmosphere
                  </label>
                  <select
                    value={form.atmosphere}
                    onChange={(e) =>
                      setForm({ ...form, atmosphere: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 bg-white text-sm"
                  >
                    {ATMOSPHERE_OPTIONS.filter((a) => a !== 'Any').map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    Latitude
                  </label>
                  <input
                    type="number"
                    step="0.00001"
                    value={form.latitude}
                    onChange={(e) =>
                      setForm({ ...form, latitude: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    Longitude
                  </label>
                  <input
                    type="number"
                    step="0.00001"
                    value={form.longitude}
                    onChange={(e) =>
                      setForm({ ...form, longitude: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm tabular-nums"
                  />
                </div>
              </div>

              {/* Cover Photography (Customize Upload, Preset, or HTTPS URL) */}
              <div className="p-4 rounded-xl bg-stone-50 border border-stone-200/80 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#7C2D12]">
                    Cover Photography
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPlaceCoverModal(true)}
                    className="px-3 py-1.5 rounded-lg bg-[#FFF7ED] border border-[#F97316]/40 text-[#EA580C] hover:bg-[#F97316] hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Customize Cover Image
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
                  <div className="sm:col-span-4">
                    <label className="block text-xs font-semibold text-[#57534E] mb-1">
                      Preset Cover Photography
                    </label>
                    <select
                      value={form.imageUrl}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          imageUrl: e.target.value,
                          customImageUrl: '',
                        })
                      }
                      className="w-full h-10 px-3 rounded-lg border border-stone-300 bg-white text-sm"
                    >
                      {ASSET_IMAGE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-6">
                    <label className="block text-xs font-semibold text-[#57534E] mb-1">
                      Or Uploaded / Custom Cover Image URL
                    </label>
                    <input
                      type="text"
                      value={form.customImageUrl}
                      onChange={(e) =>
                        setForm({ ...form, customImageUrl: e.target.value })
                      }
                      placeholder="/api/uploads/... or https://... (overrides preset)"
                      className="w-full h-10 px-3 rounded-lg border border-stone-300 bg-white text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    {isSafeDisplayImage(previewImageSrc) && (
                      <img
                        src={previewImageSrc}
                        alt="Cover preview"
                        referrerPolicy="no-referrer"
                        className="w-full h-10 rounded-lg object-cover border border-stone-300"
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Verified Delivery & Ordering Links */}
              <div className="p-4 rounded-xl bg-stone-50 border border-stone-200/80 space-y-3">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#EA580C] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-[#7C2D12]">
                      Verified Delivery &amp; Ordering Links (&ldquo;Order Your
                      Favourite Food&rdquo;)
                    </p>
                    <p className="text-[11px] text-[#57534E]">
                      Only enter verified, working URLs. Leave any platform
                      blank to hide its ordering button on the public page.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#57534E] mb-1">
                      Zomato URL
                    </label>
                    <input
                      type="url"
                      value={form.zomatoUrl}
                      onChange={(e) =>
                        setForm({ ...form, zomatoUrl: e.target.value })
                      }
                      placeholder="https://www.zomato.com/..."
                      className="w-full h-9 px-3 rounded-lg border border-stone-300 bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#57534E] mb-1">
                      Swiggy URL
                    </label>
                    <input
                      type="url"
                      value={form.swiggyUrl}
                      onChange={(e) =>
                        setForm({ ...form, swiggyUrl: e.target.value })
                      }
                      placeholder="https://www.swiggy.com/..."
                      className="w-full h-9 px-3 rounded-lg border border-stone-300 bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#57534E] mb-1">
                      Restaurant Official Website URL
                    </label>
                    <input
                      type="url"
                      value={form.officialWebsiteUrl}
                      onChange={(e) =>
                        setForm({ ...form, officialWebsiteUrl: e.target.value })
                      }
                      placeholder="https://..."
                      className="w-full h-9 px-3 rounded-lg border border-stone-300 bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#57534E] mb-1">
                      Direct Online Ordering URL
                    </label>
                    <input
                      type="url"
                      value={form.onlineOrderingUrl}
                      onChange={(e) =>
                        setForm({ ...form, onlineOrderingUrl: e.target.value })
                      }
                      placeholder="https://order...."
                      className="w-full h-9 px-3 rounded-lg border border-stone-300 bg-white text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Verified & Spotlight Flags */}
              <div className="p-4 rounded-xl bg-[#FFF7ED] space-y-3">
                <div className="flex flex-wrap items-center gap-5 text-xs font-semibold text-[#7C2D12]">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.isVerified}
                      onChange={(e) =>
                        setForm({ ...form, isVerified: e.target.checked })
                      }
                      className="accent-[#F97316]"
                    />
                    Verified Venue
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.isFeatured}
                      onChange={(e) =>
                        setForm({ ...form, isFeatured: e.target.checked })
                      }
                      className="accent-[#F97316]"
                    />
                    Featured on Home
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.isTrending}
                      onChange={(e) =>
                        setForm({ ...form, isTrending: e.target.checked })
                      }
                      className="accent-[#F97316]"
                    />
                    Trending
                  </label>
                </div>

                {form.isVerified && (
                  <div className="pt-1">
                    <label className="block text-xs font-semibold text-[#57534E] mb-1">
                      Verified Opening Hours
                    </label>
                    <input
                      type="text"
                      value={form.openingHours}
                      onChange={(e) =>
                        setForm({ ...form, openingHours: e.target.value })
                      }
                      placeholder="10:00 AM – 10:30 PM"
                      className="w-full h-9 px-3 rounded-lg border border-stone-300 bg-white text-sm"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-sm font-semibold text-[#57534E]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {saving
                    ? 'Saving...'
                    : editingId
                      ? 'Save Changes'
                      : 'Create Food Place'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Approved Locality Modal */}
      {editingArea && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-stone-200">
              <h2 className="font-display text-2xl font-semibold text-[#292524]">
                Edit Locality: {editingArea.areaName}
              </h2>
              <button
                type="button"
                onClick={() => setEditingArea(null)}
                className="p-2 text-stone-500 hover:text-[#292524]"
                aria-label="Close locality editor"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveEditedArea(e)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#7C2D12] mb-1">
                    Locality Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editingArea.areaName}
                    onChange={(e) =>
                      setEditingArea({ ...editingArea, areaName: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#7C2D12] mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    required
                    value={editingArea.city}
                    onChange={(e) =>
                      setEditingArea({ ...editingArea, city: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#7C2D12] mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  required
                  value={editingArea.description}
                  onChange={(e) =>
                    setEditingArea({ ...editingArea, description: e.target.value })
                  }
                  className="w-full p-3 rounded-lg border border-stone-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#7C2D12] mb-1">
                  Address
                </label>
                <input
                  type="text"
                  required
                  value={editingArea.address}
                  onChange={(e) =>
                    setEditingArea({ ...editingArea, address: e.target.value })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    Avg Budget (₹)
                  </label>
                  <input
                    type="number"
                    value={editingArea.avgBudget}
                    onChange={(e) =>
                      setEditingArea({
                        ...editingArea,
                        avgBudget: Number(e.target.value) || 400,
                      })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    Latitude
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={editingArea.latitude}
                    onChange={(e) =>
                      setEditingArea({
                        ...editingArea,
                        latitude: Number(e.target.value),
                      })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    Longitude
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={editingArea.longitude}
                    onChange={(e) =>
                      setEditingArea({
                        ...editingArea,
                        longitude: Number(e.target.value),
                      })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setEditingArea(null)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-sm font-semibold text-[#57534E]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingArea}
                  className="px-5 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold disabled:opacity-60"
                >
                  {savingArea ? 'Saving...' : 'Save Locality'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customize Cover Image Modal for Food Place Form */}
      <CoverImageCustomizerModal
        isOpen={showPlaceCoverModal}
        onClose={() => setShowPlaceCoverModal(false)}
        title={form.name || 'Food Place Cover Image'}
        subtitle="Upload from Camera Roll, File Picker, or Take a Photo"
        currentImageUrl={previewImageSrc}
        onSaved={(newUrl) => {
          setForm((prev) => ({ ...prev, customImageUrl: newUrl }));
        }}
      />

      {/* Customize Cover Image Modal for Approved Localities */}
      {customizingAreaCover && (
        <CoverImageCustomizerModal
          isOpen={Boolean(customizingAreaCover)}
          onClose={() => setCustomizingAreaCover(null)}
          title={customizingAreaCover.areaName}
          subtitle="Admin · Updates cover photo for all visitors"
          currentImageUrl={customizingAreaCover.imageUrl}
          entityType="area"
          entityId={customizingAreaCover.id}
          onSaved={() => {
            void loadAdminData();
            onPlacesMutated();
          }}
        />
      )}
    </div>
  );
}
