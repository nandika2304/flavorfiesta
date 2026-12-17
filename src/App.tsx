import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Scale, X } from 'lucide-react';
import { CreateLocalityModal } from './components/CreateLocalityModal.tsx';
import { Footer } from './components/Footer.tsx';
import { Header } from './components/Header.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { api } from './lib/api.ts';
import { AdminDashboardPage } from './pages/AdminDashboardPage.tsx';
import {
  BudgetExplorerPage,
  CategoriesPage,
} from './pages/CategoriesBudgetPages.tsx';
import {
  AboutPage,
  ContactPage,
  FavoritesPage,
} from './pages/CommunityPages.tsx';
import { ComparePage } from './pages/ComparePage.tsx';
import { DiscoverPage } from './pages/DiscoverPage.tsx';
import { ExploreDelhiPage } from './pages/ExploreDelhiPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { PlaceDetailPage } from './pages/PlaceDetailPage.tsx';
import { TripPlannerPage } from './pages/TripPlannerPage.tsx';
import type {
  FoodPlace,
  LocalityItem,
  PageView,
  RecommendationFormValues,
  RecommendationResult,
} from './types.ts';

const DEFAULT_REC_VALUES: RecommendationFormValues = {
  locality: 'Kamla Nagar',
  budgetPerPerson: 500,
  categories: ['Street Food'],
  cuisine: 'Any',
  dietaryPreference: 'Any',
  peopleCount: 2,
  craving: '',
  atmosphere: 'Any',
  distancePreference: 'nearby',
};

const COMPARE_STORAGE_KEY = 'flavor_fiesta_compare_ids_v1';

