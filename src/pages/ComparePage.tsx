import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Check,
  Compass,
  ExternalLink,
  Heart,
  Loader2,
  MapPin,
  Plus,
  RotateCcw,
  Scale,
  Search,
  Sliders,
  Sparkles,
  Star,
  Trash2,
  Utensils,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { api } from '../lib/api.ts';
import {
  ATMOSPHERE_OPTIONS,
  CUISINE_OPTIONS,
  FOOD_CATEGORIES,
  getGoogleMapsDirectionsUrl,
  type ComparisonPreferences,
  type ComparisonResponse,
  type ComparisonWeights,
  type FoodPlace,
  type LocalityItem,
} from '../types.ts';

interface ComparePageProps {
  allPlaces: FoodPlace[];
  localities: LocalityItem[];
  selectedPlaceIds: number[];
  onSetCompareIds: (ids: number[]) => void;
  onRemoveFromCompare: (id: number) => void;
  onOpenPlace: (slug: string) => void;
  onFindMorePlaces: () => void;
  onOpenCreateLocality: () => void;
}

const DEFAULT_WEIGHTS: ComparisonWeights = {
  taste: 30,
  price: 25,
  preference: 25,
  ratings: 10,
  location: 10,
};

const DEFAULT_PREFERENCES: ComparisonPreferences = {
  budgetPerPerson: 500,
  peopleCount: 2,
  dietaryPreference: 'Any',
  cuisine: 'Any',
  categories: [],
  craving: '',
  preferredLocality: 'All Delhi',
  atmosphere: 'Any',
};

const CREATE_LOCALITY_SENTINEL = '__CREATE_NEW_LOCALITY__';

