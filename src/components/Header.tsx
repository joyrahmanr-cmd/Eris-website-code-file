import { Heart, MapPin, Menu, Search, ShoppingCart, X } from 'lucide-react';
import { useState } from 'react';
import type { ProductCategory, StoreSettings } from '../types';

interface HeaderProps {
  settings: StoreSettings;
  cartCount: number;
  wishlistCount: number;
  searchQuery: string;
  selectedCategory?: ProductCategory | 'All';
  activeView?: 'home' | 'product' | 'about' | 'admin';
  onSearchChange: (q: string) => void;
  onGoHome: (category?: ProductCategory | 'All') => void;
  onOpenAbout?: () => void;
  onOpenCart: () => void;
  onOpenWishlist: () => void;
  onOpenTrackOrder?: () => void;
  onSearchSubmit: () => void;
}

export function Header({
  settings,
  cartCount,
  wishlistCount,
  searchQuery,
  selectedCategory = 'All',
  activeView = 'home',
  onSearchChange,
  onGoHome,
  onOpenAbout,
  onOpenCart,
  onOpenWishlist,
  onOpenTrackOrder,
  onSearchSubmit,
}: HeaderProps) {
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const showAnnouncement =
    activeView !== 'admin' &&
    settings.announcementEnabled &&
    !bannerDismissed &&
    settings.announcementText.trim();

  const hiddenSet = new Set<ProductCategory>(settings.hiddenCategories ?? []);
  const navItems: { label: string; category: ProductCategory; action: () => void; isActive?: boolean }[] = (
    [
      { label: 'Trending', category: 'Trending Product' as ProductCategory },
      { label: 'Combo Offer', category: 'Combo Offer' as ProductCategory },
      { label: 'Pre-Order', category: 'Pre-Order Products' as ProductCategory },
      { label: 'T-Shirts', category: 'T-Shirt' as ProductCategory },
      { label: 'Bags', category: 'Bags' as ProductCategory },
      { label: 'Jewelry', category: 'Jewelry' as ProductCategory },
      { label: 'Lifestyle', category: 'Lifestyle Product' as ProductCategory },
      { label: 'Gadgets', category: 'Electronic Gadget' as ProductCategory },
      { label: 'Toys', category: 'Toy' as ProductCategory },
    ]
  )
    .filter((item) => !hiddenSet.has(item.category))
    .map((item) => ({
      ...item,
      isActive: activeView === 'home' && selectedCategory === item.category,
      action: () => onGoHome(item.category),
    }));

  const showInlineSearchToggle = activeView !== 'home';

  return (
    <div className="sticky top-0 z-40 w-full bg-[#FAF9F6]">
      {showAnnouncement && (
        <div className="announcement-marquee-wrap relative flex h-[32px] items-center overflow-hidden bg-[#1C1C1C] text-[11px] font-medium tracking-wide text-[#FAF9F6]">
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
                      <span className="ml-6 h-1 w-1 rounded-full bg-[#E76A32]" />
                    </span>
                  ))}
                </div>
              );
            })}
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-[#1C1C1C] to-transparent" />
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss announcement"
            className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-[#1C1C1C] p-1 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <header className="border-b border-[#ECEAE5] bg-[#FAF9F6]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-10">
          {/* Left Group: Mobile Menu + Brand Wordmark + Location/Nav */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-4 lg:gap-7">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#1C1C1C] transition-colors hover:bg-[#F4F1EC] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onGoHome('All');
              }}
              className="flex shrink-0 flex-col items-start text-left transition-opacity hover:opacity-80"
            >
              <span className="font-display text-xl font-semibold tracking-tight text-[#1C1C1C] whitespace-nowrap">
                {settings.storeName}
              </span>
              {settings.showroomAddress && (
                <span className="hidden items-center gap-1 text-[10px] font-medium leading-none text-[#6B6862] sm:inline-flex lg:hidden">
                  <MapPin className="h-2.5 w-2.5 text-[#C84C18]" />
                  <span className="max-w-[180px] truncate">{settings.showroomAddress}</span>
                </span>
              )}
            </button>

            <nav aria-label="Primary" className="hidden items-center gap-4 xl:gap-5 lg:flex">
              {navItems.slice(0, 6).map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.action}
                  className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    item.isActive
                      ? 'text-[#C84C18]'
                      : 'text-[#57534E] hover:text-[#1C1C1C]'
                  }`}
                >
                  {item.label}
                  {item.isActive && (
                    <span className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-[#C84C18]" />
                  )}
                </button>
              ))}
              {onOpenAbout && (
                <button
                  type="button"
                  onClick={onOpenAbout}
                  className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    activeView === 'about'
                      ? 'text-[#C84C18]'
                      : 'text-[#57534E] hover:text-[#1C1C1C]'
                  }`}
                >
                  About Us
                  {activeView === 'about' && (
                    <span className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-[#C84C18]" />
                  )}
                </button>
              )}
            </nav>
          </div>

          {/* Right Group: Optional Subpage Search + Working Wishlist + Cart */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {showInlineSearchToggle && (
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                aria-label="Search"
                className="flex h-10 w-10 items-center justify-center rounded-full text-[#1C1C1C] transition-colors hover:bg-[#F4F1EC]"
              >
                <Search className="h-[18px] w-[18px]" />
              </button>
            )}

            <button
              type="button"
              onClick={onOpenWishlist}
              aria-label={wishlistCount > 0 ? `Saved items (${wishlistCount})` : 'Saved items'}
              className="relative flex h-10 w-10 items-center justify-center rounded-full text-[#1C1C1C] transition-colors hover:bg-[#F4F1EC]"
            >
              <Heart className={`h-[19px] w-[19px] ${wishlistCount > 0 ? 'fill-[#C84C18] text-[#C84C18]' : ''}`} />
              {wishlistCount > 0 && (
                <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C84C18] px-1 text-[10px] font-bold leading-none text-white tabular-nums">
                  {wishlistCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenCart}
              aria-label={cartCount > 0 ? `Cart (${cartCount} items)` : 'Cart'}
              className="relative inline-flex h-10 items-center gap-2 rounded-full border border-[#ECEAE5] bg-white px-3.5 sm:px-4 text-sm font-semibold text-[#1C1C1C] whitespace-nowrap shrink-0 shadow-[0_1px_2px_rgba(28,28,28,0.04)] transition-all hover:border-[#C84C18]/40 hover:bg-[#FDF0EA]"
            >
              <span className="relative inline-flex items-center">
                <ShoppingCart className="h-[17px] w-[17px] text-[#1C1C1C]" />
                {cartCount > 0 && (
                  <span className="absolute -right-2 -top-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C84C18] px-1 text-[10px] font-bold leading-none text-white tabular-nums">
                    {cartCount}
                  </span>
                )}
              </span>
              <span>Cart</span>
            </button>
          </div>
        </div>

        {searchOpen && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSearchOpen(false);
              onSearchSubmit();
            }}
            className="border-t border-[#ECEAE5] bg-[#FAF9F6] px-4 py-3 sm:px-6 lg:px-10"
          >
            <div className="mx-auto flex w-full max-w-[1440px] items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6862]" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search for products, categories..."
                  className="h-11 w-full rounded-full border border-[#ECEAE5] bg-white pl-11 pr-10 text-sm text-[#1C1C1C] placeholder:text-[#6B6862] focus:border-[#C84C18]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#6B6862] hover:bg-[#F4F1EC] hover:text-[#1C1C1C]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="h-11 rounded-full bg-[#C84C18] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#AE4012]"
              >
                Search
              </button>
            </div>
          </form>
        )}

        {mobileMenuOpen && (
          <div className="border-t border-[#ECEAE5] bg-[#FAF9F6] px-4 py-3 lg:hidden">
            {settings.showroomAddress && (
              <div className="mb-2 flex items-center gap-1.5 rounded-xl bg-[#F4F1EC] px-3 py-2 text-xs font-medium text-[#57534E]">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#C84C18]" />
                <span className="truncate">{settings.showroomAddress}</span>
              </div>
            )}
            <nav className="flex flex-col divide-y divide-[#ECEAE5]">
              {navItems.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    item.action();
                  }}
                  className={`flex h-11 items-center justify-between text-left text-sm font-medium ${
                    item.isActive ? 'text-[#C84C18]' : 'text-[#1C1C1C]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              {onOpenAbout && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAbout();
                  }}
                  className="flex h-11 items-center justify-between text-left text-sm font-medium text-[#1C1C1C]"
                >
                  About Us
                </button>
              )}
              {onOpenTrackOrder && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenTrackOrder();
                  }}
                  className="flex h-11 items-center justify-between text-left text-sm font-medium text-[#C84C18]"
                >
                  Track Order
                </button>
              )}
            </nav>
          </div>
        )}
      </header>
    </div>
  );
}
