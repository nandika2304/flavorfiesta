import { ArrowRight, IndianRupee } from 'lucide-react';
import { FoodImage } from '../components/FoodImage.tsx';
import type { LocalityItem } from '../types.ts';

interface ExploreDelhiPageProps {
  localities: LocalityItem[];
  loading: boolean;
  onSelectLocality: (localityName: string) => void;
  onSelectPlace: (slug: string) => void;
}

export function ExploreDelhiPage({
  localities,
  loading,
  onSelectLocality,
  onSelectPlace,
}: ExploreDelhiPageProps) {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="max-w-3xl mb-10">
        <p className="text-xs font-semibold text-[#EA580C]">
          12 Iconic Culinary Neighbourhoods
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#292524] mt-1">
          Explore Delhi by Locality
        </h1>
        <p className="text-sm sm:text-base text-[#57534E] mt-2 leading-relaxed">
          Every Delhi neighbourhood has its own signature flavour profile—from
          Old Delhi&apos;s saffron jalebis and Mughlai charcoal grills to Majnu
          Ka Tilla&apos;s Himalayan momo alleys and South Delhi&apos;s artisanal
          courtyards.
        </p>
      </div>

      {loading && localities.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-80 rounded-2xl bg-stone-200/70 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {localities.map((loc) => (
            <article
              key={loc.id}
              className="bg-white rounded-2xl border border-stone-200/80 overflow-hidden flex flex-col shadow-xs"
            >
              <div className="relative h-56 overflow-hidden">
                <FoodImage
                  src={loc.imageUrl}
                  alt={loc.name}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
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
          ))}
        </div>
      )}
    </div>
  );
}
