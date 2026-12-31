import { Menu, Search, X } from 'lucide-react';
import { useState } from 'react';
import type { ProductCategory, StoreSettings } from '../types';

interface HeaderProps {
  settings: StoreSettings;
  cartCount: number;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onGoHome: (category?: ProductCategory | 'All') => void;
  onOpenCart: () => void;
  onSearchSubmit: () => void;
}

export function Header({
  settings,
  cartCount,
  searchQuery,
  onSearchChange,
  onGoHome,
  onOpenCart,
  onSearchSubmit,
}: HeaderProps) {
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const showAnnouncement =
    settings.announcementEnabled && !bannerDismissed && settings.announcementText.trim();

  const hiddenSet = new Set<ProductCategory>(settings.hiddenCategories ?? []);
  const navItems: { label: string; category: ProductCategory; action: () => void; isActive?: boolean }[] = (
    [
      { label: 'Trending', category: 'Trending Product', action: () => onGoHome('Trending Product') },
      { label: 'Combo Offer', category: 'Combo Offer', action: () => onGoHome('Combo Offer') },
      { label: 'T-Shirts', category: 'T-Shirt', action: () => onGoHome('T-Shirt') },
      { label: 'Bags', category: 'Bags', action: () => onGoHome('Bags') },
      { label: 'Jewelry', category: 'Jewelry', action: () => onGoHome('Jewelry') },
      { label: 'Lifestyle', category: 'Lifestyle Product', action: () => onGoHome('Lifestyle Product') },
      { label: 'Gadgets', category: 'Electronic Gadget', action: () => onGoHome('Electronic Gadget') },
      { label: 'Toys', category: 'Toy', action: () => onGoHome('Toy') },
    ] as const
  ).filter((item) => !hiddenSet.has(item.category));

  return (
    <div className="sticky top-0 z-40 w-full bg-white">
      {showAnnouncement && (
        <div className="announcement-marquee-wrap relative flex h-[34px] items-center overflow-hidden bg-[#16423C] text-xs font-medium tracking-wide text-white">
          <div className="announcement-marquee-track flex items-center whitespace-nowrap">
            {[0, 1].map((dup) => {
              const items = settings.announcementText
                .split(/[·|]+/)
                .map((part) => part.trim())
                .filter(Boolean);
              const tickerItems = items.length > 0 ? items : [settings.announcementText];
              return (
                <div
                  key={dup}
                  aria-hidden={dup === 1}
                  className="flex shrink-0 items-center"
                >
                  {tickerItems.map((phrase, idx) => (
                    <span
                      key={`${dup}-${idx}`}
                      className="inline-flex items-center px-6"
                    >
                      <span>{phrase}</span>
                      <span className="ml-6 h-1 w-1 rounded-full bg-white/45" />
                    </span>
                  ))}
                </div>
              );
            })}
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-[#16423C] to-transparent" />
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss announcement"
            className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded bg-[#16423C] p-1 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <header className="border-b border-neutral-200 bg-white/95 backdrop-blur-sm">
        <div className="flex h-16 w-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
          {/* Left Group: Mobile Menu + Brand Wordmark + Primary Navigation */}
          <div className="flex items-center gap-2 sm:gap-4 md:gap-7 lg:gap-9 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              className="flex h-10 w-10 items-center justify-center rounded-md text-neutral-700 hover:bg-neutral-100 lg:hidden shrink-0"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onGoHome('All');
              }}
              className="font-display text-xl font-semibold tracking-tight text-neutral-950 whitespace-nowrap shrink-0 transition-opacity hover:opacity-80"
            >
              {settings.storeName}
            </button>

            <nav aria-label="Primary" className="hidden lg:flex items-center gap-5">
              {navItems.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.action}
                  className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    item.isActive
                      ? 'text-[#16423C]'
                      : 'text-neutral-600 hover:text-neutral-950'
                  }`}
                >
                  {item.label}
                  {item.isActive && (
                    <span className="absolute inset-x-0 -bottom-0.5 h-px bg-[#16423C]" />
                  )}
                </button>
              ))}
            </nav>
          </div>

          {/* Right Group: Search + Text-Only Add to Cart Button (No Bag Icon) */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search"
              className="flex h-10 w-10 items-center justify-center rounded-md text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-neutral-950"
            >
              <Search className="h-[18px] w-[18px]" />
            </button>

            <button
              type="button"
              onClick={onOpenCart}
              className="flex h-10 items-center rounded-md bg-[#16423C] px-4 text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#0F2F2B] tabular-nums"
            >
              {cartCount > 0 ? `Add to Cart (${cartCount})` : 'Add to Cart'}
            </button>
          </div>
        </div>

        {searchOpen && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSearchSubmit();
            }}
            className="border-t border-neutral-200 bg-white px-4 py-3 sm:px-6 lg:px-10"
          >
            <div className="flex w-full items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search products..."
                  className="h-10 w-full rounded-md border border-neutral-300 bg-white pl-9 pr-9 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-[#16423C]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="h-10 rounded-md bg-[#16423C] px-4 text-sm font-medium text-white"
              >
                Search
              </button>
            </div>
          </form>
        )}

        {mobileMenuOpen && (
          <div className="border-t border-neutral-200 bg-white px-4 py-3 lg:hidden">
            <nav className="flex flex-col divide-y divide-neutral-100">
              {navItems.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    item.action();
                  }}
                  className={`flex h-11 items-center justify-between text-left text-sm font-medium ${
                    item.isActive ? 'text-[#16423C]' : 'text-neutral-800'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </div>
        )}
      </header>
    </div>
  );
}
