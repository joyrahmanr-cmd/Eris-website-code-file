import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Heart,
  Link2,
  Maximize2,
  MessageCircle,
  Minus,
  Plus,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Star,
  Truck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Product, ProductCategory, Review, StoreSettings } from '../types';
import { resolveProductCanonicalUrl } from '../lib/seo';
import {
  buildWhatsAppProductMessage,
  buildWhatsAppUrl,
  formatBDT,
  getProductStockStatus,
  PREORDER_ADVANCE_PER_UNIT,
} from '../utils/store';
import { ProductMedia } from './ProductMedia';

interface ProductDetailPageProps {
  product: Product;
  allProducts: Product[];
  reviews: Review[];
  settings: StoreSettings;
  cartCount?: number;
  isWishlisted?: boolean;
  onToggleWishlist?: (productId: string) => void;
  onOpenCart?: () => void;
  onNotify?: (message: string) => void;
  onBack: () => void;
  onSelectCategory?: (category: ProductCategory) => void;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product, variantId: string, quantity: number, selectedColor?: string) => void;
  onBuyCOD: (product: Product, variantId: string, quantity: number, selectedColor?: string) => void;
  onLogWhatsAppOrder: (params: {
    product: Product;
    variantId: string;
    quantity: number;
    selectedColor?: string;
  }) => string;
  onAddReview: (review: Omit<Review, 'id' | 'createdAt' | 'verified'>) => void;
}

/** Returns true when a hex color is light enough to require dark ink/check icon */
function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return false;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 180;
}

const DESCRIPTION_PREVIEW_LENGTH = 150;

