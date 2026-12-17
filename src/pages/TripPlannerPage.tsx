import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  IndianRupee,
  MapPin,
  Navigation,
  Trash2,
  Users,
} from 'lucide-react';
import { DelhiFoodMap, type MapMarkerItem } from '../components/DelhiFoodMap.tsx';
import { FoodImage } from '../components/FoodImage.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { api } from '../lib/api.ts';
import {
  DELHI_LOCALITIES,
  getGoogleMapsDirectionsUrl,
  type GeneratedTripPlan,
  type LocalityItem,
  type SavedTripPlan,
} from '../types.ts';

interface TripPlannerPageProps {
  onSelectPlace: (slug: string) => void;
  localities?: LocalityItem[];
  onOpenCreateLocality?: () => void;
}

const CREATE_LOCALITY_SENTINEL = '__CREATE_NEW_LOCALITY__';

export function TripPlannerPage({
  onSelectPlace,
  localities,
  onOpenCreateLocality,
}: TripPlannerPageProps) {
  const localityNames =
    localities && localities.length > 0
      ? localities.map((l) => l.name)
      : [...DELHI_LOCALITIES];
  const { firebaseUser, getToken, signInWithGoogle } = useAuth();
  const [locality, setLocality] = useState('Chandni Chowk');
  const [totalBudget, setTotalBudget] = useState(1500);
  const [peopleCount, setPeopleCount] = useState(2);
  const [dietaryPreference, setDietaryPreference] = useState('Any');
  const [stopsCount, setStopsCount] = useState(3);

  const [plan, setPlan] = useState<GeneratedTripPlan | null>(null);
  const [savedPlans, setSavedPlans] = useState<SavedTripPlan[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSavedPlans = useCallback(async () => {
    const token = await getToken();
    if (!token) {
      setSavedPlans([]);
      return;
    }
    try {
      const res = await api.getSavedTripPlans(token);
      setSavedPlans(res.plans || []);
    } catch (err) {
      console.error('Failed to load saved plans:', err);
    }
  }, [getToken]);

  useEffect(() => {
    void loadSavedPlans();
  }, [loadSavedPlans, firebaseUser]);

  const handleGenerate = useCallback(
    async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      setLoading(true);
      setError(null);
      setSavedSuccess(false);
      try {
        const res = await api.generateTripPlan({
          locality,
          totalBudget: Math.max(200, Number(totalBudget) || 1200),
          peopleCount: Math.max(1, Number(peopleCount) || 2),
          dietaryPreference,
          stopsCount,
        });
        setPlan(res.plan);
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to build trip itinerary.'
        );
      } finally {
        setLoading(false);
      }
    },
    [locality, totalBudget, peopleCount, dietaryPreference, stopsCount]
  );

  // Generate an initial sample trail on first visit
  useEffect(() => {
    void handleGenerate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSavePlan = async () => {
    if (!plan) return;
    if (!firebaseUser) {
      await signInWithGoogle();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await api.saveTripPlan(token, plan);
      setSavedPlans((prev) => [res.plan, ...prev]);
      setSavedSuccess(true);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to save trip plan.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSaved = async (planId: number) => {
    const token = await getToken();
    if (!token) return;
    try {
      await api.deleteTripPlan(token, planId);
      setSavedPlans((prev) => prev.filter((p) => p.id !== planId));
    } catch (err) {
      console.error('Failed to delete saved plan:', err);
    }
  };

  const mapMarkers: MapMarkerItem[] = useMemo(() => {
    if (!plan) return [];
    return plan.stops.map((stop, index) => ({
      id: `${stop.placeId}-${index}`,
      name: stop.name,
      locality: stop.locality,
      latitude: stop.latitude,
      longitude: stop.longitude,
      priceText: `~₹${stop.estimatedCostPerPerson}/person`,
      subtitle: `${stop.mealSlot} · Try: ${stop.dishSuggestion}`,
      slug: stop.slug,
      stopNumber: index + 1,
    }));
  }, [plan]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="max-w-3xl mb-8">
        <p className="text-xs font-semibold text-[#EA580C]">
          Budget-Smart Food Trails
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#292524] mt-1">
          Delhi Food Trip Planner
        </h1>
        <p className="text-sm sm:text-base text-[#57534E] mt-2">
          Pick a Delhi locality, enter your group&apos;s total budget and head
          count, and generate a multi-stop eating trail with per-stop budgets
          and Google Maps directions.
        </p>
      </div>

      {/* Trip Builder Form */}
      <form
        onSubmit={(e) => void handleGenerate(e)}
        className="bg-white rounded-2xl border border-stone-200/90 p-6 shadow-sm mb-8"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
          <div>
            <label
              htmlFor="tp-locality"
              className="block text-xs font-semibold text-[#7C2D12] mb-1.5"
            >
              Locality
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-[#F97316] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="tp-locality"
                value={locality}
                onChange={(e) => {
                  if (e.target.value === CREATE_LOCALITY_SENTINEL) {
                    onOpenCreateLocality?.();
                    return;
                  }
                  setLocality(e.target.value);
                }}
                className="w-full h-11 pl-9 pr-3 rounded-lg border border-stone-300 bg-white text-sm font-medium text-[#292524]"
              >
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

          <div>
            <label
              htmlFor="tp-budget"
              className="block text-xs font-semibold text-[#7C2D12] mb-1.5"
            >
              Total Group Budget (₹)
            </label>
            <div className="relative">
              <IndianRupee className="w-4 h-4 text-[#F97316] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="tp-budget"
                type="number"
                min={200}
                max={100000}
                step={100}
                required
                value={totalBudget}
                onChange={(e) => setTotalBudget(Number(e.target.value))}
                className="w-full h-11 pl-9 pr-3 rounded-lg border border-stone-300 text-sm font-semibold tabular-nums"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="tp-people"
              className="block text-xs font-semibold text-[#7C2D12] mb-1.5"
            >
              Number of People
            </label>
            <div className="relative">
              <Users className="w-4 h-4 text-[#F97316] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="tp-people"
                type="number"
                min={1}
                max={20}
                required
                value={peopleCount}
                onChange={(e) => setPeopleCount(Math.max(1, Number(e.target.value)))}
                className="w-full h-11 pl-9 pr-3 rounded-lg border border-stone-300 text-sm font-semibold tabular-nums"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="tp-diet"
              className="block text-xs font-semibold text-[#57534E] mb-1.5"
            >
              Dietary & Stops
            </label>
            <div className="grid grid-cols-2 gap-2">
              <select
                id="tp-diet"
                value={dietaryPreference}
                onChange={(e) => setDietaryPreference(e.target.value)}
                className="h-11 px-2.5 rounded-lg border border-stone-300 bg-white text-xs font-medium"
              >
                <option value="Any">Any Diet</option>
                <option value="Vegetarian">Veg Only</option>
                <option value="Non-Vegetarian">Non-Veg</option>
              </select>
              <select
                aria-label="Number of stops"
                value={stopsCount}
                onChange={(e) => setStopsCount(Number(e.target.value))}
                className="h-11 px-2.5 rounded-lg border border-stone-300 bg-white text-xs font-medium"
              >
                <option value={2}>2 Stops</option>
                <option value={3}>3 Stops</option>
                <option value={4}>4 Stops</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="h-11 px-5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white font-semibold text-sm transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            {loading ? 'Planning Trail...' : 'Generate Food Trip'}
          </button>
        </div>

        <p className="text-xs text-[#78716C] mt-3 tabular-nums">
          Per-person target budget:{' '}
          <strong className="text-[#7C2D12]">
            ₹{Math.floor(totalBudget / Math.max(1, peopleCount)).toLocaleString('en-IN')}
            /person
          </strong>
        </p>
      </form>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 mb-6">
          {error}
        </div>
      )}

      {/* Generated Plan Output */}
      {plan && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-5">
            {/* Summary Strip */}
            <div className="bg-white rounded-2xl border border-stone-200/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#292524]">
                  {plan.title}
                </h2>
                <p className="text-xs text-[#57534E] mt-1 tabular-nums">
                  Est. ₹{plan.estimatedCostPerPerson.toLocaleString('en-IN')}
                  /person · Group total ₹
                  {plan.totalEstimatedGroupCost.toLocaleString('en-IN')} of ₹
                  {plan.totalBudget.toLocaleString('en-IN')}
                  {plan.remainingBudget >= 0
                    ? ` (₹${plan.remainingBudget.toLocaleString('en-IN')} buffer left)`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleSavePlan()}
                disabled={saving || savedSuccess}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#7C2D12] hover:bg-[#EA580C] text-white text-xs font-semibold transition-colors disabled:opacity-70 whitespace-nowrap shrink-0"
              >
                {savedSuccess ? (
                  <>
                    <Check className="w-4 h-4" />
                    Trip Saved
                  </>
                ) : (
                  <>
                    <Bookmark className="w-4 h-4" />
                    {firebaseUser ? 'Save Trip Plan' : 'Sign In to Save'}
                  </>
                )}
              </button>
            </div>

            {/* Numbered Trail Stops */}
            <ol className="space-y-4">
              {plan.stops.map((stop, idx) => (
                <li
                  key={`${stop.placeId}-${idx}`}
                  className="bg-white rounded-xl border border-stone-200/80 p-4 flex flex-col sm:flex-row gap-4"
                >
                  <div className="w-full sm:w-32 h-28 rounded-lg overflow-hidden shrink-0 bg-stone-100">
                    <FoodImage
                      src={stop.imageUrl}
                      alt={stop.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#EA580C]">
                        {stop.mealSlot}
                      </span>
                      <span className="font-semibold text-[#292524] tabular-nums">
                        ~₹{stop.estimatedCostPerPerson}/person
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#292524] mt-0.5">
                      <button
                        type="button"
                        onClick={() => onSelectPlace(stop.slug)}
                        className="text-left hover:text-[#EA580C] transition-colors"
                      >
                        {stop.name}
                      </button>
                    </h3>
                    <p className="text-xs text-[#78716C] mt-0.5">
                      {stop.locality} · Suggested order:{' '}
                      <strong className="text-[#292524]">
                        {stop.dishSuggestion}
                      </strong>
                    </p>
                    <div className="mt-auto pt-3 flex items-center gap-4 text-xs">
                      <button
                        type="button"
                        onClick={() => onSelectPlace(stop.slug)}
                        className="font-semibold text-[#7C2D12] hover:text-[#EA580C]"
                      >
                        View Place Details
                      </button>
                      <a
                        href={getGoogleMapsDirectionsUrl(
                          stop.latitude,
                          stop.longitude,
                          stop.name
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#57534E] hover:text-[#EA580C]"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        Directions
                      </a>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Interactive Trail Map */}
          <div className="lg:col-span-5 space-y-6">
            <DelhiFoodMap
              items={mapMarkers}
              heightClass="h-[460px]"
              onSelectPlace={onSelectPlace}
            />

            {/* Saved Trip Plans */}
            {firebaseUser && (
              <div className="bg-white rounded-2xl border border-stone-200/80 p-5">
                <h3 className="font-display text-lg font-bold text-[#292524] mb-3">
                  Your Saved Food Trails
                </h3>
                {savedPlans.length === 0 ? (
                  <p className="text-xs text-[#78716C]">
                    You haven&apos;t saved any food trips yet. Click &quot;Save
                    Trip Plan&quot; to store this itinerary in your account.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {savedPlans.map((sp) => (
                      <li
                        key={sp.id}
                        className="p-3 rounded-lg bg-[#FFF7ED] flex items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setPlan({
                              title: sp.title,
                              locality: sp.locality,
                              totalBudget: sp.totalBudget,
                              peopleCount: sp.peopleCount,
                              budgetPerPerson: Math.floor(
                                sp.totalBudget / Math.max(1, sp.peopleCount)
                              ),
                              dietaryPreference: sp.dietaryPreference,
                              estimatedCostPerPerson: sp.stops.reduce(
                                (sum, s) => sum + s.estimatedCostPerPerson,
                                0
                              ),
                              totalEstimatedGroupCost:
                                sp.stops.reduce(
                                  (sum, s) => sum + s.estimatedCostPerPerson,
                                  0
                                ) * sp.peopleCount,
                              remainingBudget:
                                sp.totalBudget -
                                sp.stops.reduce(
                                  (sum, s) => sum + s.estimatedCostPerPerson,
                                  0
                                ) *
                                  sp.peopleCount,
                              stops: sp.stops,
                            })
                          }
                          className="text-left min-w-0 flex-1"
                        >
                          <p className="text-sm font-semibold text-[#7C2D12] truncate">
                            {sp.title}
                          </p>
                          <p className="text-xs text-[#57534E] tabular-nums">
                            ₹{sp.totalBudget.toLocaleString('en-IN')} ·{' '}
                            {sp.stops.length} stops
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteSaved(sp.id)}
                          aria-label={`Delete ${sp.title}`}
                          className="p-2 text-[#78716C] hover:text-red-700 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
