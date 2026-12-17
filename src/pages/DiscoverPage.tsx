import { useMemo, useState } from 'react';
import { LayoutGrid, Map as MapIcon, SlidersHorizontal } from 'lucide-react';
import { DelhiFoodMap, placeToMarker } from '../components/DelhiFoodMap.tsx';
import { FoodPlaceCard } from '../components/FoodPlaceCard.tsx';
import { RecommendationForm } from '../components/RecommendationForm.tsx';
import {
  FOOD_CATEGORIES,
  type LocalityItem,
  type RecommendationFormValues,
  type RecommendationResult,
} from '../types.ts';

interface DiscoverPageProps {
  formValues: RecommendationFormValues;
  results: RecommendationResult[];
  loading: boolean;
  error: string | null;
  searchQueryLabel?: string;
  localities: LocalityItem[];
  compareIds: number[];
  onToggleCompare: (placeId: number) => void;
  onOpenCreateLocality: () => void;
  onRunRecommendation: (values: RecommendationFormValues) => void;
  onSelectPlace: (slug: string) => void;
}

export function DiscoverPage({
  formValues,
  results,
  loading,
  error,
  searchQueryLabel,
  localities,
  compareIds,
  onToggleCompare,
  onOpenCreateLocality,
  onRunRecommendation,
  onSelectPlace,
}: DiscoverPageProps) {
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [maxPriceFilter, setMaxPriceFilter] = useState<number>(0);
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [dietaryFilter, setDietaryFilter] = useState<string>('Any');
  const [sortBy, setSortBy] = useState<
    'match' | 'price_asc' | 'price_desc' | 'popularity'
  >('match');

  const filteredResults = useMemo(() => {
    let list = [...results];

    if (maxPriceFilter > 0) {
      list = list.filter((p) => p.estimatedPricePerPerson <= maxPriceFilter);
    }

    if (categoryFilter !== 'All') {
      list = list.filter(
        (p) =>
          p.categories.includes(categoryFilter) ||
          (categoryFilter === 'Vegetarian' && p.dietaryType === 'Vegetarian') ||
          (categoryFilter === 'Non-vegetarian' &&
            p.dietaryType !== 'Vegetarian')
      );
    }

    if (dietaryFilter !== 'Any') {
      if (dietaryFilter === 'Vegetarian') {
        list = list.filter(
          (p) => p.dietaryType === 'Vegetarian' || p.dietaryType === 'Both'
        );
      } else if (dietaryFilter === 'Pure Veg') {
        list = list.filter((p) => p.dietaryType === 'Vegetarian');
      } else if (dietaryFilter === 'Non-Vegetarian') {
        list = list.filter((p) => p.dietaryType !== 'Vegetarian');
      }
    }

    if (sortBy === 'price_asc') {
      list.sort(
        (a, b) => a.estimatedPricePerPerson - b.estimatedPricePerPerson
      );
    } else if (sortBy === 'price_desc') {
      list.sort(
        (a, b) => b.estimatedPricePerPerson - a.estimatedPricePerPerson
      );
    } else if (sortBy === 'popularity') {
      list.sort((a, b) => b.popularityScore - a.popularityScore);
    } else {
      list.sort((a, b) => b.matchScore - a.matchScore);
    }

    return list;
  }, [results, maxPriceFilter, categoryFilter, dietaryFilter, sortBy]);

  const mapMarkers = useMemo(
    () => filteredResults.map(placeToMarker),
    [filteredResults]
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Header Summary */}
      <div className="mb-6">
        <p className="text-xs font-semibold text-[#EA580C]">
          Personalized Delhi Recommendations
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#292524] mt-1">
          {searchQueryLabel
            ? `Results for "${searchQueryLabel}"`
            : `Food Places in ${formValues.locality}`}
        </h1>
        <p className="text-sm text-[#57534E] mt-2 tabular-nums">
          Budget ₹{formValues.budgetPerPerson.toLocaleString('en-IN')}/person
          {' · '}
          {formValues.peopleCount}{' '}
          {formValues.peopleCount === 1 ? 'person' : 'people'} (Total ₹
          {(
            formValues.budgetPerPerson * formValues.peopleCount
          ).toLocaleString('en-IN')}
          )
          {formValues.categories.length > 0 &&
            ` · ${formValues.categories.join(', ')}`}
          {formValues.craving && ` · Craving: ${formValues.craving}`}
        </p>
      </div>

      {/* Interactive Recommendation Form */}
      <div className="mb-8">
        <RecommendationForm
          initialValues={formValues}
          onSubmit={onRunRecommendation}
          loading={loading}
          compact={true}
          localities={localities}
          onOpenCreateLocality={onOpenCreateLocality}
        />
      </div>

      {/* Filter, Sort & View Mode Toolbar */}
      <div className="bg-white rounded-xl border border-stone-200/80 p-4 mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7C2D12]">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#F97316]" />
            <span>Refine:</span>
          </div>

          <select
            aria-label="Filter by budget cap"
            value={maxPriceFilter}
            onChange={(e) => setMaxPriceFilter(Number(e.target.value))}
            className="h-9 px-3 rounded-lg border border-stone-200 bg-[#FFF7ED]/50 text-xs font-medium text-[#292524]"
          >
            <option value={0}>Any Budget</option>
            <option value={250}>Under ₹250</option>
            <option value={450}>Under ₹450</option>
            <option value={750}>Under ₹750</option>
            <option value={1200}>Under ₹1,200</option>
          </select>

          <select
            aria-label="Filter by food category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-9 px-3 rounded-lg border border-stone-200 bg-[#FFF7ED]/50 text-xs font-medium text-[#292524]"
          >
            <option value="All">All Categories</option>
            {FOOD_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by dietary preference"
            value={dietaryFilter}
            onChange={(e) => setDietaryFilter(e.target.value)}
            className="h-9 px-3 rounded-lg border border-stone-200 bg-[#FFF7ED]/50 text-xs font-medium text-[#292524]"
          >
            <option value="Any">All Diets</option>
            <option value="Pure Veg">Pure Vegetarian</option>
            <option value="Vegetarian">Veg Friendly</option>
            <option value="Non-Vegetarian">Non-Vegetarian</option>
          </select>

          <select
            aria-label="Sort results"
            value={sortBy}
            onChange={(e) =>
              setSortBy(
                e.target.value as
                  | 'match'
                  | 'price_asc'
                  | 'price_desc'
                  | 'popularity'
              )
            }
            className="h-9 px-3 rounded-lg border border-stone-200 bg-white text-xs font-semibold text-[#7C2D12]"
          >
            <option value="match">Sort: Best Match</option>
            <option value="popularity">Sort: Most Popular</option>
            <option value="price_asc">Sort: Price Low to High</option>
            <option value="price_desc">Sort: Price High to Low</option>
          </select>
        </div>

        <div className="flex items-center justify-between lg:justify-end gap-4">
          <span className="text-xs font-medium text-[#78716C] tabular-nums">
            {filteredResults.length}{' '}
            {filteredResults.length === 1 ? 'place' : 'places'} shown
          </span>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#FFF7ED] border border-stone-200">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'list'
                  ? 'bg-white text-[#7C2D12] shadow-sm'
                  : 'text-[#57534E] hover:text-[#292524]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              List View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'map'
                  ? 'bg-white text-[#7C2D12] shadow-sm'
                  : 'text-[#57534E] hover:text-[#292524]'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              Map View
            </button>
          </div>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 mb-6">
          {error}
        </div>
      )}

      {/* Results View */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-96 rounded-xl bg-stone-200/70 animate-pulse"
            />
          ))}
        </div>
      ) : filteredResults.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center">
          <h3 className="font-display text-xl font-bold text-[#292524]">
            No exact matches for those filters
          </h3>
          <p className="text-sm text-[#57534E] mt-2 max-w-md mx-auto">
            Try switching Distance Preference to &quot;Nearby Too&quot; or
            resetting your budget and category filters below.
          </p>
          <button
            type="button"
            onClick={() => {
              setMaxPriceFilter(0);
              setCategoryFilter('All');
              setDietaryFilter('Any');
            }}
            className="mt-5 px-5 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold transition-colors"
          >
            Reset Filters
          </button>
        </div>
      ) : viewMode === 'map' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7">
            <DelhiFoodMap
              items={mapMarkers}
              heightClass="h-[540px]"
              onSelectPlace={onSelectPlace}
              enableLivePlacesSearch={true}
              liveSearchLocality={formValues.locality}
            />
          </div>
          <div className="lg:col-span-5 space-y-4 max-h-[590px] overflow-y-auto pr-1">
            {filteredResults.map((place) => (
              <div
                key={place.id}
                className="bg-white rounded-xl border border-stone-200/80 p-4 hover:border-[#F97316] transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-[#78716C]">
                      <span className="font-semibold text-[#7C2D12]">
                        {place.locality}
                      </span>{' '}
                      · ₹{place.estimatedPricePerPerson}/person ·{' '}
                      <span className="font-semibold text-[#EA580C] tabular-nums">
                        {place.matchScore}% match
                      </span>
                    </p>
                    <h3 className="font-display text-base font-bold text-[#292524] mt-0.5">
                      {place.name}
                    </h3>
                  </div>
                </div>
                <p className="text-xs text-[#57534E] mt-1.5">
                  {place.recommendationReason}
                </p>
                <div className="flex items-center gap-4 mt-3">
                  <button
                    type="button"
                    onClick={() => onSelectPlace(place.slug)}
                    className="text-xs font-semibold text-[#EA580C] hover:text-[#7C2D12]"
                  >
                    View Details
                  </button>
                  <span className="text-xs text-[#78716C]">
                    Dishes: {place.famousDishes.slice(0, 2).join(', ')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredResults.map((place) => (
            <FoodPlaceCard
              key={place.id}
              place={place}
              onViewDetails={onSelectPlace}
              isCompared={compareIds.includes(place.id)}
              onToggleCompare={onToggleCompare}
            />
          ))}
        </div>
      )}
    </div>
  );
}
