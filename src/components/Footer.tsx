import type { PageView } from '../types.ts';

interface FooterProps {
  onNavigate: (page: PageView) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="bg-[#292524] text-stone-300 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 pb-10 border-b border-stone-700/80">
          <div className="md:col-span-2">
            <h2 className="font-display text-2xl font-bold text-white">
              Flavor Fiesta
            </h2>
            <p className="text-sm text-stone-300 mt-3 max-w-md leading-relaxed">
              Discover Delhi, One Bite at a Time. Find curated street food stalls, heritage kitchens, and neighbourhood cafes matched to your exact budget, locality, and cravings.
            </p>
            <p className="text-xs text-stone-400 mt-4">
              Seeded entries are transparently labelled as Demo Listings until verified by a Flavor Fiesta administrator. Maps powered by Google Maps Platform.
            </p>
          </div>

          <div>
            <h3 className="font-sans text-sm font-semibold text-white mb-4">
              Explore Delhi
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('discover')}
                  className="hover:text-[#F97316] transition-colors"
                >
                  Discover Food
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('explore')}
                  className="hover:text-[#F97316] transition-colors"
                >
                  Delhi Localities
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('compare')}
                  className="hover:text-[#F97316] transition-colors"
                >
                  Compare Food Places
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('categories')}
                  className="hover:text-[#F97316] transition-colors"
                >
                  Food Categories
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('budget')}
                  className="hover:text-[#F97316] transition-colors"
                >
                  Budget Explorer
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('planner')}
                  className="hover:text-[#F97316] transition-colors"
                >
                  Food Trip Planner
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-sans text-sm font-semibold text-white mb-4">
              Company & Tools
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('about')}
                  className="hover:text-[#F97316] transition-colors"
                >
                  About Us
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('contact')}
                  className="hover:text-[#F97316] transition-colors"
                >
                  Contact & Suggest a Spot
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('favorites')}
                  className="hover:text-[#F97316] transition-colors"
                >
                  Saved Places
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="hover:text-[#F97316] transition-colors"
                >
                  Admin Dashboard
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-400">
          <p>© {new Date().getFullYear()} Flavor Fiesta. Built for Delhi food explorers.</p>
          <div className="flex items-center gap-4">
            <a
              href="https://maps.google.com/help/terms_maps/?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-stone-200 transition-colors"
            >
              Google Maps Terms
            </a>
            <span aria-hidden="true">·</span>
            <a
              href="https://policies.google.com/privacy?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-stone-200 transition-colors"
            >
              Privacy Policy
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