export function ProductDetailPage({
  product,
  allProducts,
  reviews,
  settings,
  cartCount = 0,
  isWishlisted = false,
  onToggleWishlist,
  onOpenCart,
  onNotify,
  onBack,
  onSelectCategory,
  onSelectProduct,
  onAddToCart,
  onBuyCOD,
  onLogWhatsAppOrder,
  onAddReview,
}: ProductDetailPageProps) {
  const gallery = product.images.length > 0 ? product.images : [];
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState(product.variants[0]?.id ?? '');
  const [selectedColor, setSelectedColor] = useState(product.colors?.[0]?.name ?? '');
  const [quantity, setQuantity] = useState(1);
  const [descExpanded, setDescExpanded] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [openAccordion, setOpenAccordion] = useState<'specs' | 'shipping' | 'care' | null>(null);
  const [waPreviewOpen, setWaPreviewOpen] = useState(false);
  const [waCopied, setWaCopied] = useState(false);
  const [lastWaRef, setLastWaRef] = useState<string | undefined>(undefined);

  // Touch swipe state for mobile gallery carousel
  const touchStartX = useRef<number | null>(null);

  // Review form state
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [revAuthor, setRevAuthor] = useState('');
  const [revCity, setRevCity] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');

  useEffect(() => {
    setActiveIndex(0);
    setSelectedVariantId(product.variants[0]?.id ?? '');
    setSelectedColor(product.colors?.[0]?.name ?? '');
    setQuantity(1);
    setDescExpanded(false);
    setLightboxOpen(false);
    setShareOpen(false);
    setLinkCopied(false);
    setOpenAccordion(null);
    setWaPreviewOpen(false);
    setLastWaRef(undefined);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [product.id]);

  useEffect(() => {
    if (!shareOpen && !lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShareOpen(false);
        setLightboxOpen(false);
      } else if (lightboxOpen && gallery.length > 1) {
        if (e.key === 'ArrowLeft') {
          setActiveIndex((prev) => (prev === 0 ? gallery.length - 1 : prev - 1));
        } else if (e.key === 'ArrowRight') {
          setActiveIndex((prev) => (prev === gallery.length - 1 ? 0 : prev + 1));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shareOpen, lightboxOpen, gallery.length]);

  useEffect(() => {
    const colors = product.colors ?? [];
    if (colors.length === 0) {
      if (selectedColor) setSelectedColor('');
      return;
    }
    if (!colors.some((c) => c.name === selectedColor)) {
      setSelectedColor(colors[0].name);
    }
  }, [product.colors, selectedColor]);

  const selectedVariant = useMemo(
    () => product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0],
    [product.variants, selectedVariantId]
  );

  const hasColorOptions = Boolean(product.colors && product.colors.length > 0);

  // Only show size/option selector when the product actually has meaningful options
  const showVariantSelector = useMemo(() => {
    if (product.variants.length === 0) return false;
    if (product.variants.length === 1) {
      const label = (product.variants[0]?.label ?? '').trim().toLowerCase();
      return Boolean(label && label !== 'standard' && label !== 'default');
    }
    return true;
  }, [product.variants]);

  const combinedVariantLabel = useMemo(() => {
    const baseLabel = selectedVariant?.label?.trim() || '';
    const colorLabel = selectedColor.trim();
    if (colorLabel && baseLabel) {
      return baseLabel.toLowerCase() === 'standard' ? colorLabel : `${colorLabel} / ${baseLabel}`;
    }
    return colorLabel || baseLabel || 'Standard';
  }, [selectedColor, selectedVariant]);

  const isPreOrder = Boolean(product.isPreOrder) || product.category === 'Pre-Order Products';
  const maxStock = selectedVariant ? selectedVariant.stock : product.stock;
  const stockStatus = getProductStockStatus(product, selectedVariant);
  const canPurchase = isPreOrder || Boolean(product.allowBackorders) || maxStock > 0;
  const maxQty = isPreOrder || product.allowBackorders ? 20 : Math.max(1, maxStock);
  const fullSku = selectedVariant ? `${product.sku}-${selectedVariant.skuSuffix}` : product.sku;

  const productReviews = useMemo(
    () => reviews.filter((r) => r.productId === product.id),
    [reviews, product.id]
  );

  const avgRating = useMemo(() => {
    if (productReviews.length === 0) return 0;
    return productReviews.reduce((s, r) => s + r.rating, 0) / productReviews.length;
  }, [productReviews]);

  const relatedProducts = useMemo(
    () => allProducts.filter((p) => p.id !== product.id).slice(0, 4),
    [allProducts, product.id]
  );

  const activeImage = gallery[activeIndex] ?? gallery[0];

  const canonicalProductUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined'
        ? settings.seoMeta?.canonicalOrigin || window.location.origin
        : settings.seoMeta?.canonicalOrigin || 'https://erisbd.store';
    return resolveProductCanonicalUrl(product, origin);
  }, [product, settings.seoMeta?.canonicalOrigin]);

  const savings =
    product.compareAtPrice && product.compareAtPrice > product.price
      ? product.compareAtPrice - product.price
      : 0;

  const discountPct =
    savings > 0 && product.compareAtPrice
      ? Math.round((savings / product.compareAtPrice) * 100)
      : 0;

  const fullDescription = (product.description || product.subtitle || '').trim();
  const isLongDescription = fullDescription.length > DESCRIPTION_PREVIEW_LENGTH;
  const displayedDescription =
    isLongDescription && !descExpanded
      ? `${fullDescription.slice(0, DESCRIPTION_PREVIEW_LENGTH).trimEnd()}…`
      : fullDescription;

  const preOrderAdvancePerUnit = Math.min(product.price, PREORDER_ADVANCE_PER_UNIT);
  const preOrderAdvanceTotal = preOrderAdvancePerUnit * quantity;
  const preOrderRemainingTotal = Math.max(0, product.price - PREORDER_ADVANCE_PER_UNIT) * quantity;

  const waMessage = buildWhatsAppProductMessage({
    storeName: settings.storeName,
    productTitle: product.title,
    sku: fullSku,
    variantLabel: combinedVariantLabel,
    quantity,
    unitPrice: product.price,
    orderId: lastWaRef,
  });

  const waUrl = buildWhatsAppUrl(settings.whatsappNumber, waMessage);

  const handlePrev = () => {
    if (gallery.length <= 1) return;
    setActiveIndex((prev) => (prev === 0 ? gallery.length - 1 : prev - 1));
  };

  const handleNext = () => {
    if (gallery.length <= 1) return;
    setActiveIndex((prev) => (prev === gallery.length - 1 ? 0 : prev + 1));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || gallery.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    if (Math.abs(delta) > 40) {
      if (delta < 0) handleNext();
      else handlePrev();
    }
    touchStartX.current = null;
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(canonicalProductUrl);
      setLinkCopied(true);
      onNotify?.('Product link copied');
      window.setTimeout(() => setLinkCopied(false), 2200);
    } catch {
      setShareOpen(true);
    }
  };

  const handleShareClick = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: product.title,
          text: `${product.title} — ${formatBDT(product.price)} at ${settings.storeName}`,
          url: canonicalProductUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }
    setShareOpen(true);
  };

  const handleWhatsAppClick = () => {
    const refId = onLogWhatsAppOrder({
      product,
      variantId: selectedVariant?.id ?? '',
      quantity,
      selectedColor: selectedColor || undefined,
    });
    setLastWaRef(refId);
    setWaPreviewOpen(true);
  };

  const handleCopyWaMessage = async () => {
    try {
      await navigator.clipboard.writeText(waMessage);
      setWaCopied(true);
      window.setTimeout(() => setWaCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!revAuthor.trim() || !revComment.trim()) return;
    onAddReview({
      productId: product.id,
      author: revAuthor.trim(),
      city: revCity.trim() || 'Dhaka',
      rating: revRating,
      comment: revComment.trim(),
    });
    setRevAuthor('');
    setRevCity('');
    setRevRating(5);
    setRevComment('');
    setShowReviewForm(false);
  };

  const primaryActionLabel = !canPurchase
    ? 'Out of Stock'
    : isPreOrder
    ? 'Pre-Order Now'
    : 'Buy Now';

  const hasSpecs = Boolean(product.fabric || (product.specs && product.specs.length > 0));
  const hasCare = Boolean(product.careInstructions && product.careInstructions.length > 0);

  return (
    <div className="min-h-screen bg-[#FAF9F6] pb-[calc(5.75rem+env(safe-area-inset-bottom))] lg:pb-16">
      {/* Compact Minimal Product Header */}
      <header className="sticky top-0 z-40 border-b border-[#ECEAE5] bg-[#FAF9F6]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between px-3 sm:h-16 sm:px-6 lg:px-10">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to store"
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#1C1C1C] transition-colors hover:bg-[#F4F1EC]"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <p className="font-sans text-sm font-semibold tracking-tight text-[#1C1C1C] sm:text-base">
            Product Details
          </p>

          <button
            type="button"
            onClick={onOpenCart}
            aria-label={cartCount > 0 ? `Cart (${cartCount} items)` : 'Cart'}
            className="relative flex h-10 w-10 items-center justify-center rounded-full text-[#1C1C1C] transition-colors hover:bg-[#F4F1EC]"
          >
            <ShoppingCart className="h-5 w-5" />
            {cartCount > 0 && (
              <span className="absolute right-0.5 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C84C18] px-1 text-[10px] font-bold leading-none text-white tabular-nums">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="mx-auto max-w-[1280px] sm:px-6 sm:pt-6 lg:px-10 lg:pt-8">
        <div className="grid grid-cols-1 gap-0 lg:grid-cols-12 lg:items-start lg:gap-12">
          {/* LEFT: Large Clean Product Image Gallery */}
          <div className="lg:col-span-7 lg:sticky lg:top-24">
            <div
              className="relative aspect-square w-full overflow-hidden bg-white sm:rounded-3xl sm:border sm:border-[#ECEAE5] sm:aspect-[4/4] lg:aspect-[5/4]"
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              aria-roledescription={gallery.length > 1 ? 'carousel' : undefined}
              aria-label={product.title}
            >
              {activeImage ? (
                <ProductMedia
                  image={activeImage}
                  product={product}
                  priority
                  className="h-full w-full bg-white"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#F4F1EC] text-sm text-[#6B6862]">
                  No image available
                </div>
              )}

              {/* Subtle Fullscreen Zoom Button */}
              {activeImage && (
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  aria-label="Enlarge product image"
                  className="absolute right-3 bottom-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#1C1C1C] shadow-sm backdrop-blur-sm transition-colors hover:bg-white hover:text-[#C84C18]"
                >
                  <Maximize2 className="h-4 w-4" />
                </button>
              )}

              {/* Subtle Prev/Next Arrows on Desktop only when multiple images */}
              {gallery.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label="Previous image"
                    className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#1C1C1C] shadow-sm backdrop-blur-sm transition-colors hover:bg-white"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Next image"
                    className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#1C1C1C] shadow-sm backdrop-blur-sm transition-colors hover:bg-white"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>

            {/* Minimal Carousel Dot Indicators (only if more than 1 image) */}
            {gallery.length > 1 && (
              <div
                className="flex items-center justify-center gap-1.5 bg-[#FAF9F6] py-3.5"
                role="tablist"
                aria-label="Product images"
              >
                {gallery.map((img, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={img.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={`View image ${idx + 1}`}
                      onClick={() => setActiveIndex(idx)}
                      className={`h-1.5 rounded-full transition-all ${
                        isActive ? 'w-5 bg-[#C84C18]' : 'w-1.5 bg-[#D6D1C8] hover:bg-[#A8A29E]'
                      }`}
                    />
                  );
                })}
              </div>
            )}

            {/* Desktop Thumbnail Strip (clean, hidden on mobile to match reference simplicity) */}
            {gallery.length > 1 && (
              <div className="mt-1 hidden grid-cols-5 gap-2.5 sm:grid">
                {gallery.map((img, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      aria-label={`Select image ${idx + 1}: ${img.label}`}
                      className={`aspect-square overflow-hidden rounded-xl border bg-white transition-all ${
                        isActive
                          ? 'border-[#C84C18] ring-1 ring-[#C84C18]'
                          : 'border-[#ECEAE5] opacity-75 hover:opacity-100 hover:border-[#C84C18]/40'
                      }`}
                    >
                      <ProductMedia image={img} product={product} compact />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT: Clean, Minimal Product Information Panel */}
          <div className="rounded-t-3xl bg-white px-5 pt-5 pb-7 shadow-[0_-4px_20px_rgba(28,28,28,0.03)] sm:mt-6 sm:rounded-3xl sm:border sm:border-[#ECEAE5] sm:p-7 lg:col-span-5 lg:mt-0 lg:p-8 lg:shadow-none">
            {/* Row 1: Category / Rating on Left + Wishlist & Share on Right */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs font-medium text-[#6B6862]">
                {onSelectCategory ? (
                  <button
                    type="button"
                    onClick={() => onSelectCategory(product.category)}
                    className="truncate uppercase tracking-wider text-[#6B6862] transition-colors hover:text-[#C84C18]"
                  >
                    {product.category}
                  </button>
                ) : (
                  <span className="truncate uppercase tracking-wider">{product.category}</span>
                )}

                {productReviews.length > 0 && (
                  <a
                    href="#reviews"
                    className="inline-flex items-center gap-1 text-[#1C1C1C] transition-colors hover:text-[#C84C18]"
                  >
                    <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                    <span className="font-semibold tabular-nums">{avgRating.toFixed(1)}</span>
                    <span className="text-[#6B6862] tabular-nums">({productReviews.length})</span>
                  </a>
                )}
              </div>

              {/* [ Heart / Wishlist ] [ Share ] side by side */}
              <div className="flex shrink-0 items-center gap-1.5">
                {onToggleWishlist && (
                  <button
                    type="button"
                    onClick={() => onToggleWishlist(product.id)}
                    aria-pressed={isWishlisted}
                    aria-label={isWishlisted ? 'Remove from saved items' : 'Save product'}
                    className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
                      isWishlisted
                        ? 'border-[#C84C18]/30 bg-[#FDF0EA] text-[#C84C18]'
                        : 'border-[#ECEAE5] bg-[#FAF9F6] text-[#1C1C1C] hover:border-[#C84C18]/40 hover:text-[#C84C18]'
                    }`}
                  >
                    <Heart className={`h-[18px] w-[18px] ${isWishlisted ? 'fill-[#C84C18]' : ''}`} />
                  </button>
                )}

                <div className="relative">
                  <button
                    type="button"
                    onClick={handleShareClick}
                    aria-label="Share product"
                    aria-expanded={shareOpen}
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-[#ECEAE5] bg-[#FAF9F6] text-[#1C1C1C] transition-colors hover:border-[#C84C18]/40 hover:text-[#C84C18]"
                  >
                    <Share2 className="h-[18px] w-[18px]" />
                  </button>

                  {shareOpen && (
                    <div
                      role="dialog"
                      aria-label="Share product"
                      className="absolute right-0 top-12 z-30 w-64 rounded-2xl border border-[#ECEAE5] bg-white p-3.5 shadow-[0_14px_38px_rgba(28,28,28,0.12)]"
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-xs font-semibold text-[#1C1C1C]">Share Product</p>
                        <button
                          type="button"
                          onClick={() => setShareOpen(false)}
                          aria-label="Close share menu"
                          className="rounded-full p-1 text-[#6B6862] hover:bg-[#F4F1EC] hover:text-[#1C1C1C]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 rounded-xl border border-[#ECEAE5] bg-[#FAF9F6] px-2.5 py-2">
                        <Link2 className="h-3.5 w-3.5 shrink-0 text-[#6B6862]" />
                        <span className="min-w-0 flex-1 truncate text-[11px] text-[#6B6862]">
                          {canonicalProductUrl}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={handleCopyLink}
                        className="mt-2.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-[#C84C18] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#AE4012]"
                      >
                        {linkCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {linkCopied ? 'Product link copied' : 'Copy Link'}
                      </button>

                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(`${product.title} — ${canonicalProductUrl}`)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex h-8 items-center justify-center gap-1 rounded-full border border-[#ECEAE5] bg-white text-[11px] font-medium text-[#1C1C1C] transition-colors hover:border-[#15803D]/40 hover:text-[#15803D]"
                        >
                          <MessageCircle className="h-3 w-3" />
                          WhatsApp
                        </a>
                        <a
                          href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(canonicalProductUrl)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex h-8 items-center justify-center rounded-full border border-[#ECEAE5] bg-white text-[11px] font-medium text-[#1C1C1C] transition-colors hover:border-[#C84C18]/40 hover:text-[#C84C18]"
                        >
                          Facebook
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Row 2: Product Title */}
            <h1 className="mt-2.5 font-display text-2xl font-medium leading-[1.18] tracking-tight text-[#1C1C1C] sm:text-3xl">
              {product.title}
            </h1>

            {/* Row 3: Price + Original Price + Availability */}
            <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 tabular-nums">
              <span className="font-sans text-2xl font-bold tracking-tight text-[#C84C18]">
                {formatBDT(product.price)}
              </span>
              {product.compareAtPrice && product.compareAtPrice > product.price && (
                <span className="text-sm text-[#6B6862] line-through">
                  {formatBDT(product.compareAtPrice)}
                </span>
              )}
              {discountPct > 0 && (
                <span className="rounded-full bg-[#FDF0EA] px-2 py-0.5 text-[11px] font-semibold text-[#C84C18]">
                  -{discountPct}%
                </span>
              )}

              <span
                className={`ml-auto rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  stockStatus === 'preorder'
                    ? 'bg-[#C84C18] text-white'
                    : stockStatus === 'out_of_stock'
                    ? 'bg-[#1C1C1C]/10 text-[#1C1C1C]'
                    : stockStatus === 'low_stock'
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-emerald-50 text-emerald-800'
                }`}
              >
                {stockStatus === 'preorder'
                  ? 'PRE-ORDER'
                  : stockStatus === 'out_of_stock'
                  ? 'Out of Stock'
                  : stockStatus === 'low_stock'
                  ? maxStock > 0
                    ? `Low Stock (${maxStock})`
                    : 'Backorder'
                  : 'In Stock'}
              </span>
            </div>

            {/* Pre-Order Advance Payment Info (Strictly for Pre-Order products only) */}
            {isPreOrder && (
              <div className="mt-4 rounded-2xl border border-[#C84C18]/20 bg-[#FDF0EA] p-3.5 text-xs text-[#1C1C1C]">
                <p className="font-semibold text-[#C84C18]">
                  Pre-Order Advance: {formatBDT(preOrderAdvancePerUnit)} / unit via bKash
                </p>
                <p className="mt-1 text-[#57534E] tabular-nums">
                  Pay <strong>{formatBDT(preOrderAdvanceTotal)}</strong> now for {quantity}{' '}
                  {quantity === 1 ? 'unit' : 'units'}
                  {product.price > PREORDER_ADVANCE_PER_UNIT
                    ? ` · Remaining balance on delivery: ${formatBDT(preOrderRemainingTotal)}`
                    : ''}
                </p>
              </div>
            )}

            {/* Row 4: Compact Description with Read More Toggle */}
            {fullDescription && (
              <div className="mt-4 text-sm leading-relaxed text-[#6B6862]">
                <p>
                  {displayedDescription}
                  {isLongDescription && (
                    <button
                      type="button"
                      onClick={() => setDescExpanded((v) => !v)}
                      className="ml-1.5 font-semibold text-[#1C1C1C] underline decoration-[#C84C18]/60 underline-offset-2 transition-colors hover:text-[#C84C18]"
                    >
                      {descExpanded ? 'Show Less' : 'Read More'}
                    </button>
                  )}
                </p>
              </div>
            )}

            {/* Row 5: Minimal Side-by-Side Color & Size/Option Selectors */}
            {(hasColorOptions || showVariantSelector) && (
              <div
                className={`mt-5 grid gap-5 ${
                  hasColorOptions && showVariantSelector ? 'grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {hasColorOptions && (
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#1C1C1C]">Colors</span>
                      <span className="truncate text-[#6B6862]">{selectedColor}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {product.colors!.map((color) => {
                        const active = color.name === selectedColor;
                        const lightSwatch = isLightHex(color.hex);
                        return (
                          <button
                            key={color.id}
                            type="button"
                            onClick={() => setSelectedColor(color.name)}
                            aria-label={`Select color ${color.name}`}
                            aria-pressed={active}
                            title={color.name}
                            className={`flex h-9 w-9 items-center justify-center rounded-full border transition-all ${
                              active
                                ? 'border-[#1C1C1C] ring-2 ring-[#C84C18]/30'
                                : 'border-[#ECEAE5] hover:border-[#A8A29E]'
                            }`}
                            style={{ backgroundColor: color.hex }}
                          >
                            {active && (
                              <Check
                                className={`h-4 w-4 stroke-[2.5] ${
                                  lightSwatch ? 'text-[#1C1C1C]' : 'text-white'
                                }`}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {showVariantSelector && (
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#1C1C1C]">Size / Option</span>
                      {selectedVariant && (
                        <span className="truncate text-[#6B6862]">{selectedVariant.label}</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {product.variants.map((variant) => {
                        const active = variant.id === selectedVariant?.id;
                        const soldOut =
                          !isPreOrder && !product.allowBackorders && variant.stock <= 0;
                        return (
                          <button
                            key={variant.id}
                            type="button"
                            disabled={soldOut}
                            aria-pressed={active}
                            onClick={() => {
                              setSelectedVariantId(variant.id);
                              setQuantity((q) =>
                                isPreOrder || product.allowBackorders
                                  ? q
                                  : Math.min(q, Math.max(1, variant.stock))
                              );
                            }}
                            className={`inline-flex h-9 min-w-[2.5rem] items-center justify-center rounded-full border px-3 text-xs font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-35 disabled:line-through ${
                              active
                                ? 'border-[#1C1C1C] bg-[#1C1C1C] text-white'
                                : 'border-[#ECEAE5] bg-[#FAF9F6] text-[#1C1C1C] hover:border-[#1C1C1C]/40'
                            }`}
                          >
                            {variant.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {product.sizeGuideNote && showVariantSelector && (
              <p className="mt-2.5 text-xs text-[#6B6862]">{product.sizeGuideNote}</p>
            )}

            {/* Compact Quantity Row */}
            {canPurchase && (
              <div className="mt-5 flex items-center justify-between gap-4 border-t border-[#ECEAE5] pt-4">
                <span className="text-xs font-semibold text-[#1C1C1C]">Quantity</span>
                <div className="flex items-center gap-3">
                  <div className="inline-flex h-9 items-center rounded-full border border-[#ECEAE5] bg-[#FAF9F6]">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Decrease quantity"
                      className="flex h-full w-9 items-center justify-center rounded-l-full text-[#1C1C1C] hover:bg-[#ECEAE5]/60"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-8 text-center text-xs font-bold tabular-nums text-[#1C1C1C]">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                      aria-label="Increase quantity"
                      className="flex h-full w-9 items-center justify-center rounded-r-full text-[#1C1C1C] hover:bg-[#ECEAE5]/60"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-[#1C1C1C]">
                    {formatBDT(product.price * quantity)}
                  </span>
                </div>
              </div>
            )}

            {!canPurchase && (
              <p className="mt-5 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                This product is currently out of stock and unavailable for purchase.
              </p>
            )}

            {/* Desktop Purchase Buttons (Hidden on mobile where sticky bar lives) */}
            <div className="mt-6 hidden lg:grid lg:grid-cols-2 lg:gap-3">
              <button
                type="button"
                disabled={!canPurchase}
                onClick={() =>
                  onAddToCart(
                    product,
                    selectedVariant?.id ?? '',
                    quantity,
                    selectedColor || undefined
                  )
                }
                className="flex h-12 items-center justify-center gap-2 rounded-full border border-[#1C1C1C] bg-white px-5 text-sm font-semibold text-[#1C1C1C] transition-colors hover:bg-[#F4F1EC] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ShoppingBag className="h-4 w-4" />
                {isPreOrder ? 'Add Pre-Order' : 'Add to Cart'}
              </button>

              <button
                type="button"
                disabled={!canPurchase}
                onClick={() =>
                  onBuyCOD(product, selectedVariant?.id ?? '', quantity, selectedColor || undefined)
                }
                className="flex h-12 items-center justify-center rounded-full bg-[#C84C18] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#AE4012] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {primaryActionLabel}
              </button>
            </div>

            {/* Quiet WhatsApp Order Link & Delivery Note */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B6862]">
              <span className="inline-flex items-center gap-1.5">
                <Truck className="h-3.5 w-3.5 text-[#C84C18]" />
                {product.price * quantity >= settings.freeDeliveryThreshold
                  ? 'Free nationwide delivery'
                  : `Dhaka ৳60–100 · Outside ${formatBDT(settings.outsideDhakaDeliveryFee)}`}
              </span>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleWhatsAppClick}
                className="inline-flex items-center gap-1 font-semibold text-[#15803D] transition-opacity hover:opacity-80"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Order on WhatsApp
              </a>
            </div>

            {/* Optional inline copyable WhatsApp message panel */}
            {waPreviewOpen && (
              <div className="mt-4 rounded-2xl border border-[#ECEAE5] bg-[#FAF9F6] p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-medium text-[#1C1C1C]">
                    WhatsApp order logged {lastWaRef ? `(${lastWaRef})` : ''}. Copy if it did not open automatically:
                  </p>
                  <button
                    type="button"
                    onClick={() => setWaPreviewOpen(false)}
                    className="text-[#6B6862] hover:text-[#1C1C1C]"
                    aria-label="Close message preview"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <pre className="mt-2 whitespace-pre-wrap rounded-xl border border-[#ECEAE5] bg-white p-2.5 font-sans text-xs text-[#57534E]">
                  {waMessage}
                </pre>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#15803D] px-3 text-xs font-medium text-white hover:bg-[#166534]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Open WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyWaMessage}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#ECEAE5] bg-white px-3 text-xs font-medium text-[#1C1C1C] hover:bg-[#F4F1EC]"
                  >
                    {waCopied ? <Check className="h-3.5 w-3.5 text-[#15803D]" /> : <Copy className="h-3.5 w-3.5" />}
                    {waCopied ? 'Copied' : 'Copy Message'}
                  </button>
                </div>
              </div>
            )}

            {/* Quiet Collapsible Detail Accordions (All collapsed by default) */}
            <div className="mt-6 divide-y divide-[#ECEAE5] border-t border-[#ECEAE5]">
              {hasSpecs && (
                <div>
                  <button
                    type="button"
                    onClick={() => setOpenAccordion((v) => (v === 'specs' ? null : 'specs'))}
                    className="flex w-full items-center justify-between py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-[#1C1C1C]"
                  >
                    Specifications &amp; Material
                    <ChevronDown
                      className={`h-4 w-4 text-[#6B6862] transition-transform ${
                        openAccordion === 'specs' ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {openAccordion === 'specs' && (
                    <dl className="divide-y divide-[#ECEAE5]/70 pb-4 text-xs">
                      {product.sku && (
                        <div className="flex justify-between gap-4 py-2">
                          <dt className="text-[#6B6862]">SKU</dt>
                          <dd className="font-mono font-medium text-[#1C1C1C]">{fullSku}</dd>
                        </div>
                      )}
                      {product.fabric && (
                        <div className="flex justify-between gap-4 py-2">
                          <dt className="text-[#6B6862]">Material</dt>
                          <dd className="text-right font-medium text-[#1C1C1C]">{product.fabric}</dd>
                        </div>
                      )}
                      {product.origin && (
                        <div className="flex justify-between gap-4 py-2">
                          <dt className="text-[#6B6862]">Origin</dt>
                          <dd className="text-right font-medium text-[#1C1C1C]">{product.origin}</dd>
                        </div>
                      )}
                      {product.specs.map((spec) => (
                        <div key={spec.label} className="flex justify-between gap-4 py-2">
                          <dt className="text-[#6B6862]">{spec.label}</dt>
                          <dd className="text-right font-medium text-[#1C1C1C]">{spec.value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              )}

              <div>
                <button
                  type="button"
                  onClick={() => setOpenAccordion((v) => (v === 'shipping' ? null : 'shipping'))}
                  className="flex w-full items-center justify-between py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-[#1C1C1C]"
                >
                  Delivery &amp; Exchange
                  <ChevronDown
                    className={`h-4 w-4 text-[#6B6862] transition-transform ${
                      openAccordion === 'shipping' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openAccordion === 'shipping' && (
                  <div className="space-y-1.5 pb-4 text-xs leading-relaxed text-[#6B6862]">
                    <p>Inside Dhaka: 24–48 hrs (৳60–৳100 depending on weight &amp; area)</p>
                    <p>Outside Dhaka: 2–4 days ({formatBDT(settings.outsideDhakaDeliveryFee)})</p>
                    <p>Free delivery on orders over {formatBDT(settings.freeDeliveryThreshold)}.</p>
                    <p>7-day easy exchange on unworn items with original tags.</p>
                  </div>
                )}
              </div>

              {hasCare && (
                <div>
                  <button
                    type="button"
                    onClick={() => setOpenAccordion((v) => (v === 'care' ? null : 'care'))}
                    className="flex w-full items-center justify-between py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-[#1C1C1C]"
                  >
                    Care Instructions
                    <ChevronDown
                      className={`h-4 w-4 text-[#6B6862] transition-transform ${
                        openAccordion === 'care' ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <ul className="list-disc space-y-1 pb-4 pl-4 text-xs text-[#6B6862]">
                    {product.careInstructions.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Customer Reviews */}
        <section id="reviews" className="mt-10 px-4 sm:mt-14 sm:px-0">
          <div className="flex flex-wrap items-end justify-between gap-3 border-t border-[#ECEAE5] pt-8">
            <div>
              <h2 className="font-display text-2xl font-medium text-[#1C1C1C]">
                Reviews ({productReviews.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowReviewForm((v) => !v)}
              className="h-9 rounded-full border border-[#ECEAE5] bg-white px-4 text-xs font-semibold text-[#1C1C1C] transition-colors hover:border-[#C84C18]/50 hover:text-[#C84C18]"
            >
              {showReviewForm ? 'Cancel' : 'Write a Review'}
            </button>
          </div>

          {showReviewForm && (
            <form
              onSubmit={handleReviewSubmit}
              className="mt-5 max-w-xl space-y-3.5 rounded-2xl border border-[#ECEAE5] bg-white p-5"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  required
                  type="text"
                  value={revAuthor}
                  onChange={(e) => setRevAuthor(e.target.value)}
                  placeholder="Your Name"
                  className="h-10 w-full rounded-full border border-[#ECEAE5] bg-[#FAF9F6] px-4 text-sm text-[#1C1C1C]"
                />
                <input
                  type="text"
                  value={revCity}
                  onChange={(e) => setRevCity(e.target.value)}
                  placeholder="City / Area (optional)"
                  className="h-10 w-full rounded-full border border-[#ECEAE5] bg-[#FAF9F6] px-4 text-sm text-[#1C1C1C]"
                />
              </div>

              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRevRating(star)}
                    aria-label={`Rate ${star} stars`}
                    className="p-1"
                  >
                    <Star
                      className={`h-5 w-5 ${
                        star <= revRating ? 'fill-[#F59E0B] text-[#F59E0B]' : 'text-[#D6D1C8]'
                      }`}
                    />
                  </button>
                ))}
              </div>

              <textarea
                required
                rows={3}
                value={revComment}
                onChange={(e) => setRevComment(e.target.value)}
                placeholder="Share your honest experience..."
                className="w-full rounded-2xl border border-[#ECEAE5] bg-[#FAF9F6] p-3.5 text-sm text-[#1C1C1C]"
              />

              <button
                type="submit"
                className="h-10 rounded-full bg-[#C84C18] px-6 text-xs font-semibold text-white hover:bg-[#AE4012]"
              >
                Submit Review
              </button>
            </form>
          )}

          {productReviews.length === 0 ? (
            <p className="mt-4 text-sm text-[#6B6862]">
              No reviews yet for this product.
            </p>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {productReviews.map((review) => (
                <article
                  key={review.id}
                  className="rounded-2xl border border-[#ECEAE5] bg-white p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`h-3.5 w-3.5 ${
                            i < review.rating ? 'fill-[#F59E0B] text-[#F59E0B]' : 'text-[#ECEAE5]'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-[11px] text-[#6B6862]">
                      {new Date(review.createdAt).toLocaleDateString('en-GB', {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </span>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#57534E]">{review.comment}</p>
                  <p className="mt-3 text-xs text-[#6B6862]">
                    <strong className="font-semibold text-[#1C1C1C]">{review.author}</strong> ·{' '}
                    {review.city}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <section className="mt-10 px-4 sm:mt-14 sm:px-0">
            <h2 className="border-t border-[#ECEAE5] pt-8 font-display text-2xl font-medium text-[#1C1C1C]">
              You May Also Like
            </h2>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
              {relatedProducts.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onSelectProduct(rel)}
                  className="group flex flex-col rounded-2xl border border-[#ECEAE5] bg-white p-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-[#D9D4CB] hover:shadow-[0_10px_28px_rgba(28,28,28,0.06)] sm:p-3"
                >
                  <div className="aspect-square w-full overflow-hidden rounded-xl bg-[#F4F1EC] sm:aspect-[4/3]">
                    {rel.images[0] && <ProductMedia image={rel.images[0]} product={rel} />}
                  </div>
                  <p className="mt-2.5 line-clamp-2 px-1 text-xs font-medium text-[#1C1C1C] group-hover:text-[#C84C18] sm:text-sm">
                    {rel.title}
                  </p>
                  <p className="mt-1 px-1 pb-1 text-sm font-bold tabular-nums text-[#1C1C1C]">
                    {formatBDT(rel.price)}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Mobile Sticky Bottom Purchase Bar (Matches Reference + Safe-Area Inset) */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#ECEAE5] bg-white/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={!canPurchase}
            onClick={() =>
              onAddToCart(
                product,
                selectedVariant?.id ?? '',
                quantity,
                selectedColor || undefined
              )
            }
            className="flex h-12 items-center justify-center gap-1.5 rounded-full border border-[#1C1C1C] bg-white px-3 text-xs font-semibold uppercase tracking-wide text-[#1C1C1C] transition-colors hover:bg-[#F4F1EC] disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
          >
            <ShoppingBag className="h-4 w-4 shrink-0" />
            <span className="truncate">{isPreOrder ? 'Add Pre-Order' : 'Add to Cart'}</span>
          </button>

          <button
            type="button"
            disabled={!canPurchase}
            onClick={() =>
              onBuyCOD(product, selectedVariant?.id ?? '', quantity, selectedColor || undefined)
            }
            className="flex h-12 items-center justify-center rounded-full bg-[#C84C18] px-3 text-xs font-semibold uppercase tracking-wide text-white transition-colors hover:bg-[#AE4012] disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
          >
            <span className="truncate">{primaryActionLabel}</span>
          </button>
        </div>
      </div>

      {/* Fullscreen Lightbox Modal */}
      {lightboxOpen && activeImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close fullscreen view"
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <div
            className="relative max-h-[85vh] w-full max-w-4xl overflow-hidden rounded-2xl bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="aspect-square max-h-[72vh] w-full sm:aspect-[4/3]">
              <ProductMedia image={activeImage} product={product} priority className="bg-white" />
            </div>
            {gallery.length > 1 && (
              <div className="flex items-center justify-between border-t border-[#ECEAE5] bg-white px-4 py-3 text-xs sm:text-sm">
                <span className="font-medium text-[#1C1C1C] tabular-nums">
                  {activeIndex + 1} / {gallery.length}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrev}
                    className="rounded-full border border-[#ECEAE5] px-3.5 py-1.5 text-xs font-medium text-[#1C1C1C] hover:bg-[#F4F1EC]"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    className="rounded-full border border-[#ECEAE5] px-3.5 py-1.5 text-xs font-medium text-[#1C1C1C] hover:bg-[#F4F1EC]"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
