import { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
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

  // Tier 2 Google Maps Demo Key quota state
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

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
    if (page === 'discover' && recResults.length === 0 && !recLoading && !searchQueryLabel) {
      void runRecommendation(recValues, false);
    }
  }, [page, recResults.length, recLoading, searchQueryLabel, recValues, runRecommendation]);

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

      <Header currentPage={page} onNavigate={navigate} />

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
            onRunRecommendation={(vals) => void runRecommendation(vals, false)}
            onSelectPlace={handleSelectPlace}
          />
        )}

        {page === 'detail' && selectedSlug && (
          <PlaceDetailPage
            slug={selectedSlug}
            onBack={() => navigate(previousPage)}
            onSelectPlace={handleSelectPlace}
          />
        )}

        {page === 'explore' && (
          <ExploreDelhiPage
            localities={localities}
            loading={catalogLoading}
            onSelectLocality={handleSelectLocality}
            onSelectPlace={handleSelectPlace}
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
          <TripPlannerPage onSelectPlace={handleSelectPlace} />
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
          <AdminDashboardPage onPlacesMutated={() => void loadCatalog()} />
        )}
      </main>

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
