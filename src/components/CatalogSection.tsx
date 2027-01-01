import {
  ArrowRight,
  ChevronRight,
  Clock,
  Gamepad2,
  Gem,
  Heart,
  Package,
  Shirt,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Product, ProductCategory, Review, StoreSettings } from '../types';
import { formatBDT, getProductStockStatus } from '../utils/store';
import { ProductMedia } from './ProductMedia';

export type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'newest';

interface CatalogSectionProps {
  products: Product[];
  reviews?: Review[];
  settings?: StoreSettings;
  selectedCategory: ProductCategory | 'All';
  hiddenCategories?: ProductCategory[];
  categoryIntro?: string;
  wishlistIds: string[];
  onToggleWishlist: (productId: string) => void;
  onCategoryChange: (category: ProductCategory | 'All') => void;
  searchQuery?: string;
  onClearSearch?: () => void;
  onSelectProduct: (product: Product) => void;
}

const CATEGORIES: (ProductCategory | 'All')[] = [
  'All',
  'Trending Product',
  'Combo Offer',
  'Pre-Order Products',
  'T-Shirt',
  'Bags',
  'Jewelry',
  'Lifestyle Product',
  'Electronic Gadget',
  'Toy',
];

function getCategoryIcon(cat: ProductCategory) {
  switch (cat) {
    case 'Trending Product':
      return TrendingUp;
    case 'Combo Offer':
      return Tag;
    case 'Pre-Order Products':
      return Clock;
    case 'T-Shirt':
      return Shirt;
    case 'Bags':
      return ShoppingBag;
    case 'Jewelry':
      return Gem;
    case 'Lifestyle Product':
      return Sparkles;
    case 'Electronic Gadget':
      return Zap;
    case 'Toy':
      return Gamepad2;
    default:
      return Package;
  }
}

function getShortCategoryLabel(cat: ProductCategory): string {
  switch (cat) {
    case 'Trending Product':
      return 'Trending';
    case 'Combo Offer':
      return 'Combos';
    case 'Pre-Order Products':
      return 'Pre-Order';
    case 'Lifestyle Product':
      return 'Lifestyle';
    case 'Electronic Gadget':
      return 'Gadgets';
    default:
      return cat;
  }
}

function getEffectiveCategory(product: Product): ProductCategory {
  return Boolean(product.isPreOrder) || product.category === 'Pre-Order Products'
    ? 'Pre-Order Products'
    : product.category;
}