export function ComparePage({
  allPlaces,
  localities,
  selectedPlaceIds,
  onSetCompareIds,
  onRemoveFromCompare,
  onOpenPlace,
  onFindMorePlaces,
  onOpenCreateLocality,
}: ComparePageProps) {
  const { favoriteIds, toggleFavorite, getEffectiveCoverUrl } = useAuth();

  const [preferences, setPreferences] =
    useState<ComparisonPreferences>(DEFAULT_PREFERENCES);
  const [weights, setWeights] = useState<ComparisonWeights>(DEFAULT_WEIGHTS);
  const [showWeightsPanel, setShowWeightsPanel] = useState(false);

  const [placeSearch, setPlaceSearch] = useState('');
  const [result, setResult] = useState<ComparisonResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedPlaces = useMemo(
    () =>
      selectedPlaceIds
        .map((id) => allPlaces.find((p) => p.id === id))
        .filter((p): p is FoodPlace => Boolean(p)),
    [selectedPlaceIds, allPlaces]
  );

  const availableToAdd = useMemo(() => {
    const q = placeSearch.trim().toLowerCase();
    return allPlaces
      .filter((p) => !selectedPlaceIds.includes(p.id))
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.locality.toLowerCase().includes(q) ||
          p.cuisine.toLowerCase().includes(q) ||
          p.famousDishes.some((d) => d.toLowerCase().includes(q))
        );
      })
      .slice(0, 12);
  }, [allPlaces, selectedPlaceIds, placeSearch]);

  const runComparison = useCallback(
    async (
      ids: number[],
      prefs: ComparisonPreferences,
      wts: ComparisonWeights
    ) => {
      if (ids.length < 2) {
        setResult(null);
        setError(null);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await api.compareFoodPlaces({
          placeIds: ids,
          preferences: prefs,
          weights: wts,
        });
        setResult(res);
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to compare selected places right now.'
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (selectedPlaceIds.length >= 2) {
      void runComparison(selectedPlaceIds, preferences, weights);
    } else {
      setResult(null);
    }
    // Only auto-trigger when selected place IDs change; users click "Update Comparison" for preference/weight edits
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPlaceIds.join(',')]);

  const handleAddPlace = (placeId: number) => {
    if (selectedPlaceIds.length >= 4 || selectedPlaceIds.includes(placeId)) return;
    onSetCompareIds([...selectedPlaceIds, placeId]);
    setPlaceSearch('');
  };

  const toggleCategory = (cat: string) => {
    setPreferences((prev) => ({
      ...prev,
      categories: prev.categories.includes(cat)
        ? prev.categories.filter((c) => c !== cat)
        : [...prev.categories, cat],
    }));
  };

  const weightSum =
    weights.taste +
    weights.price +
    weights.preference +
    weights.ratings +
    weights.location;

  const normalizedWeightPct = (val: number) =>
    weightSum > 0 ? Math.round((val / weightSum) * 100) : 0;

  // Example smart preset comparisons
  const applyExampleComparison = (
    presetKey: 'momos' | 'kamla-veg' | 'street-500' | 'value'
  ) => {
    let matched: FoodPlace[] = [];
    let nextPrefs: ComparisonPreferences = { ...DEFAULT_PREFERENCES };
    let nextWeights: ComparisonWeights = { ...DEFAULT_WEIGHTS };

    if (presetKey === 'momos') {
      matched = allPlaces
        .filter(
          (p) =>
            p.estimatedPricePerPerson <= 350 &&
            (p.categories.some((c) => c.toLowerCase().includes('momo')) ||
              p.famousDishes.some((d) => d.toLowerCase().includes('momo')) ||
              p.cuisine.toLowerCase().includes('tibetan') ||
              p.cuisine.toLowerCase().includes('chinese'))
        )
        .sort((a, b) => a.estimatedPricePerPerson - b.estimatedPricePerPerson)
        .slice(0, 3);
      nextPrefs = {
        ...DEFAULT_PREFERENCES,
        budgetPerPerson: 300,
        categories: ['Momos', 'Street Food'],
        craving: 'momos',
      };
    } else if (presetKey === 'kamla-veg') {
      matched = allPlaces
        .filter(
          (p) =>
            p.locality.toLowerCase().includes('kamla nagar') &&
            (p.dietaryType.toLowerCase().includes('veg') ||
              p.dietaryType.toLowerCase() === 'both')
        )
        .slice(0, 4);
      if (matched.length < 2) {
        matched = allPlaces
          .filter((p) => p.dietaryType.toLowerCase().includes('veg'))
          .slice(0, 3);
      }
      nextPrefs = {
        ...DEFAULT_PREFERENCES,
        preferredLocality: 'Kamla Nagar',
        dietaryPreference: 'Vegetarian',
        budgetPerPerson: 400,
      };
    } else if (presetKey === 'street-500') {
      matched = allPlaces
        .filter(
          (p) =>
            p.estimatedPricePerPerson <= 500 &&
            p.categories.some(
              (c) =>
                c.toLowerCase().includes('street') ||
                c.toLowerCase().includes('chaat')
            )
        )
        .slice(0, 4);
      nextPrefs = {
        ...DEFAULT_PREFERENCES,
        budgetPerPerson: 500,
        categories: ['Street Food', 'Chaat'],
        craving: 'chaat',
      };
    } else {
      matched = [...allPlaces]
        .sort(
          (a, b) =>
            b.popularityScore / Math.max(100, b.estimatedPricePerPerson) -
            a.popularityScore / Math.max(100, a.estimatedPricePerPerson)
        )
        .slice(0, 3);
      nextPrefs = {
        ...DEFAULT_PREFERENCES,
        budgetPerPerson: 450,
      };
      nextWeights = {
        taste: 25,
        price: 40,
        preference: 15,
        ratings: 10,
        location: 10,
      };
    }

    if (matched.length < 2) {
      matched = allPlaces.slice(0, Math.min(3, allPlaces.length));
    }

    const ids = matched.map((m) => m.id);
    setPreferences(nextPrefs);
    setWeights(nextWeights);
    onSetCompareIds(ids);
    void runComparison(ids, nextPrefs, nextWeights);
  };

  const getWinnerBadges = (placeId: number) => {
    if (!result) return [];
    const h = result.highlights;
    const labels: Array<{ label: string; tone: string }> = [];
    if (h.bestMatchPlaceId === placeId) {
      labels.push({
        label: 'Best Match for Your Preferences',
        tone: 'bg-[#F97316] text-white',
      });
    }
    if (h.bestBudgetPlaceId === placeId) {
      labels.push({
        label: 'Best Budget Option',
        tone: 'bg-emerald-700 text-white',
      });
    }
    if (h.bestValuePlaceId === placeId) {
      labels.push({
        label: 'Best Value for Money',
        tone: 'bg-[#7C2D12] text-white',
      });
    }
    if (h.highestRatedPlaceId === placeId) {
      labels.push({
        label: 'Highest Customer Rating',
        tone: 'bg-amber-600 text-white',
      });
    }
    if (h.bestTastePlaceId === placeId) {
      labels.push({
        label: 'Best Taste Feedback',
        tone: 'bg-rose-700 text-white',
      });
    }
    return labels;
  };

  const findPlaceName = (id: number | null) =>
    result?.items.find((i) => i.place.id === id)?.place.name || null;

  return (
    <div className="min-h-screen bg-[#FFF7ED] pb-20">
      {/* Editorial Hero Header */}
      <section className="border-b border-[#7C2D12]/10 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#EA580C]">
                Smart Side-by-Side Comparison
              </p>
              <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-[#292524] tracking-tight mt-2">
                Compare Food Places
              </h1>
              <p className="text-base text-[#292524]/75 mt-3 leading-relaxed">
                Select 2 to 4 Delhi eateries, enter your budget, cravings, and dietary preferences, and weigh taste feedback, value for money, and verified ratings side by side.
              </p>
            </div>

            <button
              type="button"
              onClick={onFindMorePlaces}
              className="self-start lg:self-end px-4 py-2.5 rounded-xl border border-[#7C2D12]/20 bg-[#FFF7ED] hover:border-[#F97316] text-sm font-semibold text-[#7C2D12] inline-flex items-center gap-2 transition cursor-pointer"
            >
              <Compass className="w-4 h-4 text-[#F97316]" />
              Find More Places
            </button>
          </div>

          {/* Example Quick-Compare Searches */}
          <div className="mt-8 pt-6 border-t border-[#7C2D12]/10">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#7C2D12]/70 mb-3">
              Try a Quick Comparison
            </p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => applyExampleComparison('momos')}
                className="px-3.5 py-2 rounded-xl bg-[#FFF7ED] border border-[#7C2D12]/15 hover:border-[#F97316] text-xs font-medium text-[#292524] transition cursor-pointer"
              >
                Compare the best momos places under ₹300
              </button>
              <button
                type="button"
                onClick={() => applyExampleComparison('kamla-veg')}
                className="px-3.5 py-2 rounded-xl bg-[#FFF7ED] border border-[#7C2D12]/15 hover:border-[#F97316] text-xs font-medium text-[#292524] transition cursor-pointer"
              >
                Compare vegetarian restaurants in Kamla Nagar
              </button>
              <button
                type="button"
                onClick={() => applyExampleComparison('street-500')}
                className="px-3.5 py-2 rounded-xl bg-[#FFF7ED] border border-[#7C2D12]/15 hover:border-[#F97316] text-xs font-medium text-[#292524] transition cursor-pointer"
              >
                Compare street-food places under ₹500
              </button>
              <button
                type="button"
                onClick={() => applyExampleComparison('value')}
                className="px-3.5 py-2 rounded-xl bg-[#FFF7ED] border border-[#7C2D12]/15 hover:border-[#F97316] text-xs font-medium text-[#292524] transition cursor-pointer"
              >
                Find the best value-for-money food place
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-8">
        {/* Step 1: Select 2-4 Places */}
        <section className="bg-white rounded-3xl border border-[#7C2D12]/12 shadow-sm p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#292524]">
                1. Selected Food Places ({selectedPlaces.length}/4)
              </h2>
              <p className="text-xs text-[#292524]/65 mt-0.5">
                Pick between 2 and 4 restaurants, cafés, or street-food icons to compare.
              </p>
            </div>
            {selectedPlaces.length > 0 && (
              <button
                type="button"
                onClick={() => onSetCompareIds([])}
                className="text-xs font-semibold text-[#7C2D12]/70 hover:text-red-700 cursor-pointer"
              >
                Clear All
              </button>
            )}
          </div>

          {/* 4 Slot Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {selectedPlaces.map((place) => {
              const cover = getEffectiveCoverUrl(
                'food_place',
                place.id,
                place.imageUrl
              );
              return (
                <div
                  key={place.id}
                  className="rounded-2xl border border-[#7C2D12]/15 bg-[#FFF7ED]/50 overflow-hidden flex flex-col"
                >
                  <div className="relative h-28 bg-[#292524]">
                    <img
                      src={cover}
                      alt={place.name}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => onRemoveFromCompare(place.id)}
                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-white/95 text-[#292524] hover:text-red-700 flex items-center justify-center shadow cursor-pointer"
                      aria-label={`Remove ${place.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="p-3.5 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="font-serif text-base font-semibold text-[#292524] leading-snug">
                        {place.name}
                      </p>
                      <p className="text-xs text-[#292524]/65 mt-0.5">
                        {place.locality} · ₹{place.estimatedPricePerPerson}/person
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}

            {selectedPlaces.length < 4 && (
              <div className="rounded-2xl border border-dashed border-[#7C2D12]/25 bg-[#FFF7ED]/30 p-4 flex flex-col justify-center gap-2.5 min-h-[168px]">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#7C2D12]/50 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={placeSearch}
                    onChange={(e) => setPlaceSearch(e.target.value)}
                    placeholder="Search place, area or dish..."
                    className="w-full rounded-xl border border-[#7C2D12]/20 bg-white pl-9 pr-3 py-2 text-xs text-[#292524] focus:outline-none focus:border-[#F97316]"
                  />
                </div>
                <div className="max-h-32 overflow-y-auto space-y-1 pr-0.5">
                  {availableToAdd.length === 0 ? (
                    <p className="text-xs text-[#292524]/55 text-center py-2">
                      No matching spots found.
                    </p>
                  ) : (
                    availableToAdd.map((place) => (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => handleAddPlace(place.id)}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white border border-transparent hover:border-[#7C2D12]/15 flex items-center justify-between gap-2 transition cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#292524] truncate">
                            {place.name}
                          </p>
                          <p className="text-[11px] text-[#292524]/60 truncate">
                            {place.locality} · ₹{place.estimatedPricePerPerson}
                          </p>
                        </div>
                        <Plus className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Step 2: Personalized Requirements & Weight Sliders */}
        <section className="bg-white rounded-3xl border border-[#7C2D12]/12 shadow-sm p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#292524]">
                2. Your Preferences & Scoring Weights
              </h2>
              <p className="text-xs text-[#292524]/65 mt-0.5">
                Tell us your budget, cravings, and group size so we calculate accurate preference matches and total costs.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowWeightsPanel((prev) => !prev)}
              className="px-3.5 py-2 rounded-xl border border-[#7C2D12]/20 bg-[#FFF7ED] text-xs font-semibold text-[#7C2D12] hover:border-[#F97316] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5 text-[#F97316]" />
              {showWeightsPanel ? 'Hide Scoring Weights' : 'Adjust Scoring Weights'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Locality dropdown with + Create New Locality */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#7C2D12] mb-1.5">
                Preferred Locality
              </label>
              <select
                value={preferences.preferredLocality}
                onChange={(e) => {
                  if (e.target.value === CREATE_LOCALITY_SENTINEL) {
                    onOpenCreateLocality();
                    return;
                  }
                  setPreferences((prev) => ({
                    ...prev,
                    preferredLocality: e.target.value,
                  }));
                }}
                className="w-full rounded-xl border border-[#7C2D12]/20 bg-white px-3.5 py-2.5 text-sm text-[#292524] focus:outline-none focus:border-[#F97316]"
              >
                <option value="All Delhi">All Delhi</option>
                {localities.map((loc) => (
                  <option key={loc.id} value={loc.name}>
                    {loc.name}
                  </option>
                ))}
                <option value={CREATE_LOCALITY_SENTINEL}>
                  + Create New Locality
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#7C2D12] mb-1.5">
                Budget per Person (₹)
              </label>
              <input
                type="number"
                min={50}
                max={25000}
                step={50}
                value={preferences.budgetPerPerson}
                onChange={(e) =>
                  setPreferences((prev) => ({
                    ...prev,
                    budgetPerPerson: Number(e.target.value) || 500,
                  }))
                }
                className="w-full rounded-xl border border-[#7C2D12]/20 px-3.5 py-2.5 text-sm tabular-nums text-[#292524] focus:outline-none focus:border-[#F97316]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#7C2D12] mb-1.5">
                Number of People
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={preferences.peopleCount}
                onChange={(e) =>
                  setPreferences((prev) => ({
                    ...prev,
                    peopleCount: Math.max(1, Number(e.target.value) || 1),
                  }))
                }
                className="w-full rounded-xl border border-[#7C2D12]/20 px-3.5 py-2.5 text-sm tabular-nums text-[#292524] focus:outline-none focus:border-[#F97316]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#7C2D12] mb-1.5">
                Dietary Preference
              </label>
              <select
                value={preferences.dietaryPreference}
                onChange={(e) =>
                  setPreferences((prev) => ({
                    ...prev,
                    dietaryPreference: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-[#7C2D12]/20 bg-white px-3.5 py-2.5 text-sm text-[#292524] focus:outline-none focus:border-[#F97316]"
              >
                <option value="Any">Any (Veg & Non-Veg)</option>
                <option value="Vegetarian">Pure Vegetarian / Veg-friendly</option>
                <option value="Non-vegetarian">Non-Vegetarian</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#7C2D12] mb-1.5">
                Preferred Cuisine
              </label>
              <select
                value={preferences.cuisine}
                onChange={(e) =>
                  setPreferences((prev) => ({
                    ...prev,
                    cuisine: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-[#7C2D12]/20 bg-white px-3.5 py-2.5 text-sm text-[#292524] focus:outline-none focus:border-[#F97316]"
              >
                {CUISINE_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#7C2D12] mb-1.5">
                Atmosphere
              </label>
              <select
                value={preferences.atmosphere}
                onChange={(e) =>
                  setPreferences((prev) => ({
                    ...prev,
                    atmosphere: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-[#7C2D12]/20 bg-white px-3.5 py-2.5 text-sm text-[#292524] focus:outline-none focus:border-[#F97316]"
              >
                {ATMOSPHERE_OPTIONS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#7C2D12] mb-1.5">
                Specific Food Craving
              </label>
              <input
                type="text"
                value={preferences.craving}
                onChange={(e) =>
                  setPreferences((prev) => ({
                    ...prev,
                    craving: e.target.value,
                  }))
                }
                placeholder="e.g., momos, chole bhature, jalebi, kebabs, cold coffee..."
                className="w-full rounded-xl border border-[#7C2D12]/20 px-3.5 py-2.5 text-sm text-[#292524] focus:outline-none focus:border-[#F97316]"
              />
            </div>
          </div>

          {/* Category Preferences */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#7C2D12] mb-2">
              Preferred Food Categories
            </p>
            <div className="flex flex-wrap gap-1.5">
              {FOOD_CATEGORIES.map((cat) => {
                const active = preferences.categories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                      active
                        ? 'bg-[#7C2D12] text-white border-[#7C2D12]'
                        : 'bg-white text-[#292524]/80 border-[#7C2D12]/15 hover:border-[#F97316]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Adjustable Weighted Scoring System */}
          {showWeightsPanel && (
            <div className="rounded-2xl bg-[#FFF7ED] border border-[#7C2D12]/15 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#7C2D12]">
                    Weighted Scoring Priorities (Auto-Normalized to 100%)
                  </h3>
                  <p className="text-xs text-[#292524]/65">
                    Default: Taste 30% · Price & Value 25% · Preferences 25% · Customer Ratings 10% · Location 10%
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWeights(DEFAULT_WEIGHTS)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-[#7C2D12]/20 text-xs font-semibold text-[#7C2D12] hover:border-[#F97316] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Defaults
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {(
                  [
                    ['taste', 'Taste & Food Quality'],
                    ['price', 'Price & Value'],
                    ['preference', 'Personal Preference Match'],
                    ['ratings', 'Customer Ratings'],
                    ['location', 'Location & Convenience'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#292524]">{label}</span>
                      <span className="font-bold text-[#EA580C] tabular-nums">
                        {normalizedWeightPct(weights[key])}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      step={5}
                      value={weights[key]}
                      onChange={(e) =>
                        setWeights((prev) => ({
                          ...prev,
                          [key]: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[#F97316]"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#7C2D12]/10">
            <p className="text-xs text-[#292524]/65">
              Estimated group budget:{' '}
              <strong className="text-[#7C2D12] tabular-nums">
                ₹{(preferences.budgetPerPerson * preferences.peopleCount).toLocaleString('en-IN')}
              </strong>{' '}
              for {preferences.peopleCount}{' '}
              {preferences.peopleCount === 1 ? 'person' : 'people'}
            </p>
            <button
              type="button"
              disabled={selectedPlaceIds.length < 2 || loading}
              onClick={() =>
                void runComparison(selectedPlaceIds, preferences, weights)
              }
              className="px-6 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-45 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Scale className="w-4 h-4" />
              )}
              {result ? 'Update Comparison' : 'Compare Selected Places'}
            </button>
          </div>
        </section>

        {error && (
          <div className="rounded-2xl bg-red-50 border border-red-200 px-5 py-4 text-sm text-red-700 font-medium">
            {error}
          </div>
        )}

        {/* Empty / Prompt State when fewer than 2 places selected */}
        {selectedPlaces.length < 2 && (
          <section className="bg-white rounded-3xl border border-[#7C2D12]/12 p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF7ED] border border-[#F97316]/25 flex items-center justify-center mx-auto">
              <Scale className="w-6 h-6 text-[#F97316]" />
            </div>
            <h3 className="font-serif text-2xl font-semibold text-[#292524]">
              Select at least 2 food places to start comparing
            </h3>
            <p className="text-sm text-[#292524]/65 max-w-lg mx-auto">
              Use the search box above, try one of our quick comparisons, or click &ldquo;Compare&rdquo; on any food place card across Flavor Fiesta.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => applyExampleComparison('street-500')}
                className="px-5 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold cursor-pointer"
              >
                Try Street Food Under ₹500
              </button>
              <button
                type="button"
                onClick={onFindMorePlaces}
                className="px-5 py-2.5 rounded-xl border border-[#7C2D12]/20 bg-white hover:bg-[#FFF7ED] text-[#7C2D12] text-sm font-semibold cursor-pointer"
              >
                Browse All Delhi Places
              </button>
            </div>
          </section>
        )}

        {/* Loading State */}
        {loading && selectedPlaces.length >= 2 && (
          <div className="bg-white rounded-3xl border border-[#7C2D12]/12 p-12 text-center space-y-3">
            <Loader2 className="w-8 h-8 text-[#F97316] animate-spin mx-auto" />
            <p className="text-sm font-medium text-[#7C2D12]">
              Comparing taste feedback, prices, preferences, and verified ratings...
            </p>
          </div>
        )}

        {/* Comparison Results */}
        {result && !loading && (
          <div className="space-y-8">
            {/* Highlights Summary Strip */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              <div className="bg-white rounded-2xl border border-[#F97316]/30 p-4 shadow-sm">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#EA580C] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Best Match for You
                </p>
                <p className="font-serif text-lg font-semibold text-[#292524] mt-1.5">
                  {findPlaceName(result.highlights.bestMatchPlaceId) || '—'}
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-[#7C2D12]/12 p-4 shadow-sm">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5" />
                  Best Budget Option
                </p>
                <p className="font-serif text-lg font-semibold text-[#292524] mt-1.5">
                  {findPlaceName(result.highlights.bestBudgetPlaceId) || '—'}
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-[#7C2D12]/12 p-4 shadow-sm">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7C2D12] flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5" />
                  Best Value for Money
                </p>
                <p className="font-serif text-lg font-semibold text-[#292524] mt-1.5">
                  {findPlaceName(result.highlights.bestValuePlaceId) || '—'}
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-[#7C2D12]/12 p-4 shadow-sm">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5" />
                  Highest Customer Rating
                </p>
                <p className="font-serif text-lg font-semibold text-[#292524] mt-1.5">
                  {findPlaceName(result.highlights.highestRatedPlaceId) ||
                    'Not enough ratings'}
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-[#7C2D12]/12 p-4 shadow-sm">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-700 flex items-center gap-1.5">
                  <Utensils className="w-3.5 h-3.5" />
                  Best Taste Feedback
                </p>
                <p className="font-serif text-lg font-semibold text-[#292524] mt-1.5">
                  {findPlaceName(result.highlights.bestTastePlaceId) ||
                    'Insufficient data'}
                </p>
              </div>
            </section>

            {/* Strict Honesty Transparency Note */}
            <div className="rounded-2xl bg-white border border-[#7C2D12]/12 px-5 py-3.5 text-xs text-[#292524]/75 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong className="text-[#7C2D12]">Transparent Scoring:</strong>{' '}
                Google Ratings, Flavor Fiesta Community Ratings, and Internal Comparison Scores are kept strictly separate. Taste scores are only calculated when real verified customer feedback exists.
              </span>
              <span className="text-[#7C2D12] font-medium tabular-nums">
                Weights: Taste {result.weights.taste}% · Price {result.weights.price}% · Match {result.weights.preference}% · Ratings {result.weights.ratings}% · Location {result.weights.location}%
              </span>
            </div>

            {/* Side-by-Side Comparison Table */}
            <section className="bg-white rounded-3xl border border-[#7C2D12]/15 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[720px]">
                  <thead>
                    <tr className="border-b border-[#7C2D12]/12 align-top">
                      <th className="w-52 p-5 bg-[#FFF7ED]/70 text-xs font-semibold uppercase tracking-[0.14em] text-[#7C2D12] sticky left-0 z-10 border-r border-[#7C2D12]/10">
                        Comparison Criteria
                      </th>
                      {result.items.map((item) => {
                        const cover = getEffectiveCoverUrl(
                          'food_place',
                          item.place.id,
                          item.place.imageUrl
                        );
                        const badges = getWinnerBadges(item.place.id);
                        return (
                          <th
                            key={item.place.id}
                            className="p-5 align-top border-r last:border-r-0 border-[#7C2D12]/10 min-w-[230px]"
                          >
                            <div className="space-y-3">
                              <div className="aspect-[16/10] rounded-2xl overflow-hidden bg-[#292524]">
                                <img
                                  src={cover}
                                  alt={item.place.name}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div>
                                <button
                                  type="button"
                                  onClick={() => onOpenPlace(item.place.slug)}
                                  className="font-serif text-xl font-semibold text-[#292524] hover:text-[#EA580C] text-left transition cursor-pointer"
                                >
                                  {item.place.name}
                                </button>
                                <p className="text-xs text-[#292524]/65 font-normal mt-0.5">
                                  {item.place.locality} · {item.place.cuisine}
                                </p>
                              </div>
                              {badges.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {badges.map((b) => (
                                    <span
                                      key={b.label}
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-semibold tracking-wide ${b.tone}`}
                                    >
                                      {b.label}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[#7C2D12]/10 text-sm">
                    {/* Row 1: Internal Weighted Comparison Score */}
                    <tr className="bg-[#FFF7ED]/35">
                      <td className="p-5 font-semibold text-[#7C2D12] bg-[#FFF7ED]/70 sticky left-0 border-r border-[#7C2D12]/10">
                        <p>Internal Comparison Score</p>
                        <p className="text-[11px] font-normal text-[#292524]/60 mt-0.5">
                          Weighted by your selected priorities
                        </p>
                      </td>
                      {result.items.map((item) => (
                        <td
                          key={item.place.id}
                          className="p-5 border-r last:border-r-0 border-[#7C2D12]/10"
                        >
                          <div className="flex items-baseline gap-1.5">
                            <span className="font-serif text-3xl font-bold text-[#EA580C] tabular-nums">
                              {item.overallComparisonScore}
                            </span>
                            <span className="text-xs text-[#292524]/60">/ 100</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[#7C2D12]/10 overflow-hidden mt-2">
                            <div
                              className="h-full bg-[#F97316]"
                              style={{ width: `${item.overallComparisonScore}%` }}
                            />
                          </div>
                          <p className="text-[11px] text-[#292524]/60 mt-1.5 tabular-nums">
                            Based on {item.scoredWeightCoverage}% weight with verified data
                          </p>
                        </td>
                      ))}
                    </tr>

                    {/* Row 2: Taste & Food Quality */}
                    <tr>
                      <td className="p-5 font-semibold text-[#292524] bg-[#FFF7ED]/50 sticky left-0 border-r border-[#7C2D12]/10 align-top">
                        <p>Taste & Food Quality</p>
                        <p className="text-[11px] font-normal text-[#292524]/60 mt-0.5">
                          Only scored when sufficient customer feedback exists
                        </p>
                      </td>
                      {result.items.map((item) => (
                        <td
                          key={item.place.id}
                          className="p-5 border-r last:border-r-0 border-[#7C2D12]/10 align-top space-y-2"
                        >
                          {item.tasteDataAvailable && item.tasteScore !== null ? (
                            <div>
                              <span className="text-lg font-bold text-[#292524] tabular-nums">
                                {item.tasteScore}/100
                              </span>
                              <p className="text-xs text-[#292524]/70 mt-1">
                                {item.tasteSummary}
                              </p>
                            </div>
                          ) : (
                            <p className="text-xs font-medium text-[#292524]/60">
                              Insufficient feedback — no fabricated score
                            </p>
                          )}

                          {item.tasteFeedback.length > 0 && (
                            <div className="space-y-1.5 pt-1">
                              {item.tasteFeedback.slice(0, 2).map((fb, idx) => (
                                <div
                                  key={idx}
                                  className="rounded-xl bg-[#FFF7ED]/70 border border-[#7C2D12]/10 p-2.5 text-xs"
                                >
                                  <p className="font-semibold text-[#7C2D12]">
                                    {fb.authorName} · {fb.rating}/5 ({fb.source})
                                  </p>
                                  <p className="text-[#292524]/75 mt-0.5 line-clamp-2">
                                    &ldquo;{fb.text}&rdquo;
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      ))}
                    </tr>

                    {/* Row 3: Price & Value for Money */}
                    <tr>
                      <td className="p-5 font-semibold text-[#292524] bg-[#FFF7ED]/50 sticky left-0 border-r border-[#7C2D12]/10 align-top">
                        <p>Price & Value for Money</p>
                        <p className="text-[11px] font-normal text-[#292524]/60 mt-0.5">
                          Per person, min–max, and group total
                        </p>
                      </td>
                      {result.items.map((item) => (
                        <td
                          key={item.place.id}
                          className="p-5 border-r last:border-r-0 border-[#7C2D12]/10 align-top space-y-1.5 tabular-nums"
                        >
                          <p className="text-lg font-bold text-[#292524]">
                            ₹{item.place.estimatedPricePerPerson}{' '}
                            <span className="text-xs font-normal text-[#292524]/60">
                              / person
                            </span>
                          </p>
                          <p className="text-xs text-[#292524]/70">
                            Range: ₹{item.place.minPrice} – ₹{item.place.maxPrice}
                          </p>
                          <p className="text-xs text-[#7C2D12] font-semibold">
                            Group Total ({result.preferences.peopleCount}): ₹
                            {item.estimatedTotalForGroup.toLocaleString('en-IN')}
                          </p>
                          <p
                            className={`text-xs font-semibold ${
                              item.budgetSuitability === 'Well Within Budget' ||
                              item.budgetSuitability === 'Fits Budget'
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {item.budgetSuitability}
                          </p>
                          <p className="text-xs text-[#292524]/75 pt-1">
                            Value Score:{' '}
                            <strong className="text-[#292524]">
                              {item.priceValueScore}/100
                            </strong>
                          </p>
                        </td>
                      ))}
                    </tr>

                    {/* Row 4: Preference Match & Dietary */}
                    <tr>
                      <td className="p-5 font-semibold text-[#292524] bg-[#FFF7ED]/50 sticky left-0 border-r border-[#7C2D12]/10 align-top">
                        <p>Preference Match</p>
                        <p className="text-[11px] font-normal text-[#292524]/60 mt-0.5">
                          Dietary, cuisine, categories & cravings
                        </p>
                      </td>
                      {result.items.map((item) => (
                        <td
                          key={item.place.id}
                          className="p-5 border-r last:border-r-0 border-[#7C2D12]/10 align-top space-y-2"
                        >
                          <p className="text-lg font-bold text-[#EA580C] tabular-nums">
                            {item.preferenceMatchScore}%
                          </p>
                          <p className="text-xs text-[#292524]/80">
                            <strong>Dietary:</strong> {item.place.dietaryType}
                          </p>
                          <p className="text-xs text-[#292524]/70">
                            {item.place.categories.join(' · ')}
                          </p>
                          {item.matchedPreferredDishes.length > 0 && (
                            <p className="text-xs text-emerald-700 font-medium">
                              Matches craving: {item.matchedPreferredDishes.join(', ')}
                            </p>
                          )}
                          <ul className="space-y-1 pt-1">
                            {item.preferenceNotes.slice(0, 3).map((note, idx) => (
                              <li
                                key={idx}
                                className="text-[11px] text-[#292524]/70 flex items-start gap-1.5"
                              >
                                <Check className="w-3 h-3 text-[#F97316] shrink-0 mt-0.5" />
                                <span>{note}</span>
                              </li>
                            ))}
                          </ul>
                        </td>
                      ))}
                    </tr>

                    {/* Row 5: Google Rating (Strictly Separate) */}
                    <tr>
                      <td className="p-5 font-semibold text-[#292524] bg-[#FFF7ED]/50 sticky left-0 border-r border-[#7C2D12]/10 align-top">
                        <p>Google Rating</p>
                        <p className="text-[11px] font-normal text-[#292524]/60 mt-0.5">
                          Official Google Maps data (separate)
                        </p>
                      </td>
                      {result.items.map((item) => (
                        <td
                          key={item.place.id}
                          className="p-5 border-r last:border-r-0 border-[#7C2D12]/10 align-top space-y-1.5"
                        >
                          {item.googleRating !== null ? (
                            <>
                              <p className="text-base font-bold text-[#292524] tabular-nums inline-flex items-center gap-1">
                                <Star className="w-4 h-4 text-[#F97316] fill-[#F97316]" />
                                {item.googleRating.toFixed(1)}/5
                              </p>
                              <p className="text-xs text-[#292524]/70 tabular-nums">
                                {item.googleReviewCount
                                  ? `Based on ${item.googleReviewCount.toLocaleString('en-IN')} Google reviews`
                                  : 'Google Maps listing'}
                              </p>
                            </>
                          ) : (
                            <p className="text-xs text-[#292524]/60">
                              Google rating unavailable
                            </p>
                          )}
                          {item.googleMapsUri && (
                            <a
                              href={item.googleMapsUri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#EA580C] hover:underline"
                            >
                              View on Google Maps
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </td>
                      ))}
                    </tr>

                    {/* Row 6: Flavor Fiesta Rating (Strictly Separate) */}
                    <tr>
                      <td className="p-5 font-semibold text-[#292524] bg-[#FFF7ED]/50 sticky left-0 border-r border-[#7C2D12]/10 align-top">
                        <p>Flavor Fiesta Rating</p>
                        <p className="text-[11px] font-normal text-[#292524]/60 mt-0.5">
                          Approved community reviews (separate)
                        </p>
                      </td>
                      {result.items.map((item) => (
                        <td
                          key={item.place.id}
                          className="p-5 border-r last:border-r-0 border-[#7C2D12]/10 align-top"
                        >
                          {item.flavorFiestaRating !== null ? (
                            <div>
                              <p className="text-base font-bold text-[#7C2D12] tabular-nums inline-flex items-center gap-1">
                                <Star className="w-4 h-4 text-[#7C2D12] fill-[#7C2D12]" />
                                {item.flavorFiestaRating.toFixed(1)}/5
                              </p>
                              <p className="text-xs text-[#292524]/70 tabular-nums mt-0.5">
                                {item.flavorFiestaReviewCount}{' '}
                                {item.flavorFiestaReviewCount === 1
                                  ? 'community review'
                                  : 'community reviews'}
                              </p>
                            </div>
                          ) : (
                            <p className="text-xs text-[#292524]/60">
                              No community reviews yet
                            </p>
                          )}
                        </td>
                      ))}
                    </tr>

                    {/* Row 7: Famous Dishes & Individual Prices */}
                    <tr>
                      <td className="p-5 font-semibold text-[#292524] bg-[#FFF7ED]/50 sticky left-0 border-r border-[#7C2D12]/10 align-top">
                        <p>Famous Dishes & Prices</p>
                        <p className="text-[11px] font-normal text-[#292524]/60 mt-0.5">
                          Signature picks per spot
                        </p>
                      </td>
                      {result.items.map((item) => (
                        <td
                          key={item.place.id}
                          className="p-5 border-r last:border-r-0 border-[#7C2D12]/10 align-top"
                        >
                          <ul className="space-y-1.5">
                            {item.famousDishPrices.slice(0, 5).map((dish, idx) => (
                              <li
                                key={idx}
                                className="flex items-center justify-between gap-2 text-xs"
                              >
                                <span className="text-[#292524]/85">
                                  {dish.name}
                                </span>
                                <span className="font-semibold text-[#7C2D12] tabular-nums shrink-0">
                                  ₹{dish.price}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </td>
                      ))}
                    </tr>

                    {/* Row 8: Location & Ambience */}
                    <tr>
                      <td className="p-5 font-semibold text-[#292524] bg-[#FFF7ED]/50 sticky left-0 border-r border-[#7C2D12]/10 align-top">
                        <p>Location & Ambience</p>
                        <p className="text-[11px] font-normal text-[#292524]/60 mt-0.5">
                          Area, distance & dining style
                        </p>
                      </td>
                      {result.items.map((item) => (
                        <td
                          key={item.place.id}
                          className="p-5 border-r last:border-r-0 border-[#7C2D12]/10 align-top space-y-1.5 text-xs"
                        >
                          <p className="font-semibold text-[#292524] inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[#F97316]" />
                            {item.place.locality}
                          </p>
                          <p className="text-[#292524]/70">{item.place.address}</p>
                          {item.distanceKm !== null && (
                            <p className="text-[#7C2D12] font-medium tabular-nums">
                              ~{item.distanceKm} km from{' '}
                              {result.preferences.preferredLocality}
                            </p>
                          )}
                          <p className="text-[#292524]/75">
                            <strong>Ambience:</strong> {item.place.atmosphere} ·{' '}
                            {item.place.mealTime}
                          </p>
                          <a
                            href={getGoogleMapsDirectionsUrl(
                              item.place.latitude,
                              item.place.longitude,
                              item.place.name,
                              item.place.googlePlaceId
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#EA580C] font-semibold hover:underline pt-0.5"
                          >
                            Directions
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </td>
                      ))}
                    </tr>

                    {/* Row 9: Verified Delivery Platforms */}
                    <tr>
                      <td className="p-5 font-semibold text-[#292524] bg-[#FFF7ED]/50 sticky left-0 border-r border-[#7C2D12]/10 align-top">
                        <p>Available Delivery Platforms</p>
                        <p className="text-[11px] font-normal text-[#292524]/60 mt-0.5">
                          Verified official ordering links only
                        </p>
                      </td>
                      {result.items.map((item) => (
                        <td
                          key={item.place.id}
                          className="p-5 border-r last:border-r-0 border-[#7C2D12]/10 align-top"
                        >
                          {item.deliveryPlatforms.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {item.deliveryPlatforms.map((dp) => (
                                <a
                                  key={dp.platform}
                                  href={dp.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1.5 rounded-lg border border-[#7C2D12]/20 bg-[#FFF7ED] hover:border-[#F97316] text-xs font-semibold text-[#7C2D12] inline-flex items-center gap-1 transition"
                                >
                                  {dp.platform}
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              ))}
                            </div>
                          ) : (
                            <p className="text-xs text-[#292524]/60">
                              Online ordering link unavailable
                            </p>
                          )}
                        </td>
                      ))}
                    </tr>

                    {/* Row 10: Action Buttons */}
                    <tr className="bg-[#FFF7ED]/40">
                      <td className="p-5 font-semibold text-[#7C2D12] bg-[#FFF7ED]/70 sticky left-0 border-r border-[#7C2D12]/10">
                        Actions
                      </td>
                      {result.items.map((item) => {
                        const isFav = favoriteIds.includes(item.place.id);
                        return (
                          <td
                            key={item.place.id}
                            className="p-5 border-r last:border-r-0 border-[#7C2D12]/10 align-top"
                          >
                            <div className="flex flex-col gap-2">
                              <button
                                type="button"
                                onClick={() => onOpenPlace(item.place.slug)}
                                className="w-full px-3.5 py-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                              >
                                View Details
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void toggleFavorite(item.place.id)}
                                className={`w-full px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                                  isFav
                                    ? 'bg-[#7C2D12] text-white border-[#7C2D12]'
                                    : 'bg-white text-[#7C2D12] border-[#7C2D12]/20 hover:border-[#F97316]'
                                }`}
                              >
                                <Heart
                                  className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`}
                                />
                                {isFav ? 'Saved in Favorites' : 'Add to Favorites'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onRemoveFromCompare(item.place.id)}
                                className="w-full px-3.5 py-2 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Remove from Comparison
                              </button>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
