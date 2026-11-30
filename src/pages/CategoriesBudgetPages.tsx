import { useMemo, useState } from 'react';
import { IndianRupee, Users } from 'lucide-react';
import { FoodPlaceCard } from '../components/FoodPlaceCard.tsx';
import {
  BUDGET_TIERS,
  DELHI_LOCALITIES,
  FOOD_CATEGORIES,
  type FoodPlace,
} from '../types.ts';

interface CategoriesPageProps {
  places: FoodPlace[];
  initialCategory?: string;
  onSelectPlace: (slug: string) => void;
}

export function CategoriesPage({
  places,
  initialCategory = 'Street Food',
  onSelectPlace,
}: CategoriesPageProps) {
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [localityFilter, setLocalityFilter] = useState('All Delhi');
  const [maxBudget, setMaxBudget] = useState<number>(2000);

  const filtered = useMemo(() => {
    return places.filter((p) => {
      const catMatch =
        selectedCategory === 'All' ||
        p.categories.includes(selectedCategory) ||
        (selectedCategory === 'Vegetarian' && p.dietaryType === 'Vegetarian') ||
        (selectedCategory === 'Non-vegetarian' &&
          p.dietaryType !== 'Vegetarian');

      const locMatch =
        localityFilter === 'All Delhi' || p.locality === localityFilter;
      const budgetMatch = p.estimatedPricePerPerson <= maxBudget;

      return catMatch && locMatch && budgetMatch;
    });
  }, [places, selectedCategory, localityFilter, maxBudget]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="max-w-3xl mb-8">
        <p className="text-xs font-semibold text-[#EA580C]">
          Curated Craving Directory
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#292524] mt-1">
          Food Categories Across Delhi
        </h1>
        <p className="text-sm sm:text-base text-[#57534E] mt-2">
          Choose a food style and refine by Delhi locality or maximum budget per
          person.
        </p>
      </div>

      {/* Category Selector */}
      <div className="flex flex-wrap gap-2 mb-6">
        {['All', ...FOOD_CATEGORIES].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
              selectedCategory === cat
                ? 'bg-[#7C2D12] text-white border-[#7C2D12]'
                : 'bg-white text-[#57534E] border-stone-200 hover:border-[#F97316] hover:text-[#7C2D12]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Locality & Budget Filters */}
      <div className="bg-white rounded-xl border border-stone-200/80 p-4 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <label
              htmlFor="cat-locality"
              className="text-xs font-semibold text-[#7C2D12]"
            >
              Locality:
            </label>
            <select
              id="cat-locality"
              value={localityFilter}
              onChange={(e) => setLocalityFilter(e.target.value)}
              className="h-9 px-3 rounded-lg border border-stone-200 text-xs font-medium text-[#292524]"
            >
              <option value="All Delhi">All Delhi</option>
              {DELHI_LOCALITIES.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="cat-budget"
              className="text-xs font-semibold text-[#7C2D12]"
            >
              Max Budget:
            </label>
            <input
              id="cat-budget"
              type="range"
              min={150}
              max={2000}
              step={50}
              value={maxBudget}
              onChange={(e) => setMaxBudget(Number(e.target.value))}
              className="accent-[#F97316]"
            />
            <span className="text-xs font-semibold text-[#292524] tabular-nums w-16">
              ₹{maxBudget}
            </span>
          </div>
        </div>

        <span className="text-xs font-medium text-[#78716C] tabular-nums">
          {filtered.length} matching{' '}
          {filtered.length === 1 ? 'place' : 'places'}
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center">
          <h3 className="font-display text-xl font-bold text-[#292524]">
            No spots match this combination
          </h3>
          <p className="text-sm text-[#57534E] mt-2">
            Increase the maximum budget slider or select &quot;All Delhi&quot;
            to explore more places in {selectedCategory}.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((place) => (
            <FoodPlaceCard
              key={place.id}
              place={place}
              onViewDetails={onSelectPlace}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface BudgetExplorerPageProps {
  places: FoodPlace[];
  initialRange?: { min: number; max: number } | null;
  onSelectPlace: (slug: string) => void;
}

export function BudgetExplorerPage({
  places,
  initialRange,
  onSelectPlace,
}: BudgetExplorerPageProps) {
  const [minBudget, setMinBudget] = useState(initialRange?.min ?? 100);
  const [maxBudget, setMaxBudget] = useState(initialRange?.max ?? 400);
  const [customBudget, setCustomBudget] = useState(initialRange?.max ?? 500);
  const [mode, setMode] = useState<'tier' | 'custom'>(
    initialRange ? 'tier' : 'tier'
  );
  const [peopleCount, setPeopleCount] = useState(2);

  const matchingPlaces = useMemo(() => {
    if (mode === 'custom') {
      return places
        .filter((p) => p.estimatedPricePerPerson <= customBudget)
        .sort((a, b) => b.estimatedPricePerPerson - a.estimatedPricePerPerson);
    }
    return places
      .filter(
        (p) =>
          p.estimatedPricePerPerson >= minBudget &&
          p.estimatedPricePerPerson <= maxBudget
      )
      .sort((a, b) => a.estimatedPricePerPerson - b.estimatedPricePerPerson);
  }, [places, mode, minBudget, maxBudget, customBudget]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="max-w-3xl mb-8">
        <p className="text-xs font-semibold text-[#EA580C]">
          Smart Per-Person Spending Guide
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#292524] mt-1">
          Delhi Budget Explorer
        </h1>
        <p className="text-sm sm:text-base text-[#57534E] mt-2">
          All budgets are calculated per person by default. Pick a preset tier
          or type your own exact per-person spend.
        </p>
      </div>

      {/* Preset Budget Tiers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
        {BUDGET_TIERS.map((tier) => {
          const active =
            mode === 'tier' &&
            minBudget === tier.min &&
            maxBudget === tier.max;
          return (
            <button
              key={tier.id}
              type="button"
              onClick={() => {
                setMode('tier');
                setMinBudget(tier.min);
                setMaxBudget(tier.max);
              }}
              className={`p-4 rounded-xl border text-left transition-colors ${
                active
                  ? 'bg-[#7C2D12] text-white border-[#7C2D12]'
                  : 'bg-white text-[#292524] border-stone-200 hover:border-[#F97316]'
              }`}
            >
              <p className="font-bold text-base tabular-nums">{tier.label}</p>
              <p
                className={`text-xs mt-1 leading-snug ${
                  active ? 'text-orange-100' : 'text-[#57534E]'
                }`}
              >
                {tier.caption}
              </p>
            </button>
          );
        })}
      </div>

      {/* Custom Budget Bar */}
      <div className="bg-white rounded-xl border border-stone-200/80 p-5 mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <label
              htmlFor="custom-per-person"
              className="block text-xs font-semibold text-[#7C2D12] mb-1"
            >
              Or enter your custom budget / person (₹)
            </label>
            <div className="flex items-center gap-2">
              <div className="relative">
                <IndianRupee className="w-4 h-4 text-[#F97316] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="custom-per-person"
                  type="number"
                  min={80}
                  max={10000}
                  step={50}
                  value={customBudget}
                  onChange={(e) => {
                    setCustomBudget(Number(e.target.value));
                    setMode('custom');
                  }}
                  className="h-10 w-36 pl-8 pr-3 rounded-lg border border-stone-300 text-sm font-semibold tabular-nums"
                />
              </div>
              <button
                type="button"
                onClick={() => setMode('custom')}
                className={`px-4 h-10 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'custom'
                    ? 'bg-[#F97316] text-white'
                    : 'bg-[#FFF7ED] text-[#7C2D12] hover:bg-[#FFEDD5]'
                }`}
              >
                Apply Custom Budget
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="budget-people"
              className="block text-xs font-semibold text-[#57534E] mb-1"
            >
              Group Size
            </label>
            <div className="relative">
              <Users className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="budget-people"
                type="number"
                min={1}
                max={20}
                value={peopleCount}
                onChange={(e) => setPeopleCount(Math.max(1, Number(e.target.value)))}
                className="h-10 w-24 pl-9 pr-3 rounded-lg border border-stone-300 text-sm tabular-nums"
              />
            </div>
          </div>
        </div>

        <div className="text-left md:text-right">
          <p className="text-xs text-[#78716C]">
            Estimated Group Budget ({peopleCount}{' '}
            {peopleCount === 1 ? 'person' : 'people'})
          </p>
          <p className="text-lg font-bold text-[#7C2D12] tabular-nums">
            {mode === 'custom'
              ? `Up to ₹${(customBudget * peopleCount).toLocaleString('en-IN')}`
              : `₹${(minBudget * peopleCount).toLocaleString('en-IN')} – ₹${(
                  Math.min(maxBudget, 2500) * peopleCount
                ).toLocaleString('en-IN')}`}
          </p>
        </div>
      </div>

      {/* Results Grid */}
      {matchingPlaces.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center">
          <h3 className="font-display text-xl font-bold text-[#292524]">
            No listings in this exact bracket
          </h3>
          <p className="text-sm text-[#57534E] mt-2">
            Try raising your custom budget slightly or exploring an adjacent
            tier.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {matchingPlaces.map((place) => (
            <FoodPlaceCard
              key={place.id}
              place={place}
              onViewDetails={onSelectPlace}
            />
          ))}
        </div>
      )}
    </div>
  );
}