export function CatalogSection({
  products,
  reviews = [],
  settings,
  selectedCategory,
  hiddenCategories = [],
  categoryIntro,
  wishlistIds,
  onToggleWishlist,
  onCategoryChange,
  searchQuery = '',
  onClearSearch,
  onSelectProduct,
}: CatalogSectionProps) {
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const hiddenSet = useMemo(() => new Set<ProductCategory>(hiddenCategories), [hiddenCategories]);
  const wishlistSet = useMemo(() => new Set(wishlistIds), [wishlistIds]);

  const visibleProducts = useMemo(
    () => products.filter((p) => !hiddenSet.has(getEffectiveCategory(p))),
    [products, hiddenSet]
  );

  // Genuine average rating map calculated strictly from real review rows
  const ratingsByProduct = useMemo(() => {
    const map = new Map<string, { sum: number; count: number }>();
    for (const r of reviews) {
      const prev = map.get(r.productId) ?? { sum: 0, count: 0 };
      map.set(r.productId, { sum: prev.sum + r.rating, count: prev.count + 1 });
    }
    return map;
  }, [reviews]);

  const visibleCategories = useMemo(
    () =>
      CATEGORIES.filter(
        (category) => category === 'All' || !hiddenSet.has(category)
      ),
    [hiddenSet]
  );

  // Top Categories derived strictly from real non-empty categories present in the database
  const topCategories = useMemo(() => {
    const result: { category: ProductCategory; imageUrl?: string; imageAlt: string; count: number }[] = [];
    for (const cat of CATEGORIES) {
      if (cat === 'All' || hiddenSet.has(cat)) continue;
      const matches = visibleProducts.filter((p) => {
        const isPre = Boolean(p.isPreOrder) || p.category === 'Pre-Order Products';
        if (cat === 'Pre-Order Products') return isPre;
        if (cat === 'Trending Product') return Boolean(p.featured) || p.category === 'Trending Product';
        return !isPre && p.category === cat;
      });
      if (matches.length === 0) continue;
      const primaryImg = matches
        .flatMap((m) => m.images)
        .find((img) => !img.isSpecCard && img.url);
      result.push({
        category: cat,
        imageUrl: primaryImg?.url,
        imageAlt: primaryImg?.alt || cat,
        count: matches.length,
      });
    }
    return result;
  }, [visibleProducts, hiddenSet]);

  // "Just for You" curated slice strictly from real products (featured first, capped cleanly at 8)
  const justForYouProducts = useMemo(() => {
    const ordered = [...visibleProducts].sort(
      (a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured))
    );
    return ordered.slice(0, 8);
  }, [visibleProducts]);

  // Real product image for the warm orange shipping/store banner (only if present in DB)
  const bannerProductImg = useMemo(() => {
    const preferred = visibleProducts.find((p) => p.images.some((i) => !i.isSpecCard && i.url));
    return preferred?.images.find((i) => !i.isSpecCard && i.url)?.url;
  }, [visibleProducts]);

  const hasPreOrders = useMemo(
    () =>
      !hiddenSet.has('Pre-Order Products') &&
      visibleProducts.some((p) => Boolean(p.isPreOrder) || p.category === 'Pre-Order Products'),
    [visibleProducts, hiddenSet]
  );

  const q = searchQuery.trim().toLowerCase();
  const isHomeOverview = selectedCategory === 'All' && !q;

  const filteredProducts = useMemo(() => {
    const filtered = visibleProducts.filter((p) => {
      const isPreOrder = Boolean(p.isPreOrder) || p.category === 'Pre-Order Products';
      const effectiveCategory = getEffectiveCategory(p);
      const catMatch =
        selectedCategory === 'All' ||
        (selectedCategory === 'Pre-Order Products'
          ? isPreOrder
          : selectedCategory === 'Trending Product'
          ? Boolean(p.featured) || p.category === 'Trending Product'
          : !isPreOrder && p.category === selectedCategory);
      const queryMatch =
        !q ||
        p.title.toLowerCase().includes(q) ||
        effectiveCategory.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q);
      return catMatch && queryMatch;
    });

    const sorted = [...filtered];
    if (sortBy === 'price-asc') {
      sorted.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price-desc') {
      sorted.sort((a, b) => b.price - a.price);
    } else if (sortBy === 'newest') {
      sorted.sort((a, b) => (b.id > a.id ? 1 : -1));
    } else {
      sorted.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
    }
    return sorted;
  }, [visibleProducts, selectedCategory, q, sortBy]);

  const renderProductCard = (product: Product, compact = false) => {
    const primaryImg = product.images[0];
    const hoverImg = product.images[1];
    const stockStatus = getProductStockStatus(product);
    const isSaved = wishlistSet.has(product.id);
    const ratingInfo = ratingsByProduct.get(product.id);
    const avgRating = ratingInfo ? ratingInfo.sum / ratingInfo.count : null;

    return (
      <article
        key={product.id}
        className={`group flex flex-col rounded-2xl border border-[#ECEAE5] bg-white p-2.5 sm:p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D9D4CB] hover:shadow-[0_10px_28px_rgba(28,28,28,0.06)] ${
          compact ? 'w-[172px] shrink-0 snap-start sm:w-auto' : ''
        }`}
      >
        <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[#F4F1EC] sm:aspect-[4/3]">
          <button
            type="button"
            onClick={() => onSelectProduct(product)}
            className="block h-full w-full text-left"
            aria-label={product.title}
          >
            {primaryImg && (
              <div
                className={`h-full w-full transition-opacity duration-300 ${
                  hoverImg && !hoverImg.isSpecCard ? 'group-hover:opacity-0' : ''
                }`}
              >
                <ProductMedia image={primaryImg} product={product} />
              </div>
            )}
            {hoverImg && !hoverImg.isSpecCard && (
              <div className="absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                <ProductMedia image={hoverImg} product={product} />
              </div>
            )}
          </button>

          {/* Working Wishlist Heart Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWishlist(product.id);
            }}
            aria-pressed={isSaved}
            aria-label={isSaved ? `Remove ${product.title} from saved items` : `Save ${product.title}`}
            className={`absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full shadow-sm backdrop-blur-sm transition-all ${
              isSaved
                ? 'bg-[#C84C18] text-white'
                : 'bg-white/90 text-[#1C1C1C] hover:bg-white hover:text-[#C84C18]'
            }`}
          >
            <Heart className={`h-4 w-4 ${isSaved ? 'fill-white' : ''}`} />
          </button>

          {stockStatus === 'preorder' && (
            <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-[#C84C18] px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-white shadow-sm">
              Pre-Order
            </span>
          )}
          {stockStatus === 'out_of_stock' && (
            <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-[#1C1C1C]/90 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-white shadow-sm">
              Out of Stock
            </span>
          )}
          {stockStatus === 'low_stock' && (
            <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[10px] font-semibold text-[#92400E] shadow-sm">
              Low Stock
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col px-1 pt-3 pb-1">
          <button
            type="button"
            onClick={() => onSelectProduct(product)}
            className="line-clamp-2 text-left font-sans text-[13px] font-medium leading-snug text-[#1C1C1C] transition-colors hover:text-[#C84C18] sm:text-sm"
          >
            {product.title}
          </button>

          <div className="mt-1.5 flex flex-wrap items-baseline gap-1.5 tabular-nums">
            <span className="text-sm font-bold text-[#1C1C1C] sm:text-[15px]">
              {formatBDT(product.price)}
            </span>
            {product.compareAtPrice && product.compareAtPrice > product.price && (
              <span className="text-xs text-[#6B6862] line-through">
                {formatBDT(product.compareAtPrice)}
              </span>
            )}
          </div>

          {avgRating !== null && ratingInfo && (
            <div className="mt-1.5 flex items-center gap-1 text-xs font-medium text-[#1C1C1C] tabular-nums">
              <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
              <span>{avgRating.toFixed(1)}</span>
              <span className="text-[#6B6862]">({ratingInfo.count})</span>
            </div>
          )}
        </div>
      </article>
    );
  };

  const scrollToFullCatalog = () => {
    document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="w-full bg-[#FAF9F6]">
      {/* HOMEPAGE EDITORIAL DISCOVERY FLOW (Strictly Real Data Only) */}
      {isHomeOverview && visibleProducts.length > 0 && (
        <div className="mx-auto max-w-[1440px] space-y-8 px-4 pt-6 sm:space-y-10 sm:px-6 sm:pt-8 lg:px-10">
          {/* 1. Just for You */}
          {justForYouProducts.length > 0 && (
            <section aria-labelledby="just-for-you-heading">
              <div className="mb-4 flex items-center justify-between gap-4">
                <h2
                  id="just-for-you-heading"
                  className="font-sans text-lg font-bold tracking-tight text-[#1C1C1C] sm:text-xl"
                >
                  Just for You
                </h2>
                <button
                  type="button"
                  onClick={scrollToFullCatalog}
                  className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#6B6862] transition-colors hover:text-[#C84C18] sm:text-sm"
                >
                  See All
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {/* Mobile horizontal snap row, Desktop crisp 4-column grid */}
              <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
                {justForYouProducts.map((product) => renderProductCard(product, true))}
              </div>
            </section>
          )}

          {/* 2. Top Categories (Real Non-Empty Categories with Circular Real Photos) */}
          {topCategories.length > 0 && (
            <section aria-labelledby="top-categories-heading">
              <div className="mb-4 flex items-center justify-between gap-4">
                <h2
                  id="top-categories-heading"
                  className="font-sans text-lg font-bold tracking-tight text-[#1C1C1C] sm:text-xl"
                >
                  Top Categories
                </h2>
                <button
                  type="button"
                  onClick={scrollToFullCatalog}
                  className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#6B6862] transition-colors hover:text-[#C84C18] sm:text-sm"
                >
                  See All
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:flex-wrap sm:gap-6 sm:overflow-visible sm:px-0 sm:pb-0">
                {topCategories.map(({ category, imageUrl, imageAlt, count }) => {
                  const Icon = getCategoryIcon(category);
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => {
                        onCategoryChange(category);
                        scrollToFullCatalog();
                      }}
                      className="group flex w-[76px] shrink-0 flex-col items-center gap-2 text-center sm:w-[92px]"
                    >
                      <div className="flex h-[70px] w-[70px] items-center justify-center overflow-hidden rounded-full border border-[#ECEAE5] bg-[#F4F1EC] shadow-xs transition-all duration-200 group-hover:scale-105 group-hover:border-[#C84C18]/50 sm:h-[86px] sm:w-[86px]">
                        {imageUrl ? (
                          <img
                            src={imageUrl}
                            alt={imageAlt}
                            width={96}
                            height={96}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Icon className="h-7 w-7 text-[#C84C18]" />
                        )}
                      </div>
                      <span className="line-clamp-1 text-xs font-medium text-[#1C1C1C] transition-colors group-hover:text-[#C84C18]">
                        {getShortCategoryLabel(category)}
                      </span>
                      <span className="sr-only">({count} items)</span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 3. Warm Orange Store Banner (100% Honest Store Info — Zero Fake Discounts) */}
          <section aria-label="Delivery and store highlight">
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#AE4012] via-[#C84C18] to-[#E76A32] shadow-[0_8px_28px_rgba(200,76,24,0.2)] sm:rounded-3xl">
              <div className="grid grid-cols-12 items-center">
                <div className="col-span-8 flex flex-col justify-center gap-3 p-5 text-white sm:col-span-7 sm:flex-row sm:items-center sm:gap-6 sm:p-8 lg:p-10">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/85 sm:text-xs">
                      {hasPreOrders
                        ? 'Pre-Order Available'
                        : settings?.freeDeliveryThreshold && settings.freeDeliveryThreshold > 0
                        ? 'Nationwide Delivery'
                        : settings?.storeName || 'Cash on Delivery'}
                    </p>
                    <p className="mt-1 font-display text-xl font-medium leading-tight tracking-tight text-white sm:text-3xl">
                      {settings?.freeDeliveryThreshold && settings.freeDeliveryThreshold > 0
                        ? `Free Delivery over ${formatBDT(settings.freeDeliveryThreshold)}`
                        : 'Cash on Delivery Across Bangladesh'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (hasPreOrders) {
                        onCategoryChange('Pre-Order Products');
                      }
                      scrollToFullCatalog();
                    }}
                    aria-label={hasPreOrders ? 'View Pre-Order Products' : 'Browse full catalog'}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#C84C18] shadow-sm transition-transform hover:scale-105 sm:h-12 sm:w-12"
                  >
                    <ArrowRight className="h-5 w-5" />
                  </button>
                </div>

                {bannerProductImg && (
                  <div className="relative col-span-4 h-full min-h-[120px] sm:col-span-5 sm:min-h-[168px]">
                    <img
                      src={bannerProductImg}
                      alt={settings?.storeName || 'Featured collection'}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-center opacity-90"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#C84C18] via-[#C84C18]/35 to-transparent" />
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* FULL FILTERABLE & SORTABLE CATALOG */}
      <section
        id="catalog"
        className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 sm:py-12 lg:px-10 lg:py-14"
      >
        <div className="flex flex-col gap-4 border-b border-[#ECEAE5] pb-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-medium tracking-tight text-[#1C1C1C] sm:text-3xl">
                {selectedCategory === 'All'
                  ? q
                    ? `Results for "${searchQuery.trim()}"`
                    : 'All Products'
                  : selectedCategory}
              </h2>
              {selectedCategory !== 'All' && categoryIntro?.trim() && (
                <p className="mt-1.5 max-w-2xl text-sm text-[#6B6862]">{categoryIntro.trim()}</p>
              )}
              <p className="mt-1 text-xs font-medium text-[#6B6862] tabular-nums">
                {filteredProducts.length} {filteredProducts.length === 1 ? 'item' : 'items'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {q && onClearSearch && (
                <button
                  type="button"
                  onClick={onClearSearch}
                  className="h-9 rounded-full border border-[#ECEAE5] bg-white px-3.5 text-xs font-medium text-[#1C1C1C] transition-colors hover:border-[#C84C18]/40 hover:text-[#C84C18]"
                >
                  Clear search
                </button>
              )}
              <label className="sr-only" htmlFor="catalog-sort">
                Sort products
              </label>
              <select
                id="catalog-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="h-9 rounded-full border border-[#ECEAE5] bg-white px-3.5 text-xs font-medium text-[#1C1C1C] focus:border-[#C84C18]"
              >
                <option value="featured">Sort: Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="newest">Newest</option>
              </select>
            </div>
          </div>

          {/* Rounded Editorial Category Filter Pills */}
          <div
            role="tablist"
            aria-label="Product categories"
            className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {visibleCategories.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onCategoryChange(category)}
                  className={`min-h-[38px] rounded-full px-4 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors sm:px-5 sm:text-sm ${
                    active
                      ? 'bg-[#C84C18] text-white shadow-xs'
                      : 'border border-[#ECEAE5] bg-white text-[#57534E] hover:border-[#C84C18]/40 hover:text-[#1C1C1C]'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-[#ECEAE5] bg-white py-14 text-center">
            <p className="font-display text-lg text-[#1C1C1C]">No products found</p>
            <p className="mt-1 text-sm text-[#6B6862]">
              Try another category or clear your search filter.
            </p>
            <button
              type="button"
              onClick={() => {
                onCategoryChange('All');
                onClearSearch?.();
              }}
              className="mt-5 h-10 rounded-full bg-[#C84C18] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#AE4012]"
            >
              Show All Products
            </button>
          </div>
        ) : (
          <div className="mt-7 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {filteredProducts.map((product) => renderProductCard(product, false))}
          </div>
        )}
      </section>
    </div>
  );
}