function loadInitialCompareIds(): number[] {
  try {
    const raw = sessionStorage.getItem(COMPARE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((n) => Number(n))
      .filter((n) => Number.isInteger(n) && n > 0)
      .slice(0, 4);
  } catch {
    return [];
  }
}

function FlavorFiestaShell() {
  const { authError, clearAuthError } = useAuth();
  const [page, setPage] = useState<PageView>('home');
  const [previousPage, setPreviousPage] = useState<PageView>('discover');
  const [selectedSlug, setSelectedSlug] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Street Food');
  const [selectedBudgetRange, setSelectedBudgetRange] = useState<{
    min: number;
    max: number;
  } | null>(null);

  const [localities, setLocalities] = useState<LocalityItem[]>([]);
  const [places, setPlaces] = useState<FoodPlace[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [recValues, setRecValues] =
    useState<RecommendationFormValues>(DEFAULT_REC_VALUES);
  const [recResults, setRecResults] = useState<RecommendationResult[]>([]);
  const [recLoading, setRecLoading] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);
  const [searchQueryLabel, setSearchQueryLabel] = useState<string | undefined>(
    undefined
  );

  // Cross-feature Smart Comparison selection state (2-4 places)
  const [compareIds, setCompareIds] = useState<number[]>(loadInitialCompareIds);
  const [toastNotice, setToastNotice] = useState<string | null>(null);

  // Global "+ Create New Locality" modal state
  const [createLocalityOpen, setCreateLocalityOpen] = useState(false);

  // Tier 2 Google Maps Demo Key quota state
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    try {
      sessionStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(compareIds));
    } catch {
      // Ignore storage errors
    }
  }, [compareIds]);

  useEffect(() => {
    if (!toastNotice) return;
    const timer = setTimeout(() => setToastNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [toastNotice]);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () =>
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const [locRes, placesRes] = await Promise.all([
        api.getLocalities(),
        api.getFoodPlaces({ sort: 'popularity' }),
      ]);
      setLocalities(locRes.localities || []);
      setPlaces(placesRes.places || []);
    } catch (err: unknown) {
      setCatalogError(
        err instanceof Error
          ? err.message
          : 'Unable to load Delhi food catalog.'
      );
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const navigate = useCallback((nextPage: PageView) => {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleToggleCompare = useCallback(
    (placeId: number) => {
      setCompareIds((prev) => {
        if (prev.includes(placeId)) {
          return prev.filter((id) => id !== placeId);
        }
        if (prev.length >= 4) {
          setToastNotice(
            'You can compare up to 4 food places at a time. Remove one to add another.'
          );
          return prev;
        }
        return [...prev, placeId];
      });
    },
    []
  );

  const handleRemoveFromCompare = useCallback((placeId: number) => {
    setCompareIds((prev) => prev.filter((id) => id !== placeId));
  }, []);

  const comparePlacesList = useMemo(
    () =>
      compareIds
        .map((id) => places.find((p) => p.id === id))
        .filter((p): p is FoodPlace => Boolean(p)),
    [compareIds, places]
  );

  const runRecommendation = useCallback(
    async (values: RecommendationFormValues, navigateToDiscover = true) => {
      setRecValues(values);
      setSearchQueryLabel(undefined);
      setRecLoading(true);
      setRecError(null);
      if (navigateToDiscover) {
        navigate('discover');
      }
      try {
        const res = await api.getRecommendations(values);
        setRecResults(res.results || []);
      } catch (err: unknown) {
        setRecError(
          err instanceof Error
            ? err.message
            : 'Unable to compute recommendations.'
        );
      } finally {
        setRecLoading(false);
      }
    },
    [navigate]
  );

  const handleQuickSearch = useCallback(
    async (term: string) => {
      setSearchQueryLabel(term);
      setRecLoading(true);
      setRecError(null);
      navigate('discover');
      try {
        const res = await api.getFoodPlaces({ search: term, sort: 'popularity' });
        const mapped: RecommendationResult[] = (res.places || []).map((p) => ({
          ...p,
          matchScore: Math.min(98, Math.max(78, p.popularityScore)),
          exactLocality: true,
          estimatedGroupTotal: p.estimatedPricePerPerson * recValues.peopleCount,
          recommendationReason: `Matches your search for "${term}" in ${p.locality}.`,
        }));
        setRecResults(mapped);
      } catch (err: unknown) {
        setRecError(
          err instanceof Error ? err.message : 'Unable to complete search.'
        );
      } finally {
        setRecLoading(false);
      }
    },
    [navigate, recValues.peopleCount]
  );

  const handleSelectPlace = useCallback(
    (slug: string) => {
      setPreviousPage(page === 'detail' ? previousPage : page);
      setSelectedSlug(slug);
      navigate('detail');
    },
    [navigate, page, previousPage]
  );

  const handleSelectLocality = useCallback(
    (localityName: string) => {
      void runRecommendation({
        ...DEFAULT_REC_VALUES,
        locality: localityName,
        budgetPerPerson: 600,
        categories: [],
        distancePreference: 'strict',
      });
    },
    [runRecommendation]
  );

  const handleSelectCategory = useCallback(
    (category: string) => {
      setSelectedCategory(category);
      navigate('categories');
    },
    [navigate]
  );

  const handleSelectBudgetTier = useCallback(
    (min: number, max: number) => {
      setSelectedBudgetRange({ min, max });
      navigate('budget');
    },
    [navigate]
  );

  // Ensure Discover has initial recommendations when opened directly from header
  useEffect(() => {
    if (
      page === 'discover' &&
      recResults.length === 0 &&
      !recLoading &&
      !searchQueryLabel
    ) {
      void runRecommendation(recValues, false);
    }
  }, [
    page,
    recResults.length,
    recLoading,
    searchQueryLabel,
    recValues,
    runRecommendation,
  ]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF7ED] text-[#292524]">
      {/* Tier 2 Google Maps Demo Key Quota Banner */}
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Header
        currentPage={page}
        onNavigate={navigate}
        compareCount={compareIds.length}
      />

      {toastNotice && (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-4">
          <div className="p-3.5 rounded-xl bg-[#7C2D12] text-white text-xs sm:text-sm flex items-center justify-between gap-3 shadow-sm">
            <span>{toastNotice}</span>
            <button
              type="button"
              onClick={() => setToastNotice(null)}
              aria-label="Dismiss notification"
              className="p-1 hover:text-[#FDBA74]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {authError && (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-4">
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs sm:text-sm flex items-center justify-between gap-3">
            <span>{authError}</span>
            <button
              type="button"
              onClick={clearAuthError}
              aria-label="Dismiss notice"
              className="p-1 hover:text-amber-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {catalogError && (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-4">
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm flex items-center justify-between gap-4">
            <span>{catalogError}</span>
            <button
              type="button"
              onClick={() => void loadCatalog()}
              className="px-3 py-1.5 rounded-md bg-red-800 text-white text-xs font-semibold shrink-0"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {page === 'home' && (
          <HomePage
            localities={localities}
            places={places}
            loading={catalogLoading}
            compareIds={compareIds}
            onToggleCompare={handleToggleCompare}
            onOpenCreateLocality={() => setCreateLocalityOpen(true)}
            onRunRecommendation={(vals) => void runRecommendation(vals)}
            onQuickSearch={(term) => void handleQuickSearch(term)}
            onSelectPlace={handleSelectPlace}
            onSelectLocality={handleSelectLocality}
            onSelectCategory={handleSelectCategory}
            onSelectBudgetTier={handleSelectBudgetTier}
            onNavigate={navigate}
          />
        )}

        {page === 'discover' && (
          <DiscoverPage
            formValues={recValues}
            results={recResults}
            loading={recLoading}
            error={recError}
            searchQueryLabel={searchQueryLabel}
            localities={localities}
            compareIds={compareIds}
            onToggleCompare={handleToggleCompare}
            onOpenCreateLocality={() => setCreateLocalityOpen(true)}
            onRunRecommendation={(vals) => void runRecommendation(vals, false)}
            onSelectPlace={handleSelectPlace}
          />
        )}

        {page === 'detail' && selectedSlug && (
          <PlaceDetailPage
            slug={selectedSlug}
            onBack={() => navigate(previousPage)}
            onSelectPlace={handleSelectPlace}
            compareIds={compareIds}
            onToggleCompare={handleToggleCompare}
            onCoverUpdated={() => void loadCatalog()}
          />
        )}

        {page === 'explore' && (
          <ExploreDelhiPage
            localities={localities}
            loading={catalogLoading}
            onSelectLocality={handleSelectLocality}
            onSelectPlace={handleSelectPlace}
            onOpenCreateLocality={() => setCreateLocalityOpen(true)}
            onLocalitiesChanged={() => void loadCatalog()}
          />
        )}

        {page === 'compare' && (
          <ComparePage
            allPlaces={places}
            localities={localities}
            selectedPlaceIds={compareIds}
            onSetCompareIds={setCompareIds}
            onRemoveFromCompare={handleRemoveFromCompare}
            onOpenPlace={handleSelectPlace}
            onFindMorePlaces={() => navigate('discover')}
            onOpenCreateLocality={() => setCreateLocalityOpen(true)}
          />
        )}

        {page === 'categories' && (
          <CategoriesPage
            places={places}
            initialCategory={selectedCategory}
            onSelectPlace={handleSelectPlace}
          />
        )}

        {page === 'budget' && (
          <BudgetExplorerPage
            places={places}
            initialRange={selectedBudgetRange}
            onSelectPlace={handleSelectPlace}
          />
        )}

        {page === 'planner' && (
          <TripPlannerPage
            onSelectPlace={handleSelectPlace}
            localities={localities}
            onOpenCreateLocality={() => setCreateLocalityOpen(true)}
          />
        )}

        {page === 'favorites' && (
          <FavoritesPage
            onSelectPlace={handleSelectPlace}
            onExplore={() => navigate('discover')}
          />
        )}

        {page === 'about' && (
          <AboutPage onStartDiscover={() => navigate('discover')} />
        )}

        {page === 'contact' && <ContactPage />}

        {page === 'admin' && (
          <AdminDashboardPage
            onPlacesMutated={() => void loadCatalog()}
            onOpenCreateLocality={() => setCreateLocalityOpen(true)}
          />
        )}
      </main>

      {/* Floating Comparison Selection Tray (when 1-4 places selected on non-compare views) */}
      {comparePlacesList.length > 0 && page !== 'compare' && (
        <div className="fixed bottom-4 inset-x-0 z-40 px-4 pointer-events-none">
          <div className="max-w-4xl mx-auto bg-[#292524] text-white rounded-2xl shadow-xl border border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 pointer-events-auto">
            <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FDBA74] whitespace-nowrap">
                <Scale className="w-4 h-4" />
                Compare ({comparePlacesList.length}/4):
              </span>
              {comparePlacesList.map((p) => (
                <span
                  key={p.id}
                  className="inline-flex items-center gap-1.5 bg-white/10 px-2.5 py-1 rounded-lg text-xs font-medium"
                >
                  <span className="max-w-[130px] truncate">{p.name}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveFromCompare(p.id)}
                    aria-label={`Remove ${p.name} from comparison`}
                    className="hover:text-[#FDBA74]"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCompareIds([])}
                className="px-2.5 py-1.5 rounded-lg text-xs text-stone-300 hover:text-white"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => navigate('compare')}
                className="px-4 py-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                {comparePlacesList.length >= 2
                  ? 'Compare Now'
                  : 'Add 1 More & Compare'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      <CreateLocalityModal
        isOpen={createLocalityOpen}
        onClose={() => setCreateLocalityOpen(false)}
        onLocalityCreated={(res) => {
          setToastNotice(res.message);
          if (res.mode === 'published') {
            void loadCatalog();
          }
        }}
      />

      <Footer onNavigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <FlavorFiestaShell />
    </AuthProvider>
  );
}
