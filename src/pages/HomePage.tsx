import React, { useState } from 'react';
import { ArrowRight, IndianRupee, MapPin, Search, Utensils } from 'lucide-react';
import { FoodImage } from '../components/FoodImage.tsx';
import { FoodPlaceCard } from '../components/FoodPlaceCard.tsx';
import { RecommendationForm } from '../components/RecommendationForm.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import {
  BUDGET_TIERS,
  FOOD_CATEGORIES,
  type FoodPlace,
  type LocalityItem,
  type PageView,
  type RecommendationFormValues,
} from '../types.ts';

interface HomePageProps {
  localities: LocalityItem[];
  places: FoodPlace[];
  loading: boolean;
  compareIds: number[];
  onToggleCompare: (placeId: number) => void;
  onOpenCreateLocality: () => void;
  onRunRecommendation: (values: RecommendationFormValues) => void;
  onQuickSearch: (term: string) => void;
  onSelectPlace: (slug: string) => void;
  onSelectLocality: (localityName: string) => void;
  onSelectCategory: (category: string) => void;
  onSelectBudgetTier: (min: number, max: number) => void;
  onNavigate: (page: PageView) => void;
}

const HERO_IMAGE = '/src/assets/images/hero_delhi_feast_1796057804625.jpg';

export function HomePage({
  localities,
  places,
  loading,
  compareIds,
  onToggleCompare,
  onOpenCreateLocality,
  onRunRecommendation,
  onQuickSearch,
  onSelectPlace,
  onSelectLocality,
  onSelectCategory,
  onSelectBudgetTier,
  onNavigate,
}: HomePageProps) {
  const { getEffectiveCoverUrl } = useAuth();
  const [quickQuery, setQuickQuery] = useState('');
  const [spotlightTab, setSpotlightTab] = useState<'featured' | 'trending'>(
    'featured'
  );

  const featuredPlaces = places.filter((p) => p.isFeatured).slice(0, 6);
  const trendingPlaces = places.filter((p) => p.isTrending).slice(0, 6);
  const displayedPlaces =
    spotlightTab === 'featured'
      ? featuredPlaces.length > 0
        ? featuredPlaces
        : places.slice(0, 6)
      : trendingPlaces.length > 0
        ? trendingPlaces
        : places.slice(0, 6);

  const handleQuickSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (quickQuery.trim()) {
      onQuickSearch(quickQuery.trim());
    }
  };

  return (
    <div>
      {/* Editorial Hero Section */}
      <section className="relative overflow-hidden bg-[#292524]">
        <div className="absolute inset-0">
          <FoodImage
            src={HERO_IMAGE}
            alt="Delhi street food feast with chole bhature, dahi bhalla, tandoori kebabs, and kulhad chai"
            className="w-full h-full object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#292524]/80 via-[#292524]/70 to-[#FFF7ED]" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-12 sm:pt-20 sm:pb-16">
          <div className="max-w-3xl">
            <p className="text-[11px] uppercase font-semibold tracking-[0.18em] text-[#FDBA74] mb-3.5">
              Delhi Culinary Discovery Guide
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.75rem] font-semibold text-white leading-[1.08] tracking-[-0.02em]">
              Discover Delhi, <span className="italic font-medium text-[#FED7AA]">One Bite</span> at a Time.
            </h1>
            <p className="text-base sm:text-lg text-stone-200 mt-4 max-w-2xl leading-relaxed font-normal">
              Discover Delhi&apos;s famous food places based on your budget,
              cravings and favourite locations. Let Flavor Fiesta guide you to
              your next food adventure.
            </p>

            {/* Quick Dish / Place Search Bar */}
            <form
              onSubmit={handleQuickSearchSubmit}
              className="mt-6 flex items-center max-w-xl bg-white/95 rounded-xl p-1.5 shadow-sm"
            >
              <Search className="w-4 h-4 text-[#78716C] ml-3 shrink-0" />
              <input
                type="text"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Search a dish, locality, or spot (e.g. Chole Bhature, Momos, Jama Masjid)..."
                className="flex-1 bg-transparent px-3 py-2 text-sm text-[#292524] placeholder:text-[#78716C] focus:outline-none"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#7C2D12] hover:bg-[#EA580C] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                Search
              </button>
            </form>
          </div>

          {/* Prominent Recommendation Form */}
          <div className="mt-8 sm:mt-10">
            <RecommendationForm
              onSubmit={onRunRecommendation}
              compact={true}
              localities={localities}
              onOpenCreateLocality={onOpenCreateLocality}
              initialValues={{
                locality: 'Kamla Nagar',
                budgetPerPerson: 500,
                categories: ['Street Food'],
                peopleCount: 2,
              }}
            />
          </div>
        </div>
      </section>

      {/* Popular Delhi Food Areas */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#292524]">
              Popular Delhi Food Areas
            </h2>
            <p className="text-sm text-[#57534E] mt-1.5">
              From Old Delhi heritage lanes to North Campus chaat corners and
              South Delhi cafe courtyards.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#EA580C] hover:text-[#7C2D12] transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            Explore all {localities.length || 12} areas
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {loading && localities.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-64 rounded-xl bg-stone-200/70 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {localities.slice(0, 8).map((loc) => (
              <button
                key={loc.id}
                type="button"
                onClick={() => onSelectLocality(loc.name)}
                className="group relative h-64 rounded-xl overflow-hidden text-left shadow-sm focus-visible:ring-2 focus-visible:ring-[#EA580C]"
              >
                <FoodImage
                  src={getEffectiveCoverUrl('area', loc.id, loc.imageUrl)}
                  alt={loc.name}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                  <p className="text-xs text-[#FDBA74] font-medium tabular-nums">
                    Avg. ₹{loc.avgBudget}/person · {loc.placeCount}{' '}
                    {loc.placeCount === 1 ? 'spot' : 'spots'}
                  </p>
                  <h3 className="font-display text-xl font-bold mt-1">
                    {loc.name}
                  </h3>
                  <p className="text-xs text-stone-200 mt-1 truncate">
                    {loc.famousCategories.slice(0, 3).join(' · ')}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Featured & Trending Food Places */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-stone-200/70">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#292524]">
              {spotlightTab === 'featured'
                ? 'Featured Delhi Food Places'
                : 'Trending Right Now'}
            </h2>
            <p className="text-sm text-[#57534E] mt-1.5">
              Curated showcase listings across Delhi&apos;s iconic food hubs.
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white border border-stone-200 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setSpotlightTab('featured')}
              className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                spotlightTab === 'featured'
                  ? 'bg-[#7C2D12] text-white'
                  : 'text-[#57534E] hover:text-[#292524]'
              }`}
            >
              Featured
            </button>
            <button
              type="button"
              onClick={() => setSpotlightTab('trending')}
              className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                spotlightTab === 'trending'
                  ? 'bg-[#7C2D12] text-white'
                  : 'text-[#57534E] hover:text-[#292524]'
              }`}
            >
              Trending
            </button>
          </div>
        </div>

        {loading && places.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-96 rounded-xl bg-stone-200/70 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayedPlaces.map((place) => (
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
      </section>

      {/* Food Categories & Budget Discovery Split */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-stone-200/70">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Categories Column */}
          <div className="lg:col-span-7">
            <div className="flex items-end justify-between gap-4 mb-6">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#292524]">
                  Browse by Craving
                </h2>
                <p className="text-sm text-[#57534E] mt-1">
                  Jump directly into Delhi&apos;s favourite cuisines and dishes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('categories')}
                className="text-xs font-semibold text-[#EA580C] hover:text-[#7C2D12] whitespace-nowrap"
              >
                All categories
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {FOOD_CATEGORIES.map((category) => {
                const count = places.filter(
                  (p) =>
                    p.categories.includes(category) ||
                    (category === 'Vegetarian' &&
                      p.dietaryType === 'Vegetarian') ||
                    (category === 'Non-vegetarian' &&
                      p.dietaryType !== 'Vegetarian')
                ).length;

                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => onSelectCategory(category)}
                    className="p-4 rounded-xl bg-white border border-stone-200/80 hover:border-[#F97316] text-left transition-all hover:-translate-y-0.5 hover:shadow-sm"
                  >
                    <Utensils className="w-4 h-4 text-[#F97316] mb-2" />
                    <p className="font-semibold text-sm text-[#292524]">
                      {category}
                    </p>
                    <p className="text-xs text-[#78716C] mt-0.5 tabular-nums">
                      {count} {count === 1 ? 'listing' : 'listings'}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Budget Discovery Column */}
          <div className="lg:col-span-5">
            <div className="flex items-end justify-between gap-4 mb-6">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#292524]">
                  Explore by Budget
                </h2>
                <p className="text-sm text-[#57534E] mt-1">
                  Per-person price brackets tailored for every outing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('budget')}
                className="text-xs font-semibold text-[#EA580C] hover:text-[#7C2D12] whitespace-nowrap"
              >
                Custom budget
              </button>
            </div>

            <div className="space-y-3">
              {BUDGET_TIERS.map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => onSelectBudgetTier(tier.min, tier.max)}
                  className="w-full p-4 rounded-xl bg-white border border-stone-200/80 hover:border-[#F97316] flex items-center justify-between gap-4 text-left transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-semibold text-sm text-[#7C2D12] tabular-nums">
                      <IndianRupee className="w-3.5 h-3.5 text-[#F97316]" />
                      <span>{tier.label}</span>
                      <span className="text-xs font-normal text-[#78716C]">
                        per person
                      </span>
                    </div>
                    <p className="text-xs text-[#57534E] mt-1 line-clamp-1">
                      {tier.caption}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#EA580C] shrink-0" />
                </button>
              ))}
            </div>

            {/* Food Trip Planner Callout */}
            <div className="mt-6 p-6 rounded-2xl bg-[#7C2D12] text-white">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#FDBA74] mb-1.5">
                <MapPin className="w-3.5 h-3.5" />
                <span>Multi-Stop Food Trails</span>
              </div>
              <h3 className="font-display text-xl font-bold">
                Plan a full Delhi food walk on a fixed group budget
              </h3>
              <p className="text-sm text-orange-100/90 mt-2 leading-relaxed">
                Enter your locality, group size, and total budget—Flavor Fiesta
                builds a step-by-step eating trail from starters to dessert.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('planner')}
                className="mt-4 px-5 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold transition-colors"
              >
                Open Food Trip Planner
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
