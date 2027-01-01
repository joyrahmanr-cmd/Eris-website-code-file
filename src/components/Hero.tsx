import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Pause,
  Play,
  RefreshCcw,
  Search,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { HeroSlide, Product, ProductCategory, StoreSettings } from '../types';
import { formatBDT, isSafeDestinationUrl } from '../utils/store';

interface HeroProps {
  settings: StoreSettings;
  products: Product[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchSubmit: () => void;
  onExplore: () => void;
  onSelectCategory: (category: ProductCategory) => void;
  onSelectProduct: (product: Product) => void;
  onOpenTrackOrder: () => void;
}

export function Hero({
  settings,
  products,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onExplore,
  onSelectCategory,
  onSelectProduct,
  onOpenTrackOrder,
}: HeroProps) {
  const hiddenSet = new Set<ProductCategory>(settings.hiddenCategories ?? []);
  const slides: HeroSlide[] = [...(settings.heroSlides ?? [])]
    .filter((slide) => {
      if (slide.active === false) return false;
      if (slide.category && hiddenSet.has(slide.category)) return false;
      if (slide.productId) {
        const prod = products.find((p) => p.id === slide.productId);
        if (prod && hiddenSet.has(prod.category)) return false;
      }
      return true;
    })
    .sort((a, b) => (Number(a.displayOrder) || 999) - (Number(b.displayOrder) || 999));
  const intervalSec = Math.max(3, Math.min(60, Number(settings.heroSlideIntervalSec) || 10));

  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const safeActive = slides.length > 0 ? activeIndex % slides.length : 0;
  const shouldAutoPlay = slides.length > 1 && !paused && !isHovered;

  useEffect(() => {
    if (!shouldAutoPlay) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, intervalSec * 1000);
    return () => window.clearInterval(timer);
  }, [shouldAutoPlay, slides.length, intervalSec]);

