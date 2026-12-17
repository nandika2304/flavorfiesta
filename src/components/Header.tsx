import { useState } from 'react';
import {
  Heart,
  LogOut,
  Menu,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import type { PageView } from '../types.ts';

interface HeaderProps {
  currentPage: PageView;
  onNavigate: (page: PageView) => void;
  compareCount?: number;
}

const PRIMARY_NAV: Array<{ label: string; page: PageView }> = [
  { label: 'Home', page: 'home' },
  { label: 'Discover', page: 'discover' },
  { label: 'Explore Delhi', page: 'explore' },
  { label: 'Compare', page: 'compare' },
  { label: 'Trip Planner', page: 'planner' },
];

export function Header({
  currentPage,
  onNavigate,
  compareCount = 0,
}: HeaderProps) {
  const { appUser, firebaseUser, favoriteIds, signInWithGoogle, signOut } =
    useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  const handleNav = (page: PageView) => {
    onNavigate(page);
    setMenuOpen(false);
    setAccountOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-stone-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand wordmark (single-line, editorial Playfair Display) */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="font-display text-2xl font-semibold tracking-[-0.015em] text-[#7C2D12] hover:text-[#EA580C] transition-colors whitespace-nowrap shrink-0"
        >
          Flavor Fiesta
        </button>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium tracking-[0.01em] text-[#57534E]"
        >
          {PRIMARY_NAV.map((item) => {
            const active = currentPage === item.page;
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => handleNav(item.page)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-[#7C2D12] font-semibold'
                    : 'hover:text-[#292524]'
                }`}
              >
                {item.label}
                {item.page === 'compare' && compareCount > 0 && (
                  <span className="ml-1 text-[#EA580C] tabular-nums">
                    ({compareCount})
                  </span>
                )}
                {active && (
                  <span className="absolute left-0 right-0 -bottom-[19px] h-0.5 bg-[#F97316]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action / Account trigger */}
        <div className="flex items-center gap-3 shrink-0">
          {firebaseUser ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-[#7C2D12] text-white hover:bg-[#EA580C] transition-colors whitespace-nowrap shrink-0"
              >
                <User className="w-4 h-4" />
                <span className="max-w-[110px] truncate">
                  {appUser?.displayName?.split(' ')[0] ||
                    firebaseUser.displayName?.split(' ')[0] ||
                    'Account'}
                </span>
              </button>

              {accountOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl bg-white border border-stone-200 shadow-lg py-2 z-50">
                  <div className="px-4 py-2 border-b border-stone-100">
                    <p className="text-xs font-semibold text-[#292524] truncate">
                      {appUser?.displayName || firebaseUser.displayName || 'Foodie'}
                    </p>
                    <p className="text-xs text-[#78716C] truncate">
                      {appUser?.email || firebaseUser.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNav('favorites')}
                    className="w-full px-4 py-2.5 text-left text-sm text-[#292524] hover:bg-[#FFF7ED] flex items-center justify-between"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Heart className="w-4 h-4 text-[#F97316]" />
                      Saved Places
                    </span>
                    <span className="text-xs text-[#78716C] tabular-nums">
                      {favoriteIds.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNav('categories')}
                    className="w-full px-4 py-2.5 text-left text-sm text-[#292524] hover:bg-[#FFF7ED]"
                  >
                    Food Categories
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNav('budget')}
                    className="w-full px-4 py-2.5 text-left text-sm text-[#292524] hover:bg-[#FFF7ED]"
                  >
                    Budget Explorer
                  </button>
                  {appUser?.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => handleNav('admin')}
                      className="w-full px-4 py-2.5 text-left text-sm font-medium text-[#7C2D12] hover:bg-[#FFF7ED] flex items-center gap-2"
                    >
                      <ShieldCheck className="w-4 h-4 text-[#EA580C]" />
                      Admin Dashboard
                    </button>
                  )}
                  <div className="border-t border-stone-100 mt-1 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        void signOut();
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-[#78716C] hover:text-[#292524] hover:bg-stone-50 flex items-center gap-2"
                    >
                      <LogOut className="w-4 h-4" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#F97316] text-white hover:bg-[#EA580C] transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-lg text-[#292524] hover:bg-[#FFF7ED]"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {menuOpen && (
        <div className="md:hidden bg-white border-t border-stone-200 px-4 py-3 space-y-1">
          {[
            ...PRIMARY_NAV,
            { label: 'Food Categories', page: 'categories' as PageView },
            { label: 'Budget Explorer', page: 'budget' as PageView },
            { label: 'Saved Places', page: 'favorites' as PageView },
            { label: 'About Us', page: 'about' as PageView },
            { label: 'Contact Us', page: 'contact' as PageView },
            ...(appUser?.role === 'admin'
              ? [{ label: 'Admin Dashboard', page: 'admin' as PageView }]
              : []),
          ].map((item) => (
            <button
              key={item.page}
              type="button"
              onClick={() => handleNav(item.page)}
              className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                currentPage === item.page
                  ? 'bg-[#FFF7ED] text-[#7C2D12] font-semibold'
                  : 'text-[#57534E] hover:bg-stone-50'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </header>
  );
}
