import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { HeroSlide, Product, ProductCategory, StoreSettings } from '../types';
import { formatBDT } from '../utils/store';

interface HeroProps {
  settings: StoreSettings;
  products: Product[];
  onExplore: () => void;
  onSelectCategory: (category: ProductCategory) => void;
  onSelectProduct: (product: Product) => void;
  onOpenTrackOrder: () => void;
}

export function Hero({
  settings,
  products,
  onExplore,
  onSelectCategory,
  onSelectProduct,
  onOpenTrackOrder,
}: HeroProps) {
  const hiddenSet = new Set<ProductCategory>(settings.hiddenCategories ?? []);
  const slides: HeroSlide[] = (settings.heroSlides ?? []).filter((slide) => {
    if (slide.category && hiddenSet.has(slide.category)) return false;
    if (slide.productId) {
      const prod = products.find((p) => p.id === slide.productId);
      if (prod && hiddenSet.has(prod.category)) return false;
    }
    return true;
  });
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
    if (slide.productId) {
      const match = products.find((p) => p.id === slide.productId);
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
    <section className="w-full bg-white">
      <div className="mx-auto max-w-[1440px] border-b border-neutral-200">
        {slides.length > 0 && (
          <div
            className="relative w-full overflow-hidden bg-[#F5F5F3]"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            aria-roledescription="carousel"
            aria-label="Featured products"
          >
            <div
              className="flex h-[400px] sm:h-[470px] lg:h-[540px] transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform"
              style={{ transform: `translate3d(-${safeActive * 100}%, 0, 0)` }}
            >
              {slides.map((slide, idx) => {
                const linkedProduct = slide.productId
                  ? products.find((p) => p.id === slide.productId)
                  : undefined;

                return (
                  <div
                    key={slide.id}
                    className="relative h-full w-full shrink-0 overflow-hidden bg-[#F4F4F2]"
                    aria-hidden={idx !== safeActive}
                  >
                    <img
                      src={slide.image}
                      alt={slide.title}
                      referrerPolicy="no-referrer"
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      className="h-full w-full object-cover object-center"
                    />

                    <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/30 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/50 to-transparent" />

                    <div className="absolute inset-0 flex items-center px-6 sm:px-10 lg:px-16">
                      <div className="max-w-lg text-white">
                        <h1 className="font-display text-[clamp(2rem,3.6vw,3.25rem)] font-medium leading-[1.1] tracking-tight text-white text-balance">
                          {slide.title}
                        </h1>
                        {linkedProduct && (
                          <p className="mt-3 text-lg font-medium tabular-nums text-white/90">
                            {formatBDT(linkedProduct.price)}
                          </p>
                        )}
                        <div className="mt-6">
                          <button
                            type="button"
                            onClick={() => handleSlideAction(slide)}
                            className="inline-flex h-11 items-center gap-2 rounded-md bg-white px-6 text-sm font-semibold text-neutral-950 whitespace-nowrap shrink-0 transition-colors hover:bg-neutral-100"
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
                  className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 h-10 w-10 items-center justify-center rounded-full bg-white/90 text-neutral-900 shadow-sm backdrop-blur-sm transition-colors hover:bg-white"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next slide"
                  className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 h-10 w-10 items-center justify-center rounded-full bg-white/90 text-neutral-900 shadow-sm backdrop-blur-sm transition-colors hover:bg-white"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}

            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-4 px-5 py-4 sm:px-10 lg:px-16">
              <div className="flex flex-1 items-center gap-2 max-w-md" role="tablist" aria-label="Slides">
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
                      className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/35 transition-opacity hover:bg-white/55"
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

              <div className="flex items-center gap-3 text-xs font-medium text-white shrink-0">
                <span className="font-mono tabular-nums text-white/90">
                  {safeActive + 1} / {slides.length}
                </span>
                {slides.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setPaused((v) => !v)}
                    aria-label={paused ? 'Play' : 'Pause'}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-sm transition-colors hover:bg-white/35"
                  >
                    {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Minimal 4-item bar */}
        <div className="grid grid-cols-2 divide-x divide-neutral-200 border-t border-neutral-200 sm:grid-cols-4 text-center text-xs font-medium text-neutral-700">
          <div className="px-3 py-3.5">Dhaka ৳60–৳100 · Outside {formatBDT(settings.outsideDhakaDeliveryFee)}</div>
          <div className="px-3 py-3.5">Cash on Delivery</div>
          <div className="px-3 py-3.5">7-Day Exchange</div>
          <button
            type="button"
            onClick={onOpenTrackOrder}
            className="px-3 py-3.5 hover:bg-neutral-50 hover:text-[#16423C]"
          >
            Track Order
          </button>
        </div>
      </div>
    </section>
  );
}
