import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Clock,
  IndianRupee,
  Plus,
  Search,
} from 'lucide-react';
import { CoverImageCustomizerModal } from '../components/CoverImageCustomizerModal.tsx';
import { FoodImage } from '../components/FoodImage.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { api } from '../lib/api.ts';
import type { LocalityItem, LocalitySubmissionItem } from '../types.ts';

interface ExploreDelhiPageProps {
  localities: LocalityItem[];
  loading: boolean;
  onSelectLocality: (localityName: string) => void;
  onSelectPlace: (slug: string) => void;
  onOpenCreateLocality: () => void;
  onLocalitiesChanged?: () => void;
}

export function ExploreDelhiPage({
  localities,
  loading,
  onSelectLocality,
  onSelectPlace,
  onOpenCreateLocality,
  onLocalitiesChanged,
}: ExploreDelhiPageProps) {
  const { appUser, getToken, getEffectiveCoverUrl, hasCustomCover } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [mySubmissions, setMySubmissions] = useState<LocalitySubmissionItem[]>(
    []
  );
  const [customizingLocality, setCustomizingLocality] =
    useState<LocalityItem | null>(null);

  useEffect(() => {
    let active = true;
    if (!appUser) {
      setMySubmissions([]);
      return;
    }
    void (async () => {
      try {
        const token = await getToken();
        if (!token) return;
        const res = await api.getMyLocalitySubmissions(token);
        if (active) setMySubmissions(res.submissions || []);
      } catch {
        // Ignore transient submission lookup errors
      }
    })();
    return () => {
      active = false;
    };
  }, [appUser, getToken, localities.length]);

  const filteredLocalities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return localities;
    return localities.filter(
      (loc) =>
        loc.name.toLowerCase().includes(q) ||
        loc.description.toLowerCase().includes(q) ||
        (loc.city && loc.city.toLowerCase().includes(q)) ||
        loc.famousCategories.some((cat) => cat.toLowerCase().includes(q))
    );
  }, [localities, searchQuery]);

  const pendingUserSubmissions = mySubmissions.filter(
    (s) => s.approvalStatus === 'pending'
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#EA580C]">
            {localities.length} Approved Delhi Culinary Neighbourhoods
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#292524] mt-1">
            Explore Delhi by Locality
          </h1>
          <p className="text-sm sm:text-base text-[#57534E] mt-2 leading-relaxed">
            Every Delhi neighbourhood has its own signature flavour profile—from
            Old Delhi&apos;s saffron jalebis and Mughlai charcoal grills to
            Majnu Ka Tilla&apos;s Himalayan momo alleys and South Delhi&apos;s
            artisanal courtyards.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCreateLocality}
          className="self-start lg:self-end inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          + Create New Locality
        </button>
      </div>

      {/* Live Locality Search Bar */}
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white rounded-2xl border border-stone-200/80 p-3.5 shadow-xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Delhi localities by name, area, or cuisine (e.g., Kamla Nagar, Momos, Chaat)..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-stone-200 bg-[#FFF7ED]/40 text-sm text-[#292524] placeholder:text-[#78716C] focus:outline-none focus:border-[#F97316]"
          />
        </div>
        <span className="text-xs font-medium text-[#78716C] px-2 tabular-nums whitespace-nowrap">
          Showing {filteredLocalities.length} of {localities.length} localities
        </span>
      </div>

      {/* User's Pending Locality Submissions Banner (private to submitter until admin approval) */}
      {pendingUserSubmissions.length > 0 && (
        <div className="mb-8 rounded-2xl border border-[#F97316]/30 bg-white p-4 sm:p-5 shadow-xs">
          <div className="flex items-start gap-3">
            <Clock className="w-5 h-5 text-[#EA580C] shrink-0 mt-0.5" />
            <div className="space-y-1.5 flex-1">
              <p className="text-sm font-semibold text-[#7C2D12]">
                Your Pending Locality Proposals ({pendingUserSubmissions.length})
              </p>
              <p className="text-xs text-[#57534E]">
                These submissions are awaiting admin approval and will appear publicly across Flavor Fiesta once verified:
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {pendingUserSubmissions.map((sub) => (
                  <span
                    key={sub.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#FFF7ED] border border-[#7C2D12]/15 text-xs font-medium text-[#7C2D12]"
                  >
                    {sub.areaName}, {sub.city} · Pending Review
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {loading && localities.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-80 rounded-2xl bg-stone-200/70 animate-pulse"
            />
          ))}
        </div>
      ) : filteredLocalities.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center space-y-3">
          <h2 className="font-display text-2xl font-bold text-[#292524]">
            No approved locality matched &ldquo;{searchQuery}&rdquo;
          </h2>
          <p className="text-sm text-[#57534E] max-w-md mx-auto">
            Don&apos;t see your favourite Delhi food hub yet? Propose it now and our team will review and publish it.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-[#57534E] hover:bg-stone-50"
            >
              Clear Search
            </button>
            <button
              type="button"
              onClick={onOpenCreateLocality}
              className="px-4 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              + Create New Locality
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {filteredLocalities.map((loc) => {
            const effectiveCover = getEffectiveCoverUrl(
              'area',
              loc.id,
              loc.imageUrl
            );
            return (
              <article
                key={loc.id}
                className="bg-white rounded-2xl border border-stone-200/80 overflow-hidden flex flex-col shadow-xs"
              >
                <div className="relative h-56 overflow-hidden">
                  <FoodImage
                    src={effectiveCover}
                    alt={loc.name}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                  <button
                    type="button"
                    onClick={() => setCustomizingLocality(loc)}
                    className="absolute top-3 right-3 px-3 py-1.5 rounded-lg bg-white/95 hover:bg-white text-[#7C2D12] text-[11px] font-semibold inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#F97316]" />
                    Customize Cover Image
                  </button>
                  <div className="absolute bottom-4 left-5 right-5 text-white flex items-end justify-between gap-4">
                    <div>
                      <h2 className="font-display text-2xl font-bold">
                        {loc.name}
                      </h2>
                      <p className="text-xs text-[#FDBA74] mt-0.5">
                        {loc.famousCategories.slice(0, 4).join(' · ')}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[11px] text-stone-200">Avg. Budget</p>
                      <p className="text-sm font-bold tabular-nums inline-flex items-center">
                        <IndianRupee className="w-3.5 h-3.5" />
                        {loc.avgBudget}/person
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-6 flex-1 flex flex-col">
                  <p className="text-sm text-[#57534E] leading-relaxed">
                    {loc.description}
                  </p>

                  {loc.featuredPlaces.length > 0 && (
                    <div className="mt-5 pt-4 border-t border-stone-100">
                      <p className="text-xs font-semibold text-[#7C2D12] mb-2">
                        Featured & Budget-Friendly Highlights
                      </p>
                      <ul className="space-y-2">
                        {loc.featuredPlaces.map((fp) => (
                          <li
                            key={fp.id}
                            className="flex items-center justify-between gap-3 text-sm"
                          >
                            <button
                              type="button"
                              onClick={() => onSelectPlace(fp.slug)}
                              className="text-left font-medium text-[#292524] hover:text-[#EA580C] truncate transition-colors"
                            >
                              {fp.name}
                            </button>
                            <span className="text-xs font-semibold text-[#78716C] tabular-nums whitespace-nowrap shrink-0">
                              ₹{fp.estimatedPricePerPerson}/person
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="mt-auto pt-5 flex items-center justify-between border-t border-stone-100">
                    <span className="text-xs text-[#78716C] tabular-nums">
                      {loc.placeCount}{' '}
                      {loc.placeCount === 1 ? 'food place' : 'food places'} listed
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectLocality(loc.name)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      View Food Places
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {customizingLocality && (
        <CoverImageCustomizerModal
          isOpen={Boolean(customizingLocality)}
          onClose={() => setCustomizingLocality(null)}
          title={customizingLocality.name}
          subtitle="Upload from Camera Roll, File Picker, or Take a Photo"
          currentImageUrl={getEffectiveCoverUrl(
            'area',
            customizingLocality.id,
            customizingLocality.imageUrl
          )}
          defaultImageUrl={customizingLocality.imageUrl}
          entityType="area"
          entityId={customizingLocality.id}
          hasCustomOverride={hasCustomCover('area', customizingLocality.id)}
          onSaved={(_newUrl, scope) => {
            if (scope === 'global') {
              onLocalitiesChanged?.();
            }
          }}
          onRemoved={() => {
            onLocalitiesChanged?.();
          }}
        />
      )}
    </div>
  );
}