  const goPrev = () => setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % slides.length);

  const handleSlideAction = (slide: HeroSlide) => {
    if (slide.destinationUrl && isSafeDestinationUrl(slide.destinationUrl)) {
      const dest = slide.destinationUrl.trim();
      if (dest.startsWith('/')) {
        window.history.pushState({}, '', dest);
        window.dispatchEvent(new PopStateEvent('popstate'));
        return;
      }
      if (/^https?:\/\//i.test(dest)) {
        window.location.href = dest;
        return;
      }
    }
    if (slide.productId) {
      const match = products.find((p) => p.id === slide.productId);
      if (match) {
        onSelectProduct(match);
        return;
      }
    }
    if (slide.sku) {
      const match = products.find((p) => p.sku.toLowerCase() === slide.sku!.toLowerCase());
      if (match) {
        onSelectProduct(match);
        return;
      }
    }
    if (slide.category) {
      onSelectCategory(slide.category);
      return;
    }
    onExplore();
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || slides.length <= 1) return;
    const delta = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
    if (Math.abs(delta) > 45) {
      if (delta < 0) goNext();
      else goPrev();
    }
    touchStartX.current = null;
  };

  return (
    <section className="w-full bg-[#FAF9F6]">
      <div className="mx-auto max-w-[1440px] px-4 pt-3 pb-2 sm:px-6 sm:pt-4 lg:px-10 lg:pt-5">
        {/* Clean Rounded Search Bar (Matches reference top rhythm, zero sticky bloat) */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit();
          }}
          className="mb-4 flex items-center gap-2 sm:mb-5"
          role="search"
          aria-label="Search store catalog"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#6B6862]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search for products, categories..."
              className="h-11 sm:h-12 w-full rounded-full border border-[#ECEAE5] bg-[#F4F1EC] pl-11 pr-10 text-sm text-[#1C1C1C] placeholder:text-[#6B6862] transition-colors focus:border-[#C84C18] focus:bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#6B6862] transition-colors hover:bg-[#ECEAE5] hover:text-[#1C1C1C]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          {settings.showroomAddress && (
            <div className="hidden h-12 shrink-0 items-center gap-1.5 rounded-full border border-[#ECEAE5] bg-white px-4 text-xs font-medium text-[#57534E] lg:inline-flex">
              <MapPin className="h-3.5 w-3.5 text-[#C84C18]" />
              <span>{settings.showroomAddress}</span>
            </div>
          )}
        </form>

        {/* Rounded Editorial Hero Banner Carousel */}
        {slides.length > 0 ? (
          <div
            className="relative w-full overflow-hidden rounded-2xl bg-[#1C1917] shadow-[0_8px_30px_rgba(28,25,23,0.08)] sm:rounded-3xl"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            aria-roledescription="carousel"
            aria-label="Featured products"
          >
            <div
              className="flex h-[280px] sm:h-[400px] lg:h-[470px] transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform"
              style={{ transform: `translate3d(-${safeActive * 100}%, 0, 0)` }}
            >
              {slides.map((slide, idx) => {
                const linkedProduct = slide.productId
                  ? products.find((p) => p.id === slide.productId)
                  : undefined;

                return (
                  <div
                    key={slide.id}
                    className="relative h-full w-full shrink-0 overflow-hidden bg-[#1C1917]"
                    aria-hidden={idx !== safeActive}
                  >
                    <img
                      src={slide.image}
                      alt={slide.title}
                      width={1440}
                      height={540}
                      referrerPolicy="no-referrer"
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      decoding={idx === 0 ? 'sync' : 'async'}
                      fetchPriority={idx === 0 ? 'high' : 'auto'}
                      className="h-full w-full object-cover object-center"
                    />

                    {/* Warm earthy dark gradient scrim for crisp WCAG AA legibility */}
                    <div className="absolute inset-0 bg-gradient-to-r from-[#171311]/88 via-[#171311]/55 to-[#171311]/10" />
                    <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#171311]/60 to-transparent" />

                    <div className="absolute inset-0 flex items-center px-5 sm:px-10 lg:px-14">
                      <div className="max-w-md text-white lg:max-w-lg">
                        {slide.category && (
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#F4B99B]">
                            {slide.category}
                          </p>
                        )}
                        {idx === safeActive ? (
                          <h1 className="font-display text-[clamp(1.65rem,3.6vw,3.1rem)] font-medium leading-[1.08] tracking-tight text-white text-balance">
                            {slide.title}
                          </h1>
                        ) : (
                          <h2 className="font-display text-[clamp(1.65rem,3.6vw,3.1rem)] font-medium leading-[1.08] tracking-tight text-white text-balance">
                            {slide.title}
                          </h2>
                        )}
                        {linkedProduct && (
                          <p className="mt-2.5 text-base font-medium tabular-nums text-white/90 sm:text-lg">
                            {formatBDT(linkedProduct.price)}
                          </p>
                        )}
                        <div className="mt-5 sm:mt-6">
                          <button
                            type="button"
                            onClick={() => handleSlideAction(slide)}
                            className="inline-flex h-10 sm:h-11 items-center gap-2 rounded-full bg-white px-5 sm:px-6 text-xs sm:text-sm font-semibold text-[#1C1C1C] whitespace-nowrap shrink-0 shadow-sm transition-all hover:bg-[#FDF0EA] hover:text-[#C84C18]"
                          >
                            Shop Now
                            <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {slides.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous slide"
                  className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[#1C1C1C] shadow-sm backdrop-blur-sm transition-colors hover:bg-white"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next slide"
                  className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[#1C1C1C] shadow-sm backdrop-blur-sm transition-colors hover:bg-white"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}

            {/* Minimal Bottom Slide Dots & Progress */}
            {slides.length > 1 && (
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-4 px-5 py-3.5 sm:px-10 lg:px-14">
                <div className="flex items-center gap-1.5" role="tablist" aria-label="Slides">
                  {slides.map((slide, idx) => {
                    const isCurrent = idx === safeActive;
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        role="tab"
                        aria-selected={isCurrent}
                        aria-label={`Slide ${idx + 1}`}
                        onClick={() => setActiveIndex(idx)}
                        className={`relative h-1.5 overflow-hidden rounded-full transition-all ${
                          isCurrent ? 'w-7 bg-white/35' : 'w-1.5 bg-white/45 hover:bg-white/75'
                        }`}
                      >
                        {isCurrent && (
                          <span
                            key={`${safeActive}-${intervalSec}-${shouldAutoPlay}`}
                            className="hero-progress-bar absolute inset-0 rounded-full bg-white"
                            style={{
                              animationDuration: `${intervalSec}s`,
                              animationPlayState: shouldAutoPlay ? 'running' : 'paused',
                            }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setPaused((v) => !v)}
                  aria-label={paused ? 'Play slideshow' : 'Pause slideshow'}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-sm transition-colors hover:bg-white/35"
                >
                  {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl bg-gradient-to-br from-[#1C1917] to-[#2C2521] px-6 py-10 text-white sm:rounded-3xl sm:px-12 sm:py-14">
            <h1 className="font-display text-3xl font-medium tracking-tight sm:text-5xl">
              {settings.storeName}
            </h1>
            <p className="mt-2 max-w-xl text-sm text-white/80 sm:text-base">
              Nationwide Cash on Delivery across all 64 districts of Bangladesh.
            </p>
            <button
              type="button"
              onClick={onExplore}
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-[#1C1C1C] transition-colors hover:bg-[#FDF0EA] hover:text-[#C84C18]"
            >
              Browse Products
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Clean Minimal Trust Strip */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          <div className="flex items-center gap-2.5 rounded-2xl border border-[#ECEAE5] bg-white px-3.5 py-2.5 text-xs font-medium text-[#1C1C1C]">
            <Truck className="h-4 w-4 shrink-0 text-[#C84C18]" />
            <span className="truncate">Dhaka ৳60–100 · Outside {formatBDT(settings.outsideDhakaDeliveryFee)}</span>
          </div>
          <div className="flex items-center gap-2.5 rounded-2xl border border-[#ECEAE5] bg-white px-3.5 py-2.5 text-xs font-medium text-[#1C1C1C]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#C84C18]" />
            <span className="truncate">Cash on Delivery</span>
          </div>
          <div className="flex items-center gap-2.5 rounded-2xl border border-[#ECEAE5] bg-white px-3.5 py-2.5 text-xs font-medium text-[#1C1C1C]">
            <RefreshCcw className="h-4 w-4 shrink-0 text-[#C84C18]" />
            <span className="truncate">7-Day Exchange</span>
          </div>
          <button
            type="button"
            onClick={onOpenTrackOrder}
            className="flex items-center justify-between gap-2 rounded-2xl border border-[#ECEAE5] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#C84C18] transition-colors hover:border-[#C84C18]/40 hover:bg-[#FDF0EA]"
          >
            <span className="truncate">Track Order</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </button>
        </div>
      </div>
    </section>
  );
}
