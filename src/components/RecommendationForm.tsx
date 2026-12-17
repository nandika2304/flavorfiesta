import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  IndianRupee,
  MapPin,
  Search,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import {
  ATMOSPHERE_OPTIONS,
  CUISINE_OPTIONS,
  DELHI_LOCALITIES,
  FOOD_CATEGORIES,
  type LocalityItem,
  type RecommendationFormValues,
} from '../types.ts';

interface RecommendationFormProps {
  initialValues?: Partial<RecommendationFormValues>;
  onSubmit: (values: RecommendationFormValues) => void;
  loading?: boolean;
  compact?: boolean;
  localities?: LocalityItem[];
  onOpenCreateLocality?: () => void;
}

const BUDGET_PRESETS = [200, 350, 500, 800, 1200];
const CREATE_LOCALITY_SENTINEL = '__CREATE_NEW_LOCALITY__';

export function RecommendationForm({
  initialValues,
  onSubmit,
  loading = false,
  compact = false,
  localities,
  onOpenCreateLocality,
}: RecommendationFormProps) {
  const localityNames =
    localities && localities.length > 0
      ? localities.map((l) => l.name)
      : [...DELHI_LOCALITIES];
  const [locality, setLocality] = useState(
    initialValues?.locality || 'Kamla Nagar'
  );
  const [budgetPerPerson, setBudgetPerPerson] = useState(
    initialValues?.budgetPerPerson || 500
  );
  const [categories, setCategories] = useState<string[]>(
    initialValues?.categories || ['Street Food']
  );
  const [cuisine, setCuisine] = useState(initialValues?.cuisine || 'Any');
  const [dietaryPreference, setDietaryPreference] = useState(
    initialValues?.dietaryPreference || 'Any'
  );
  const [peopleCount, setPeopleCount] = useState(
    initialValues?.peopleCount || 2
  );
  const [craving, setCraving] = useState(initialValues?.craving || '');
  const [atmosphere, setAtmosphere] = useState(
    initialValues?.atmosphere || 'Any'
  );
  const [distancePreference, setDistancePreference] = useState<
    'strict' | 'nearby' | 'citywide'
  >(initialValues?.distancePreference || 'nearby');
  const [showOptional, setShowOptional] = useState(!compact);

  const toggleCategory = (cat: string) => {
    setCategories((prev) =>
      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      locality,
      budgetPerPerson: Math.max(50, Number(budgetPerPerson) || 500),
      categories,
      cuisine,
      dietaryPreference,
      peopleCount: Math.max(1, Number(peopleCount) || 2),
      craving: craving.trim(),
      atmosphere,
      distancePreference,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-2xl border border-stone-200/90 shadow-md p-5 sm:p-6"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
        {/* Required Field 1: Locality */}
        <div className="md:col-span-4">
          <label
            htmlFor="rec-locality"
            className="block text-xs font-semibold text-[#7C2D12] mb-1.5"
          >
            Delhi Locality *
          </label>
          <div className="relative">
            <MapPin className="w-4 h-4 text-[#F97316] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              id="rec-locality"
              required
              value={locality}
              onChange={(e) => {
                if (e.target.value === CREATE_LOCALITY_SENTINEL) {
                  onOpenCreateLocality?.();
                  return;
                }
                setLocality(e.target.value);
              }}
              className="w-full h-11 pl-9 pr-8 rounded-lg border border-stone-300 bg-white text-sm font-medium text-[#292524] focus:border-[#F97316] focus:outline-none"
            >
              <option value="All Delhi">All Delhi Localities</option>
              {localityNames.map((loc) => (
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

        {/* Required Field 2: Budget per person */}
        <div className="md:col-span-4">
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="rec-budget"
              className="block text-xs font-semibold text-[#7C2D12]"
            >
              Budget per person (₹) *
            </label>
            <span className="text-[11px] text-[#78716C] tabular-nums">
              Total: ₹{(budgetPerPerson * peopleCount).toLocaleString('en-IN')}
            </span>
          </div>
          <div className="relative">
            <IndianRupee className="w-4 h-4 text-[#F97316] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="rec-budget"
              type="number"
              min={50}
              max={25000}
              step={50}
              required
              value={budgetPerPerson}
              onChange={(e) => setBudgetPerPerson(Number(e.target.value))}
              className="w-full h-11 pl-9 pr-3 rounded-lg border border-stone-300 bg-white text-sm font-semibold text-[#292524] tabular-nums focus:border-[#F97316] focus:outline-none"
              placeholder="e.g. 500"
            />
          </div>
        </div>

        {/* Submit CTA */}
        <div className="md:col-span-4 flex items-center gap-2">
          <button
            type="submit"
            disabled={loading}
            className="flex-1 h-11 px-5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            <Search className="w-4 h-4" />
            {loading ? 'Finding Spots...' : 'Find Food Places'}
          </button>
          <button
            type="button"
            onClick={() => setShowOptional((prev) => !prev)}
            className="h-11 px-3 rounded-lg border border-stone-300 text-[#57534E] hover:text-[#292524] hover:border-stone-400 inline-flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            aria-expanded={showOptional}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="hidden sm:inline">Preferences</span>
            {showOptional ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Quick Budget Presets */}
      <div className="flex flex-wrap items-center gap-2 mt-3.5 pt-3 border-t border-stone-100">
        <span className="text-xs text-[#78716C] font-medium mr-1">
          Quick budget:
        </span>
        {BUDGET_PRESETS.map((amount) => {
          const active = budgetPerPerson === amount;
          return (
            <button
              key={amount}
              type="button"
              onClick={() => setBudgetPerPerson(amount)}
              className={`px-3 py-1 rounded-md text-xs font-semibold tabular-nums transition-colors ${
                active
                  ? 'bg-[#7C2D12] text-white'
                  : 'bg-[#FFF7ED] text-[#7C2D12] hover:bg-[#FFEDD5]'
              }`}
            >
              ₹{amount}
            </button>
          );
        })}
      </div>

      {/* Optional Preferences Panel */}
      {showOptional && (
        <div className="mt-5 pt-5 border-t border-stone-200/80 space-y-5">
          {/* Multi-select Food Categories */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#7C2D12]">
                Food Categories (select one or more)
              </span>
              {categories.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCategories([])}
                  className="text-xs text-[#EA580C] hover:underline font-medium"
                >
                  Clear selection
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {FOOD_CATEGORIES.map((cat) => {
                const selected = categories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                      selected
                        ? 'bg-[#F97316] text-white border-[#F97316]'
                        : 'bg-white text-[#57534E] border-stone-200 hover:border-[#F97316] hover:text-[#7C2D12]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            {/* Specific Craving */}
            <div className="lg:col-span-2">
              <label
                htmlFor="rec-craving"
                className="block text-xs font-semibold text-[#57534E] mb-1"
              >
                Specific Food Craving
              </label>
              <input
                id="rec-craving"
                type="text"
                value={craving}
                onChange={(e) => setCraving(e.target.value)}
                placeholder="e.g. chole bhature, momos, jalebi, kebabs"
                className="w-full h-10 px-3 rounded-lg border border-stone-300 text-sm text-[#292524] focus:border-[#F97316] focus:outline-none"
              />
            </div>

            {/* Dietary Preference */}
            <div>
              <label
                htmlFor="rec-dietary"
                className="block text-xs font-semibold text-[#57534E] mb-1"
              >
                Dietary Preference
              </label>
              <select
                id="rec-dietary"
                value={dietaryPreference}
                onChange={(e) => setDietaryPreference(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-stone-300 bg-white text-sm text-[#292524] focus:border-[#F97316] focus:outline-none"
              >
                <option value="Any">Any</option>
                <option value="Vegetarian">Vegetarian</option>
                <option value="Non-Vegetarian">Non-Vegetarian</option>
              </select>
            </div>

            {/* Cuisine */}
            <div>
              <label
                htmlFor="rec-cuisine"
                className="block text-xs font-semibold text-[#57534E] mb-1"
              >
                Cuisine
              </label>
              <select
                id="rec-cuisine"
                value={cuisine}
                onChange={(e) => setCuisine(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-stone-300 bg-white text-sm text-[#292524] focus:border-[#F97316] focus:outline-none"
              >
                {CUISINE_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* People Count */}
            <div>
              <label
                htmlFor="rec-people"
                className="block text-xs font-semibold text-[#57534E] mb-1"
              >
                People
              </label>
              <div className="relative">
                <Users className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="rec-people"
                  type="number"
                  min={1}
                  max={25}
                  value={peopleCount}
                  onChange={(e) => setPeopleCount(Number(e.target.value))}
                  className="w-full h-10 pl-9 pr-3 rounded-lg border border-stone-300 text-sm tabular-nums text-[#292524] focus:border-[#F97316] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Atmosphere */}
            <div>
              <label
                htmlFor="rec-atmosphere"
                className="block text-xs font-semibold text-[#57534E] mb-1"
              >
                Preferred Atmosphere
              </label>
              <select
                id="rec-atmosphere"
                value={atmosphere}
                onChange={(e) => setAtmosphere(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-stone-300 bg-white text-sm text-[#292524] focus:border-[#F97316] focus:outline-none"
              >
                {ATMOSPHERE_OPTIONS.map((atm) => (
                  <option key={atm} value={atm}>
                    {atm}
                  </option>
                ))}
              </select>
            </div>

            {/* Distance Preference */}
            <div>
              <span className="block text-xs font-semibold text-[#57534E] mb-1">
                Distance Preference
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#FFF7ED] border border-stone-200">
                {[
                  { id: 'strict', label: 'Exact Area' },
                  { id: 'nearby', label: 'Nearby Too' },
                  { id: 'citywide', label: 'All Delhi' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      setDistancePreference(
                        opt.id as 'strict' | 'nearby' | 'citywide'
                      )
                    }
                    className={`py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      distancePreference === opt.id
                        ? 'bg-white text-[#7C2D12] shadow-sm'
                        : 'text-[#57534E] hover:text-[#292524]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
