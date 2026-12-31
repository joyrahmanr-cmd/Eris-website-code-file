import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Link2,
  Maximize2,
  MessageCircle,
  Minus,
  Plus,
  RefreshCcw,
  ShieldCheck,
  Star,
  Truck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Product, Review, StoreSettings } from '../types';
import {
  buildProductShareUrl,
  buildWhatsAppProductMessage,
  buildWhatsAppUrl,
  formatBDT,
} from '../utils/store';
import { ProductMedia } from './ProductMedia';

interface ProductDetailPageProps {
  product: Product;
  allProducts: Product[];
  reviews: Review[];
  settings: StoreSettings;
  onBack: () => void;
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

export function ProductDetailPage({
  product,
  allProducts,
  reviews,
  settings,
  onBack,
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
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [openAccordion, setOpenAccordion] = useState<'details' | 'specs' | 'care' | null>('details');
  const [waPreviewOpen, setWaPreviewOpen] = useState(false);
  const [waCopied, setWaCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [lastWaRef, setLastWaRef] = useState<string | undefined>(undefined);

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
    setLightboxOpen(false);
    setWaPreviewOpen(false);
    setLastWaRef(undefined);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [product.id]);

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

  const combinedVariantLabel = useMemo(() => {
    const baseLabel = selectedVariant?.label?.trim() || '';
    const colorLabel = selectedColor.trim();
    if (colorLabel && baseLabel) {
      return baseLabel.toLowerCase() === 'standard' ? colorLabel : `${colorLabel} / ${baseLabel}`;
    }
    return colorLabel || baseLabel || 'Standard';
  }, [selectedColor, selectedVariant]);

  const maxStock = selectedVariant ? selectedVariant.stock : product.stock;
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
    () => allProducts.filter((p) => p.id !== product.id).slice(0, 3),
    [allProducts, product.id]
  );

  const activeImage = gallery[activeIndex] ?? gallery[0];

  const savings =
    product.compareAtPrice && product.compareAtPrice > product.price
      ? product.compareAtPrice - product.price
      : 0;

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

  const handlePrev = () => setActiveIndex((prev) => (prev === 0 ? gallery.length - 1 : prev - 1));
  const handleNext = () => setActiveIndex((prev) => (prev === gallery.length - 1 ? 0 : prev + 1));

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
      setTimeout(() => setWaCopied(false), 2000);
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

  return (
    <div className="bg-white pb-24 lg:pb-16">
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
        {/* Breadcrumb */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-neutral-700 transition-colors hover:text-[#16423C]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>

          <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-500">
            <div className="flex items-center gap-2">
              <span>{product.category}</span>
              <span aria-hidden="true">/</span>
              <span className="font-mono text-neutral-700">{fullSku}</span>
            </div>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(buildProductShareUrl(product));
                  setLinkCopied(true);
                  setTimeout(() => setLinkCopied(false), 2000);
                } catch {
                  // Ignore clipboard failures
                }
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-700 transition-colors hover:border-[#16423C] hover:text-[#16423C]"
            >
              {linkCopied ? <Check className="h-3.5 w-3.5 text-[#15803D]" /> : <Link2 className="h-3.5 w-3.5" />}
              {linkCopied ? 'Link Copied' : 'Copy Link'}
            </button>
          </div>
        </div>

        {/* Main 2-Column PDP Split */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start lg:gap-12">
          {/* LEFT: Sticky 5-Image Interactive Gallery */}
          <div className="lg:col-span-7 lg:sticky lg:top-28">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-neutral-200 bg-[#F5F5F3]">
              {activeImage && (
                <ProductMedia
                  image={activeImage}
                  product={product}
                  priority
                  className="h-full w-full"
                />
              )}

              {/* Counter + label */}
              <div className="pointer-events-none absolute left-3 top-3 rounded bg-white/92 px-2.5 py-1 text-xs font-medium text-neutral-800 backdrop-blur-sm tabular-nums">
                {activeIndex + 1} / {gallery.length} · {activeImage?.label || 'Photo'}
              </div>

              {/* Lightbox Expand */}
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                aria-label="Enlarge image"
                className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-md bg-white/92 text-neutral-800 shadow-sm backdrop-blur-sm transition-colors hover:bg-white hover:text-[#16423C]"
              >
                <Maximize2 className="h-4 w-4" />
              </button>

              {/* Prev / Next Arrows */}
              {gallery.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label="Previous image"
                    className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-neutral-900 shadow-sm transition-colors hover:bg-white"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Next image"
                    className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-neutral-900 shadow-sm transition-colors hover:bg-white"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>

            {/* 5-Thumbnail Gallery Strip */}
            <div className="mt-3 grid grid-cols-5 gap-2.5 sm:gap-3">
              {gallery.map((img, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    aria-label={`View image ${idx + 1}: ${img.label}`}
                    className={`group relative flex flex-col overflow-hidden rounded-md border transition-all ${
                      isActive
                        ? 'border-[#16423C] ring-1 ring-[#16423C]'
                        : 'border-neutral-200 hover:border-neutral-400'
                    }`}
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#F5F5F3]">
                      <ProductMedia image={img} product={product} compact />
                    </div>
                    <span
                      className={`w-full truncate px-1 py-1 text-center text-[11px] font-medium ${
                        isActive ? 'bg-[#16423C] text-white' : 'bg-white text-neutral-600'
                      }`}
                    >
                      {img.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT: Sticky Contiguous Purchase Module */}
          <div className="lg:col-span-5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
              <span>{product.category}</span>
              <span aria-hidden="true">·</span>
              <span>{product.origin}</span>
              {product.tag && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[#16423C]">{product.tag}</span>
                </>
              )}
            </div>

            <h1 className="mt-2 font-display text-3xl sm:text-4xl font-medium leading-[1.12] tracking-tight text-neutral-950 text-balance">
              {product.title}
            </h1>
            <p className="mt-2 text-base text-neutral-600">{product.subtitle}</p>

            {/* Rating summary */}
            {productReviews.length > 0 && (
              <a
                href="#reviews"
                className="mt-3 inline-flex items-center gap-1.5 text-sm text-neutral-700 hover:text-[#16423C]"
              >
                <span className="flex items-center text-amber-600">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className={`h-3.5 w-3.5 ${
                        i < Math.round(avgRating) ? 'fill-amber-500 text-amber-500' : 'text-neutral-300'
                      }`}
                    />
                  ))}
                </span>
                <span className="font-medium tabular-nums">{avgRating.toFixed(1)}</span>
                <span className="text-neutral-500">({productReviews.length} reviews)</span>
              </a>
            )}

            {/* Price & Availability */}
            <div className="mt-5 flex flex-wrap items-baseline gap-3 border-y border-neutral-200 py-4 tabular-nums">
              <span className="font-sans text-3xl font-semibold tracking-tight text-neutral-950">
                {formatBDT(product.price)}
              </span>
              {product.compareAtPrice && product.compareAtPrice > product.price && (
                <span className="text-lg text-neutral-400 line-through">
                  {formatBDT(product.compareAtPrice)}
                </span>
              )}
              {savings > 0 && (
                <span className="text-sm font-medium text-[#16423C]">
                  You save {formatBDT(savings)}
                </span>
              )}
              <span className="ml-auto text-xs font-medium text-neutral-600">
                {maxStock > 0 ? `${maxStock} in stock` : 'Out of stock'}
              </span>
            </div>

            {/* Color Swatch Selector */}
            {product.colors && product.colors.length > 0 && (
              <div className="mt-6">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-neutral-900">Color</span>
                  <span className="text-xs font-medium text-neutral-600">{selectedColor}</span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2.5">
                  {product.colors.map((color) => {
                    const active = color.name === selectedColor;
                    return (
                      <button
                        key={color.id}
                        type="button"
                        onClick={() => setSelectedColor(color.name)}
                        aria-label={`Select color ${color.name}`}
                        aria-pressed={active}
                        title={color.name}
                        className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition-all ${
                          active
                            ? 'border-[#16423C] ring-2 ring-[#16423C]/25'
                            : 'border-neutral-200 hover:border-neutral-400'
                        }`}
                      >
                        <span
                          className="h-6 w-6 rounded-full border border-neutral-300/80"
                          style={{ backgroundColor: color.hex }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Variant Selector */}
            {product.variants.length > 0 && (
              <div className="mt-6">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-neutral-900">Select Option</span>
                  {selectedVariant && (
                    <span className="text-xs text-neutral-500">{selectedVariant.label}</span>
                  )}
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {product.variants.map((variant) => {
                    const active = variant.id === selectedVariant?.id;
                    const soldOut = variant.stock <= 0;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        disabled={soldOut}
                        onClick={() => {
                          setSelectedVariantId(variant.id);
                          setQuantity((q) => Math.min(q, Math.max(1, variant.stock)));
                        }}
                        className={`inline-flex h-10 items-center gap-2 rounded-md border px-4 text-sm font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                          active
                            ? 'border-[#16423C] bg-[#16423C] text-white'
                            : 'border-neutral-300 bg-white text-neutral-800 hover:border-neutral-900'
                        }`}
                      >
                        {variant.colorHex && (
                          <span
                            className={`h-3 w-3 shrink-0 rounded-full border ${
                              active ? 'border-white/70' : 'border-neutral-300'
                            }`}
                            style={{ backgroundColor: variant.colorHex }}
                          />
                        )}
                        {variant.label}
                      </button>
                    );
                  })}
                </div>
                {product.sizeGuideNote && (
                  <p className="mt-2 text-xs text-neutral-500">{product.sizeGuideNote}</p>
                )}
              </div>
            )}

            {/* Quantity Stepper */}
            <div className="mt-6 flex items-center gap-4">
              <span className="text-sm font-medium text-neutral-900">Quantity</span>
              <div className="inline-flex h-10 items-center rounded-md border border-neutral-300 bg-white">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="flex h-full w-10 items-center justify-center text-neutral-700 hover:bg-neutral-100"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-10 text-center text-sm font-semibold tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(Math.max(1, maxStock), q + 1))}
                  aria-label="Increase quantity"
                  className="flex h-full w-10 items-center justify-center text-neutral-700 hover:bg-neutral-100"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <span className="text-sm text-neutral-500 tabular-nums">
                Total: <strong className="text-neutral-950">{formatBDT(product.price * quantity)}</strong>
              </span>
            </div>

            {/* 3 Primary Buy Actions: Cash on Delivery, Add to Cart, WhatsApp */}
            <div className="mt-7 flex flex-col gap-3">
              <button
                type="button"
                disabled={maxStock <= 0}
                onClick={() =>
                  onBuyCOD(product, selectedVariant?.id ?? '', quantity, selectedColor || undefined)
                }
                className="flex h-12 w-full items-center justify-center gap-2 rounded-md bg-[#16423C] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#0F2F2B] disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" />
                Cash on Delivery
              </button>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={maxStock <= 0}
                  onClick={() =>
                    onAddToCart(
                      product,
                      selectedVariant?.id ?? '',
                      quantity,
                      selectedColor || undefined
                    )
                  }
                  className="flex h-12 items-center justify-center rounded-md border border-neutral-900 bg-white px-5 text-sm font-semibold text-neutral-950 transition-colors hover:bg-neutral-100 disabled:opacity-50"
                >
                  Add to Cart
                </button>

                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleWhatsAppClick}
                  className="flex h-12 items-center justify-center gap-2 rounded-md bg-[#15803D] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#166534]"
                >
                  <MessageCircle className="h-4 w-4" />
                  WhatsApp
                </a>
              </div>
            </div>

            {/* Optional inline copyable WhatsApp message panel */}
            {waPreviewOpen && (
              <div className="mt-4 rounded-md border border-neutral-200 bg-[#F7FAF8] p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-medium text-[#16423C]">
                    WhatsApp order logged {lastWaRef ? `(${lastWaRef})` : ''}. If WhatsApp did not open automatically, copy this message:
                  </p>
                  <button
                    type="button"
                    onClick={() => setWaPreviewOpen(false)}
                    className="text-neutral-400 hover:text-neutral-700"
                    aria-label="Close message preview"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <pre className="mt-2 whitespace-pre-wrap rounded border border-neutral-200 bg-white p-2.5 font-sans text-xs text-neutral-700">
                  {waMessage}
                </pre>
                <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1.5 rounded bg-[#15803D] px-3 text-xs font-medium text-white hover:bg-[#166534]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Open WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyWaMessage}
                    className="inline-flex h-8 items-center gap-1.5 rounded border border-neutral-300 bg-white px-3 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
                  >
                    {waCopied ? <Check className="h-3.5 w-3.5 text-[#15803D]" /> : <Copy className="h-3.5 w-3.5" />}
                    {waCopied ? 'Copied' : 'Copy Message'}
                  </button>
                  <span className="text-xs text-neutral-500 tabular-nums">
                    +{settings.whatsappNumber}
                  </span>
                </div>
              </div>
            )}

            {/* Delivery Terms Strip */}
            <div className="mt-6 space-y-2.5 rounded-lg border border-neutral-200 bg-[#FAFAFA] p-4 text-sm text-neutral-700">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2">
                  <Truck className="h-4 w-4 text-[#16423C]" />
                  Inside Dhaka (24–48 hrs)
                </span>
                <span className="font-medium tabular-nums">
                  {product.price * quantity >= settings.freeDeliveryThreshold
                    ? 'Free'
                    : '৳60–৳100'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2">
                  <Truck className="h-4 w-4 text-neutral-400" />
                  Outside Dhaka (2–4 days)
                </span>
                <span className="font-medium tabular-nums">
                  {product.price * quantity >= settings.freeDeliveryThreshold
                    ? 'Free'
                    : formatBDT(settings.outsideDhakaDeliveryFee)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-neutral-200 pt-2.5 text-xs text-neutral-500">
                <span className="inline-flex items-center gap-2">
                  <RefreshCcw className="h-3.5 w-3.5 text-[#16423C]" />
                  7-day easy exchange · Free shipping over {formatBDT(settings.freeDeliveryThreshold)}
                </span>
              </div>
            </div>

            {/* Expandable Accordions */}
            <div className="mt-6 divide-y divide-neutral-200 border-y border-neutral-200">
              <div>
                <button
                  type="button"
                  onClick={() =>
                    setOpenAccordion((v) => (v === 'details' ? null : 'details'))
                  }
                  className="flex w-full items-center justify-between py-4 text-left text-sm font-semibold text-neutral-950"
                >
                  Description &amp; Highlights
                  <ChevronDown
                    className={`h-4 w-4 text-neutral-500 transition-transform ${
                      openAccordion === 'details' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openAccordion === 'details' && (
                  <div className="pb-5 text-sm leading-relaxed text-neutral-600">
                    <p>{product.description}</p>
                    <ul className="mt-3 space-y-1.5 text-neutral-800">
                      {product.highlights.map((h) => (
                        <li key={h} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#16423C]" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setOpenAccordion((v) => (v === 'specs' ? null : 'specs'))}
                  className="flex w-full items-center justify-between py-4 text-left text-sm font-semibold text-neutral-950"
                >
                  Specifications &amp; Material
                  <ChevronDown
                    className={`h-4 w-4 text-neutral-500 transition-transform ${
                      openAccordion === 'specs' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openAccordion === 'specs' && (
                  <dl className="divide-y divide-neutral-100 pb-5 text-sm">
                    <div className="flex justify-between gap-4 py-2">
                      <dt className="text-neutral-500">Material</dt>
                      <dd className="text-right font-medium text-neutral-900">{product.fabric}</dd>
                    </div>
                    {product.specs.map((spec) => (
                      <div key={spec.label} className="flex justify-between gap-4 py-2">
                        <dt className="text-neutral-500">{spec.label}</dt>
                        <dd className="text-right font-medium text-neutral-900">{spec.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setOpenAccordion((v) => (v === 'care' ? null : 'care'))}
                  className="flex w-full items-center justify-between py-4 text-left text-sm font-semibold text-neutral-950"
                >
                  Care &amp; Exchange Policy
                  <ChevronDown
                    className={`h-4 w-4 text-neutral-500 transition-transform ${
                      openAccordion === 'care' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openAccordion === 'care' && (
                  <div className="pb-5 text-sm text-neutral-600">
                    <ul className="list-disc space-y-1.5 pl-5">
                      {product.careInstructions.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                    <p className="mt-3 text-xs text-neutral-500">
                      Unworn items with original tags may be exchanged within 7 days of delivery across Bangladesh.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Customer Reviews Section */}
        <section id="reviews" className="mt-16 border-t border-neutral-200 pt-12">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-medium tracking-wide text-neutral-500">
                Customer Feedback
              </p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-medium text-neutral-950">
                Reviews ({productReviews.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowReviewForm((v) => !v)}
              className="h-10 rounded-md border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-900 transition-colors hover:border-[#16423C] hover:text-[#16423C]"
            >
              {showReviewForm ? 'Cancel' : 'Write a Review'}
            </button>
          </div>

          {showReviewForm && (
            <form
              onSubmit={handleReviewSubmit}
              className="mt-6 max-w-2xl rounded-lg border border-neutral-200 bg-[#FAFAFA] p-5 space-y-4"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-neutral-700">Your Name</label>
                  <input
                    required
                    type="text"
                    value={revAuthor}
                    onChange={(e) => setRevAuthor(e.target.value)}
                    placeholder="e.g., Karim Hossain"
                    className="mt-1 h-10 w-full rounded-md border border-neutral-300 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700">City / Area</label>
                  <input
                    type="text"
                    value={revCity}
                    onChange={(e) => setRevCity(e.target.value)}
                    placeholder="e.g., Banani, Dhaka"
                    className="mt-1 h-10 w-full rounded-md border border-neutral-300 bg-white px-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700">Rating</label>
                <div className="mt-1 flex items-center gap-1">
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
                          star <= revRating ? 'fill-amber-500 text-amber-500' : 'text-neutral-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700">Review</label>
                <textarea
                  required
                  rows={3}
                  value={revComment}
                  onChange={(e) => setRevComment(e.target.value)}
                  placeholder="Share fabric feel, sizing fit, or delivery experience..."
                  className="mt-1 w-full rounded-md border border-neutral-300 bg-white p-3 text-sm"
                />
              </div>

              <button
                type="submit"
                className="h-10 rounded-md bg-[#16423C] px-5 text-sm font-medium text-white hover:bg-[#0F2F2B]"
              >
                Submit Review
              </button>
            </form>
          )}

          {productReviews.length === 0 ? (
            <p className="mt-6 text-sm text-neutral-500">
              No reviews yet for this piece. Be the first to share your thoughts.
            </p>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {productReviews.map((review) => (
                <article
                  key={review.id}
                  className="rounded-lg border border-neutral-200 bg-white p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`h-3.5 w-3.5 ${
                            i < review.rating ? 'fill-amber-500 text-amber-500' : 'text-neutral-200'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-xs text-neutral-400">
                      {new Date(review.createdAt).toLocaleDateString('en-GB', {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </span>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-neutral-700">{review.comment}</p>
                  <p className="mt-4 text-xs text-neutral-500">
                    <strong className="font-medium text-neutral-900">{review.author}</strong> ·{' '}
                    {review.city}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <section className="mt-16 border-t border-neutral-200 pt-12">
            <h2 className="font-display text-2xl sm:text-3xl font-medium text-neutral-950">
              You May Also Like
            </h2>
            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {relatedProducts.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onSelectProduct(rel)}
                  className="group flex flex-col text-left"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden rounded-lg bg-[#F5F5F3]">
                    {rel.images[0] && <ProductMedia image={rel.images[0]} product={rel} />}
                  </div>
                  <p className="mt-3 text-xs uppercase tracking-wider text-neutral-500">
                    {rel.category}
                  </p>
                  <p className="mt-1 text-base font-semibold text-neutral-950 group-hover:text-[#16423C]">
                    {rel.title}
                  </p>
                  <p className="mt-1 text-sm font-medium tabular-nums text-neutral-800">
                    {formatBDT(rel.price)}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Mobile Sticky Bottom Buy Bar (<= 15% viewport height) */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-neutral-200 bg-white/95 px-4 py-3 backdrop-blur-sm lg:hidden">
        <div className="min-w-0">
          <p className="truncate text-xs text-neutral-500">{combinedVariantLabel}</p>
          <p className="text-base font-semibold tabular-nums text-neutral-950">
            {formatBDT(product.price * quantity)}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleWhatsAppClick}
            aria-label="Order via WhatsApp"
            className="flex h-11 w-11 items-center justify-center rounded-md bg-[#15803D] text-white"
          >
            <MessageCircle className="h-5 w-5" />
          </a>
          <button
            type="button"
            disabled={maxStock <= 0}
            onClick={() =>
              onBuyCOD(product, selectedVariant?.id ?? '', quantity, selectedColor || undefined)
            }
            className="h-11 rounded-md bg-[#16423C] px-4 text-sm font-semibold text-white whitespace-nowrap"
          >
            Buy COD
          </button>
        </div>
      </div>

      {/* Lightbox Modal */}
      {lightboxOpen && activeImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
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
            className="relative max-h-[85vh] w-full max-w-4xl overflow-hidden rounded-lg bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="aspect-[4/3] w-full">
              <ProductMedia image={activeImage} product={product} priority />
            </div>
            <div className="flex items-center justify-between border-t border-neutral-200 bg-white px-4 py-3 text-sm">
              <span className="font-medium text-neutral-900">
                {activeIndex + 1} / {gallery.length} · {activeImage.label}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrev}
                  className="rounded border border-neutral-300 px-3 py-1 text-xs font-medium hover:bg-neutral-100"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  className="rounded border border-neutral-300 px-3 py-1 text-xs font-medium hover:bg-neutral-100"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
