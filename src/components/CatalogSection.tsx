import type { Product, ProductCategory } from '../types';
import { formatBDT } from '../utils/store';
import { ProductMedia } from './ProductMedia';

export type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'newest';

interface CatalogSectionProps {
  products: Product[];
  selectedCategory: ProductCategory | 'All';
  hiddenCategories?: ProductCategory[];
  onCategoryChange: (category: ProductCategory | 'All') => void;
  searchQuery?: string;
  onSelectProduct: (product: Product) => void;
}

const CATEGORIES: (ProductCategory | 'All')[] = [
  'All',
  'Trending Product',
  'Combo Offer',
  'T-Shirt',
  'Bags',
  'Jewelry',
  'Lifestyle Product',
  'Electronic Gadget',
  'Toy',
];

export function CatalogSection({
  products,
  selectedCategory,
  hiddenCategories = [],
  onCategoryChange,
  searchQuery = '',
  onSelectProduct,
}: CatalogSectionProps) {
  const hiddenSet = new Set<ProductCategory>(hiddenCategories);
  const visibleCategories = CATEGORIES.filter(
    (category) => category === 'All' || !hiddenSet.has(category)
  );
  const q = searchQuery.trim().toLowerCase();
  const filteredProducts = products.filter((p) => {
    if (hiddenSet.has(p.category)) return false;
    const catMatch =
      selectedCategory === 'All' ||
      (selectedCategory === 'Trending Product'
        ? p.featured || p.category === 'Trending Product'
        : p.category === selectedCategory);
    const queryMatch =
      !q ||
      p.title.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q);
    return catMatch && queryMatch;
  });

  return (
    <section id="catalog" className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-10 lg:py-14">
      <div className="flex flex-col gap-4 border-b border-neutral-200 pb-4">
        <h2 className="font-display text-2xl sm:text-3xl font-medium tracking-tight text-neutral-950">
          Products
        </h2>

        {/* Mobile-style Category Bar */}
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
                className={`min-h-[40px] rounded-full px-5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#16423C] text-white'
                    : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200/80 hover:text-neutral-950'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
      </div>

      {filteredProducts.length === 0 ? (
        <div className="mt-10 rounded-lg border border-neutral-200 bg-neutral-50 py-14 text-center">
          <p className="font-display text-lg text-neutral-900">No products found</p>
          <button
            type="button"
            onClick={() => onCategoryChange('All')}
            className="mt-4 h-9 rounded-md bg-[#16423C] px-4 text-sm font-medium text-white"
          >
            Show All
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-4 lg:gap-y-11">
          {filteredProducts.map((product) => {
            const primaryImg = product.images[0];
            const hoverImg = product.images[1];

            return (
              <article
                key={product.id}
                className="group flex flex-col transition-transform duration-200 ease-out hover:-translate-y-0.5"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-[#F5F5F3]">
                  <button
                    type="button"
                    onClick={() => onSelectProduct(product)}
                    className="block h-full w-full text-left"
                    aria-label={product.title}
                  >
                    {primaryImg && (
                      <div className="h-full w-full transition-opacity duration-300 group-hover:opacity-0">
                        <ProductMedia image={primaryImg} product={product} />
                      </div>
                    )}
                    {hoverImg && !hoverImg.isSpecCard && (
                      <div className="absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                        <ProductMedia image={hoverImg} product={product} />
                      </div>
                    )}
                  </button>

                  <div className="pointer-events-none absolute inset-x-3 bottom-3 opacity-0 transition-opacity duration-200 group-hover:pointer-events-auto group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectProduct(product);
                      }}
                      className="flex h-9 w-full items-center justify-center rounded-md bg-white/95 px-3 text-xs font-medium text-neutral-950 shadow-sm backdrop-blur-sm transition-colors hover:bg-[#16423C] hover:text-white"
                    >
                      Click to View
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectProduct(product)}
                  className="mt-3.5 text-left font-sans text-[15px] font-medium leading-snug text-neutral-950 transition-colors hover:text-[#16423C]"
                >
                  {product.title}
                </button>

                <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                  <span className="text-sm font-semibold text-neutral-900">
                    {formatBDT(product.price)}
                  </span>
                  {product.compareAtPrice && product.compareAtPrice > product.price && (
                    <span className="text-xs text-neutral-400 line-through">
                      {formatBDT(product.compareAtPrice)}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
