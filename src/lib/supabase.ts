import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type {
  AboutContent,
  AboutSection,
  Coupon,
  HeroSlide,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  PaymentVerificationStatus,
  Product,
  ProductCategory,
  ProductColorOption,
  ProductImage,
  ProductSpec,
  ProductVariant,
  Review,
  StoreSettings,
} from '../types';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const supabasePublishableKey =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() || '';

export const PRODUCT_IMAGES_BUCKET = 'product-images';
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        // Keep Supabase Auth session tokens strictly in memory (not localStorage/sessionStorage).
        persistSession: false,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;

export function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function slugifyCategory(category: string): string {
  return category
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'general';
}

// ---------------------------------------------------------------------------
// Row <-> Domain Mappers
// ---------------------------------------------------------------------------

type ProductRow = {
  id: string;
  sku: string;
  title: string;
  subtitle: string;
  category: string;
  price: number | string;
  compare_at_price: number | string | null;
  stock: number;
  low_stock_threshold?: number | null;
  allow_backorders?: boolean | null;
  is_preorder?: boolean | null;
  origin: string;
  fabric: string;
  description: string;
  size_guide_note: string | null;
  care_instructions: string[] | null;
  highlights: string[] | null;
  specs: ProductSpec[] | null;
  variants: ProductVariant[] | null;
  color_options?: ProductColorOption[] | null;
  images: ProductImage[] | null;
  featured: boolean;
  tag: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
  seo_slug?: string | null;
  image_alt?: string | null;
  canonical_url?: string | null;
  is_indexable?: boolean | null;
  updated_at?: string | null;
  created_at: string;
};

type OrderRow = {
  id: string;
  customer_name: string;
  phone: string;
  division: string;
  district: string;
  address: string;
  delivery_zone: string;
  payment_method: string;
  trx_id: string | null;
  note: string | null;
  items: OrderItem[] | null;
  subtotal: number | string;
  discount: number | string;
  coupon_code: string | null;
  delivery_fee: number | string;
  total: number | string;
  status: string;
  is_preorder?: boolean | null;
  advance_required?: number | string | null;
  remaining_balance?: number | string | null;
  payment_verification_status?: string | null;
  payment_submitted_at?: string | null;
  payment_verified_at?: string | null;
  payment_admin_note?: string | null;
  stock_deducted?: boolean | null;
  stock_restored?: boolean | null;
  notification_status: { emailSent: boolean; whatsappSent: boolean } | null;
  courier_name?: string | null;
  tracking_code?: string | null;
  created_at: string;
};

type CouponRow = {
  id: string;
  code: string;
  type: 'percent' | 'fixed';
  value: number | string;
  min_subtotal: number | string;
  active: boolean;
  description: string;
};

type ReviewRow = {
  id: string;
  product_id: string;
  author: string;
  city: string;
  rating: number;
  comment: string;
  verified: boolean;
  created_at: string;
};

type StoreSettingsRow = {
  id: number;
  store_name: string;
  announcement_enabled: boolean;
  announcement_text: string;
  hero_eyebrow: string;
  hero_headline: string;
  hero_subheadline: string;
  hero_cta_label: string;
  hero_slide_interval_sec: number;
  hero_slides: HeroSlide[] | null;
  whatsapp_number: string;
  support_phone: string;
  support_email: string;
  showroom_address: string;
  dhaka_delivery_fee: number | string;
  outside_dhaka_delivery_fee: number | string;
  free_delivery_threshold: number | string;
  bkash_number: string;
  nagad_number: string;
  hidden_categories?: ProductCategory[] | null;
  seo_meta?: StoreSettings['seoMeta'] | null;
};

function rowToProduct(row: ProductRow): Product {
  return {
    id: row.id,
    sku: row.sku,
    title: row.title,
    subtitle: row.subtitle ?? '',
    category: row.category as ProductCategory,
    price: Number(row.price) || 0,
    compareAtPrice:
      row.compare_at_price != null ? Number(row.compare_at_price) : undefined,
    stock: Number(row.stock) || 0,
    lowStockThreshold:
      row.low_stock_threshold != null ? Number(row.low_stock_threshold) : 5,
    allowBackorders: Boolean(row.allow_backorders),
    isPreOrder: Boolean(row.is_preorder) || row.category === 'Pre-Order Products',
    origin: row.origin ?? '',
    fabric: row.fabric ?? '',
    description: row.description ?? '',
    sizeGuideNote: row.size_guide_note ?? undefined,
    careInstructions: Array.isArray(row.care_instructions) ? row.care_instructions : [],
    highlights: Array.isArray(row.highlights) ? row.highlights : [],
    specs: Array.isArray(row.specs) ? row.specs : [],
    variants: Array.isArray(row.variants) ? row.variants : [],
    colors: Array.isArray(row.color_options) ? row.color_options : [],
    images: Array.isArray(row.images)
      ? row.images.filter((img) => img.isSpecCard || isSafeImageUrl(img.url))
      : [],
    featured: Boolean(row.featured),
    tag: row.tag ?? undefined,
    seoTitle: row.seo_title ?? undefined,
    seoDescription: row.seo_description ?? undefined,
    seoSlug: row.seo_slug ?? undefined,
    imageAlt: row.image_alt ?? undefined,
    canonicalUrl: row.canonical_url ?? undefined,
    isIndexable: row.is_indexable === false ? false : true,
    updatedAt: row.updated_at ?? row.created_at,
    createdAt: row.created_at,
  };
}

function productToRow(product: Product): ProductRow {
  const isPreOrder = Boolean(product.isPreOrder) || product.category === 'Pre-Order Products';
  return {
    id: product.id,
    sku: product.sku,
    title: product.title,
    subtitle: product.subtitle,
    category: isPreOrder ? 'Pre-Order Products' : product.category,
    price: Number(product.price) || 0,
    compare_at_price:
      product.compareAtPrice != null ? Number(product.compareAtPrice) : null,
    stock: Math.max(0, Math.round(Number(product.stock) || 0)),
    low_stock_threshold: Math.max(0, Math.round(Number(product.lowStockThreshold ?? 5))),
    allow_backorders: Boolean(product.allowBackorders),
    is_preorder: isPreOrder,
    origin: product.origin,
    fabric: product.fabric,
    description: product.description,
    size_guide_note: product.sizeGuideNote ?? null,
    care_instructions: product.careInstructions ?? [],
    highlights: product.highlights ?? [],
    specs: product.specs ?? [],
    variants: product.variants ?? [],
    color_options: product.colors ?? [],
    images: (product.images ?? []).filter(
      (img) => img.isSpecCard || !img.url.trim() || isSafeImageUrl(img.url)
    ),
    featured: Boolean(product.featured),
    tag: product.tag ?? null,
    seo_title: product.seoTitle?.trim() || null,
    seo_description: product.seoDescription?.trim() || null,
    seo_slug: product.seoSlug?.trim() || null,
    image_alt: product.imageAlt?.trim() || null,
    canonical_url: product.canonicalUrl?.trim() || null,
    is_indexable: product.isIndexable === false ? false : true,
    updated_at: product.updatedAt || new Date().toISOString(),
    created_at: product.createdAt || new Date().toISOString(),
  };
}

function rowToOrder(row: OrderRow): Order {
  return {
    id: row.id,
    customerName: row.customer_name,
    phone: row.phone,
    division: row.division,
    district: row.district,
    address: row.address,
    deliveryZone:
      row.delivery_zone === 'Inside Dhaka' ? 'Inside Dhaka' : 'Outside Dhaka',
    paymentMethod: row.payment_method as PaymentMethod,
    trxId: row.trx_id ?? undefined,
    note: row.note ?? undefined,
    items: Array.isArray(row.items) ? row.items : [],
    subtotal: Number(row.subtotal) || 0,
    discount: Number(row.discount) || 0,
    couponCode: row.coupon_code ?? undefined,
    deliveryFee: Number(row.delivery_fee) || 0,
    total: Number(row.total) || 0,
    status: row.status as OrderStatus,
    isPreOrder: Boolean(row.is_preorder),
    advanceRequired: row.advance_required != null ? Number(row.advance_required) : 0,
    remainingBalance: row.remaining_balance != null ? Number(row.remaining_balance) : 0,
    paymentVerificationStatus:
      (row.payment_verification_status as PaymentVerificationStatus) || 'not_required',
    paymentSubmittedAt: row.payment_submitted_at ?? undefined,
    paymentVerifiedAt: row.payment_verified_at ?? undefined,
    paymentAdminNote: row.payment_admin_note ?? undefined,
    stockDeducted: Boolean(row.stock_deducted),
    stockRestored: Boolean(row.stock_restored),
    notificationStatus: row.notification_status ?? undefined,
    courierName: row.courier_name ?? undefined,
    trackingCode: row.tracking_code ?? undefined,
    createdAt: row.created_at,
  };
}

function orderToRow(order: Order): OrderRow {
  return {
    id: order.id,
    customer_name: order.customerName,
    phone: order.phone,
    division: order.division,
    district: order.district,
    address: order.address,
    delivery_zone: order.deliveryZone,
    payment_method: order.paymentMethod,
    trx_id: order.trxId ?? null,
    note: order.note ?? null,
    items: order.items ?? [],
    subtotal: Number(order.subtotal) || 0,
    discount: Number(order.discount) || 0,
    coupon_code: order.couponCode ?? null,
    delivery_fee: Number(order.deliveryFee) || 0,
    total: Number(order.total) || 0,
    status: order.status,
    is_preorder: Boolean(order.isPreOrder),
    advance_required: Math.max(0, Number(order.advanceRequired) || 0),
    remaining_balance: Math.max(0, Number(order.remainingBalance) || 0),
    payment_verification_status: order.paymentVerificationStatus ?? 'not_required',
    payment_submitted_at: order.paymentSubmittedAt ?? null,
    payment_verified_at: order.paymentVerifiedAt ?? null,
    payment_admin_note: order.paymentAdminNote ?? null,
    stock_deducted: Boolean(order.stockDeducted),
    stock_restored: Boolean(order.stockRestored),
    notification_status: order.notificationStatus ?? null,
    courier_name: order.courierName ?? null,
    tracking_code: order.trackingCode ?? null,
    created_at: order.createdAt || new Date().toISOString(),
  };
}

function rowToCoupon(row: CouponRow): Coupon {
  return {
    id: row.id,
    code: row.code,
    type: row.type,
    value: Number(row.value) || 0,
    minSubtotal: Number(row.min_subtotal) || 0,
    active: Boolean(row.active),
    description: row.description ?? '',
  };
}

function couponToRow(coupon: Coupon): CouponRow {
  return {
    id: coupon.id,
    code: coupon.code.toUpperCase(),
    type: coupon.type,
    value: Number(coupon.value) || 0,
    min_subtotal: Number(coupon.minSubtotal) || 0,
    active: Boolean(coupon.active),
    description: coupon.description ?? '',
  };
}

function rowToReview(row: ReviewRow): Review {
  return {
    id: row.id,
    productId: row.product_id,
    author: row.author,
    city: row.city ?? '',
    rating: Number(row.rating) || 5,
    comment: row.comment,
    verified: Boolean(row.verified),
    createdAt: row.created_at,
  };
}

function mergeSettingsRow(
  row: StoreSettingsRow,
  fallback: StoreSettings
): StoreSettings {
  return {
    ...fallback,
    storeName: row.store_name || fallback.storeName,
    announcementEnabled: row.announcement_enabled,
    announcementText: row.announcement_text || fallback.announcementText,
    heroEyebrow: row.hero_eyebrow || fallback.heroEyebrow,
    heroHeadline: row.hero_headline || fallback.heroHeadline,
    heroSubheadline: row.hero_subheadline || fallback.heroSubheadline,
    heroCtaLabel: row.hero_cta_label || fallback.heroCtaLabel,
    heroSlideIntervalSec: Number(row.hero_slide_interval_sec) || fallback.heroSlideIntervalSec,
    heroSlides:
      Array.isArray(row.hero_slides) && row.hero_slides.length > 0
        ? row.hero_slides.filter((s) => !s.image || isSafeImageUrl(s.image))
        : fallback.heroSlides,
    whatsappNumber: row.whatsapp_number || fallback.whatsappNumber,
    supportPhone: row.support_phone || fallback.supportPhone,
    supportEmail: row.support_email || fallback.supportEmail,
    showroomAddress: row.showroom_address || fallback.showroomAddress,
    dhakaDeliveryFee:
      row.dhaka_delivery_fee != null && Number.isFinite(Number(row.dhaka_delivery_fee))
        ? Number(row.dhaka_delivery_fee)
        : fallback.dhakaDeliveryFee,
    outsideDhakaDeliveryFee:
      row.outside_dhaka_delivery_fee != null &&
      Number.isFinite(Number(row.outside_dhaka_delivery_fee))
        ? Number(row.outside_dhaka_delivery_fee)
        : fallback.outsideDhakaDeliveryFee,
    freeDeliveryThreshold:
      row.free_delivery_threshold != null &&
      Number.isFinite(Number(row.free_delivery_threshold))
        ? Number(row.free_delivery_threshold)
        : fallback.freeDeliveryThreshold,
    bkashNumber: row.bkash_number ?? fallback.bkashNumber,
    nagadNumber: row.nagad_number ?? fallback.nagadNumber,
    hiddenCategories: Array.isArray(row.hidden_categories)
      ? row.hidden_categories
      : fallback.hiddenCategories ?? [],
    seoMeta: row.seo_meta && typeof row.seo_meta === 'object' ? row.seo_meta : fallback.seoMeta,
  };
}

// ---------------------------------------------------------------------------
// Connection / Auth Helpers
// ---------------------------------------------------------------------------

export type SupabaseStatus = 'unconfigured' | 'needs_schema' | 'connected';

export async function checkSupabaseSchemaStatus(): Promise<SupabaseStatus> {
  if (!supabase) return 'unconfigured';
  const { error } = await supabase.from('products').select('id').limit(1);
  if (error) {
    if (error.code === 'PGRST205' || error.code === '42P01') {
      return 'needs_schema';
    }
    // RLS or transient network error still means table exists
    return 'needs_schema';
  }
  return 'connected';
}

export async function signInAdminWithSupabase(
  email: string,
  password: string
): Promise<{ user: User | null; isAdmin: boolean; error: string | null }> {
  if (!supabase) {
    return { user: null, isAdmin: false, error: 'Supabase is not configured.' };
  }
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error || !data.user) {
    return {
      user: null,
      isAdmin: false,
      error: error?.message || 'Sign-in failed. Check your email and password.',
    };
  }
  const { data: adminCheck } = await supabase.rpc('is_admin');
  if (!adminCheck) {
    await supabase.auth.signOut();
    return {
      user: null,
      isAdmin: false,
      error: 'This account is not authorized as a store admin.',
    };
  }
  return { user: data.user, isAdmin: true, error: null };
}

export async function signOutAdminFromSupabase(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

// ---------------------------------------------------------------------------
// Public & Admin Data Operations
// ---------------------------------------------------------------------------

export async function fetchStorefrontFromSupabase(fallbackSettings: StoreSettings): Promise<{
  status: SupabaseStatus;
  products: Product[] | null;
  coupons: Coupon[] | null;
  reviews: Review[] | null;
  settings: StoreSettings | null;
}> {
  if (!supabase) {
    return {
      status: 'unconfigured',
      products: null,
      coupons: null,
      reviews: null,
      settings: null,
    };
  }

  const [prodRes, coupRes, revRes, setRes] = await Promise.all([
    supabase.from('products').select('*').order('created_at', { ascending: false }),
    supabase.from('coupons').select('*').eq('active', true),
    supabase.from('reviews').select('*').order('created_at', { ascending: false }),
    supabase.from('store_settings').select('*').eq('id', 1).maybeSingle(),
  ]);

  if (prodRes.error) {
    return {
      status: 'needs_schema',
      products: null,
      coupons: null,
      reviews: null,
      settings: null,
    };
  }

  return {
    status: 'connected',
    products: (prodRes.data as ProductRow[]).map(rowToProduct),
    coupons: coupRes.error ? null : (coupRes.data as CouponRow[]).map(rowToCoupon),
    reviews: revRes.error ? null : (revRes.data as ReviewRow[]).map(rowToReview),
    settings:
      setRes.error || !setRes.data
        ? null
        : mergeSettingsRow(setRes.data as StoreSettingsRow, fallbackSettings),
  };
}

export async function fetchAdminOrdersAndCoupons(): Promise<{
  orders: Order[] | null;
  coupons: Coupon[] | null;
}> {
  if (!supabase) return { orders: null, coupons: null };
  const [ordRes, coupRes] = await Promise.all([
    supabase.from('orders').select('*').order('created_at', { ascending: false }),
    supabase.from('coupons').select('*').order('code', { ascending: true }),
  ]);
  return {
    orders: ordRes.error ? null : (ordRes.data as OrderRow[]).map(rowToOrder),
    coupons: coupRes.error ? null : (coupRes.data as CouponRow[]).map(rowToCoupon),
  };
}

function stripSeoProductCols(row: ProductRow) {
  const {
    seo_title: _1,
    seo_description: _2,
    seo_slug: _3,
    image_alt: _4,
    canonical_url: _5,
    is_indexable: _6,
    updated_at: _7,
    ...rest
  } = row;
  void _1; void _2; void _3; void _4; void _5; void _6; void _7;
  return rest;
}

export async function upsertProductInSupabase(
  product: Product
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  const row = productToRow(product);
  const { error } = await supabase.from('products').upsert(row);
  if (error && /(seo_title|seo_description|seo_slug|image_alt|canonical_url|is_indexable|updated_at)/i.test(error.message)) {
    const retry = await supabase.from('products').upsert(stripSeoProductCols(row));
    return retry.error
      ? { ok: false, error: retry.error.message }
      : {
          ok: true,
          error:
            'Saved product. Run supabase/migrations/002_seo_engine.sql in Supabase to persist SEO fields permanently.',
        };
  }
  if (error && /color_options/i.test(error.message)) {
    const { color_options: _omit, ...fallbackRow } = stripSeoProductCols(row);
    void _omit;
    const retry = await supabase.from('products').upsert(fallbackRow);
    return retry.error
      ? { ok: false, error: retry.error.message }
      : {
          ok: true,
          error:
            'Run the color_options ALTER TABLE SQL once in Supabase so color options save permanently.',
        };
  }
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function bulkUpsertProductsInSupabase(
  products: Product[]
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  if (products.length === 0) return { ok: true };
  const rows = products.map(productToRow);
  const { error } = await supabase.from('products').upsert(rows);
  if (error && /(seo_title|seo_description|seo_slug|image_alt|canonical_url|is_indexable|updated_at)/i.test(error.message)) {
    const retry = await supabase.from('products').upsert(rows.map(stripSeoProductCols));
    return retry.error
      ? { ok: false, error: retry.error.message }
      : {
          ok: true,
          error:
            'Imported products. Run supabase/migrations/002_seo_engine.sql in Supabase to persist SEO fields.',
        };
  }
  if (error && /color_options/i.test(error.message)) {
    const fallbackRows = rows.map((r) => {
      const { color_options: _omit, ...rest } = stripSeoProductCols(r);
      void _omit;
      return rest;
    });
    const retry = await supabase.from('products').upsert(fallbackRows);
    return retry.error
      ? { ok: false, error: retry.error.message }
      : {
          ok: true,
          error:
            'Run the color_options ALTER TABLE SQL once in Supabase so color options save permanently.',
        };
  }
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function deleteProductInSupabase(
  productId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  const { error } = await supabase.from('products').delete().eq('id', productId);
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function insertOrderInSupabase(
  order: Order
): Promise<{ ok: boolean; error?: string; stockDeducted?: boolean }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  const safeStatus: OrderStatus =
    order.isPreOrder &&
    (order.status === 'Pre-Order Pending Payment' || order.status === 'Pre-Order Payment Submitted')
      ? order.status
      : 'Pending';
  const row = orderToRow({ ...order, status: safeStatus });

  // Try atomic server-side order + stock deduction RPC first
  const rpcRes = await supabase.rpc('place_order_atomic', { p_order: row });
  if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
    const result = rpcRes.data as { ok?: boolean; error?: string; stock_deducted?: boolean };
    if (result.ok) {
      return { ok: true, stockDeducted: Boolean(result.stock_deducted) };
    }
    return { ok: false, error: result.error || 'Could not place order.' };
  }

  // Fallback for databases where migration 001 has not been run yet
  const {
    is_preorder: _ip,
    advance_required: _ar,
    remaining_balance: _rb,
    payment_verification_status: _pvs,
    payment_submitted_at: _psa,
    payment_verified_at: _pva,
    payment_admin_note: _pan,
    stock_deducted: _sd,
    stock_restored: _sr,
    ...legacyRow
  } = row;
  void _ip; void _ar; void _rb; void _pvs; void _psa; void _pva; void _pan; void _sd; void _sr;

  const { error } = await supabase.from('orders').insert(row);
  if (error) {
    const retry = await supabase.from('orders').insert({
      ...legacyRow,
      status: 'Pending',
    });
    if (retry.error && /(courier_name|tracking_code)/i.test(retry.error.message)) {
      const { courier_name: _c, tracking_code: _t, ...minimalRow } = legacyRow;
      void _c; void _t;
      const retry2 = await supabase.from('orders').insert({ ...minimalRow, status: 'Pending' });
      return retry2.error ? { ok: false, error: retry2.error.message } : { ok: true };
    }
    return retry.error ? { ok: false, error: retry.error.message } : { ok: true };
  }
  return { ok: true };
}

export async function updateOrderStatusInSupabase(
  orderId: string,
  status: OrderStatus
): Promise<{ ok: boolean; error?: string; stockRestored?: boolean }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  const rpcRes = await supabase.rpc('admin_update_order_status', {
    p_order_id: orderId,
    p_status: status,
  });
  if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
    const result = rpcRes.data as { ok?: boolean; error?: string; stock_restored?: boolean };
    return result.ok
      ? { ok: true, stockRestored: Boolean(result.stock_restored) }
      : { ok: false, error: result.error || 'Could not update status.' };
  }
  const { error } = await supabase
    .from('orders')
    .update({ status })
    .eq('id', orderId);
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function submitBkashTrxIdInSupabase(
  orderId: string,
  phone: string,
  trxId: string
): Promise<{
  ok: boolean;
  error?: string;
  trxId?: string;
  paymentVerificationStatus?: PaymentVerificationStatus;
  paymentSubmittedAt?: string;
}> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
  const { data, error } = await supabase.rpc('submit_bkash_trx_id', {
    p_order_id: orderId.trim(),
    p_phone: phone.trim(),
    p_trx_id: trxId.trim(),
  });
  if (error) {
    return {
      ok: false,
      error: 'Run migration 001_feature_update.sql in Supabase to enable online TrxID submission.',
    };
  }
  const res = (data || {}) as {
    ok?: boolean;
    error?: string;
    trx_id?: string;
    payment_verification_status?: PaymentVerificationStatus;
    payment_submitted_at?: string;
  };
  return res.ok
    ? {
        ok: true,
        trxId: res.trx_id,
        paymentVerificationStatus: res.payment_verification_status,
        paymentSubmittedAt: res.payment_submitted_at,
      }
    : { ok: false, error: res.error || 'Submission failed.' };
}

export async function adminVerifyOrderPaymentInSupabase(
  orderId: string,
  action: 'verify' | 'reject' | 'info_requested',
  note?: string
): Promise<{
  ok: boolean;
  error?: string;
  paymentVerificationStatus?: PaymentVerificationStatus;
  status?: OrderStatus;
}> {
  if (!supabase) return { ok: false, error: 'Supabase not configured.' };
  const { data, error } = await supabase.rpc('admin_verify_order_payment', {
    p_order_id: orderId,
    p_action: action,
    p_note: note?.trim() || null,
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  const res = (data || {}) as {
    ok?: boolean;
    error?: string;
    payment_verification_status?: PaymentVerificationStatus;
    status?: OrderStatus;
  };
  return res.ok
    ? {
        ok: true,
        paymentVerificationStatus: res.payment_verification_status,
        status: res.status,
      }
    : { ok: false, error: res.error || 'Verification failed.' };
}

export async function getOrderReceiptInSupabase(
  orderId: string,
  phone: string
): Promise<{
  ok: boolean;
  error?: string;
  trxId?: string;
  paymentVerificationStatus?: PaymentVerificationStatus;
  paymentSubmittedAt?: string;
  paymentAdminNote?: string;
}> {
  if (!supabase) return { ok: false, error: 'Supabase not configured.' };
  const { data, error } = await supabase.rpc('get_order_receipt', {
    p_order_id: orderId.trim(),
    p_phone: phone.trim(),
  });
  if (error) return { ok: false, error: error.message };
  const res = (data || {}) as {
    ok?: boolean;
    error?: string;
    trx_id?: string | null;
    payment_verification_status?: PaymentVerificationStatus;
    payment_submitted_at?: string | null;
    payment_admin_note?: string | null;
  };
  return res.ok
    ? {
        ok: true,
        trxId: res.trx_id ?? undefined,
        paymentVerificationStatus: res.payment_verification_status,
        paymentSubmittedAt: res.payment_submitted_at ?? undefined,
        paymentAdminNote: res.payment_admin_note ?? undefined,
      }
    : { ok: false, error: res.error || 'Unable to verify order.' };
}

export async function updateOrderCourierInSupabase(
  orderId: string,
  courierName: string,
  trackingCode: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  const { error } = await supabase
    .from('orders')
    .update({
      courier_name: courierName.trim() || null,
      tracking_code: trackingCode.trim() || null,
    })
    .eq('id', orderId);
  if (error && /(courier_name|tracking_code)/i.test(error.message)) {
    return {
      ok: true,
      error:
        'Saved locally. Run the courier tracking ALTER TABLE SQL once in Supabase so tracking syncs to customers.',
    };
  }
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function deleteOrderInSupabase(
  orderId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  const { error } = await supabase.from('orders').delete().eq('id', orderId);
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function upsertCouponInSupabase(
  coupon: Coupon
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  const { error } = await supabase.from('coupons').upsert(couponToRow(coupon));
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function deleteCouponInSupabase(
  couponId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  const { error } = await supabase.from('coupons').delete().eq('id', couponId);
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function insertReviewInSupabase(
  review: Review
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  const { error } = await supabase.from('reviews').insert({
    id: review.id,
    product_id: review.productId,
    author: review.author,
    city: review.city,
    rating: review.rating,
    comment: review.comment,
    verified: review.verified,
    created_at: review.createdAt,
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function saveSettingsInSupabase(
  settings: StoreSettings
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };
  const basePayload = {
    id: 1,
    store_name: settings.storeName,
    announcement_enabled: settings.announcementEnabled,
    announcement_text: settings.announcementText,
    hero_eyebrow: settings.heroEyebrow,
    hero_headline: settings.heroHeadline,
    hero_subheadline: settings.heroSubheadline,
    hero_cta_label: settings.heroCtaLabel,
    hero_slide_interval_sec: settings.heroSlideIntervalSec,
    hero_slides: settings.heroSlides,
    whatsapp_number: settings.whatsappNumber,
    support_phone: settings.supportPhone,
    support_email: settings.supportEmail,
    showroom_address: settings.showroomAddress,
    dhaka_delivery_fee: settings.dhakaDeliveryFee,
    outside_dhaka_delivery_fee: settings.outsideDhakaDeliveryFee,
    free_delivery_threshold: settings.freeDeliveryThreshold,
    bkash_number: settings.bkashNumber,
    nagad_number: settings.nagadNumber,
    updated_at: new Date().toISOString(),
  };
  const withHidden = {
    ...basePayload,
    hidden_categories: settings.hiddenCategories ?? [],
  };
  const { error } = await supabase.from('store_settings').upsert({
    ...withHidden,
    seo_meta: settings.seoMeta ?? {},
  });
  if (error && /seo_meta/i.test(error.message)) {
    const retry = await supabase.from('store_settings').upsert(withHidden);
    return retry.error
      ? { ok: false, error: retry.error.message }
      : {
          ok: true,
          error:
            'Settings saved. Run supabase/migrations/002_seo_engine.sql in Supabase to persist SEO settings across devices.',
        };
  }
  if (error && /hidden_categories/i.test(error.message)) {
    const retry = await supabase.from('store_settings').upsert(basePayload);
    return retry.error
      ? { ok: false, error: retry.error.message }
      : { ok: true, error: 'Run the hidden_categories ALTER TABLE SQL once in Supabase so category toggles sync across devices.' };
  }
  return error ? { ok: false, error: error.message } : { ok: true };
}

export interface TrackedOrderSummary {
  id: string;
  status: OrderStatus;
  deliveryZone: string;
  division: string;
  district: string;
  paymentMethod: PaymentMethod;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  deliveryFee: number;
  total: number;
  courierName?: string;
  trackingCode?: string;
  isPreOrder?: boolean;
  advanceRequired?: number;
  remainingBalance?: number;
  paymentVerificationStatus?: PaymentVerificationStatus;
  paymentSubmittedAt?: string;
  paymentAdminNote?: string;
  trxIdMasked?: string;
  createdAt: string;
  customerFirstName: string;
}

export async function trackOrderInSupabase(
  query: string
): Promise<TrackedOrderSummary[]> {
  if (!supabase || query.trim().length < 4) return [];
  const { data, error } = await supabase.rpc('track_order', {
    p_query: query.trim(),
  });
  if (error || !Array.isArray(data)) return [];
  return data.map((row: Record<string, unknown>) => ({
    id: String(row.id || ''),
    status: (row.status as OrderStatus) || 'Pending',
    deliveryZone: String(row.delivery_zone || ''),
    division: String(row.division || ''),
    district: String(row.district || ''),
    paymentMethod: (row.payment_method as PaymentMethod) || 'Cash on Delivery',
    items: Array.isArray(row.items) ? (row.items as OrderItem[]) : [],
    subtotal: Number(row.subtotal) || 0,
    discount: Number(row.discount) || 0,
    deliveryFee: Number(row.delivery_fee) || 0,
    total: Number(row.total) || 0,
    courierName: row.courier_name ? String(row.courier_name) : undefined,
    trackingCode: row.tracking_code ? String(row.tracking_code) : undefined,
    isPreOrder: Boolean(row.is_preorder),
    advanceRequired: row.advance_required != null ? Number(row.advance_required) : 0,
    remainingBalance: row.remaining_balance != null ? Number(row.remaining_balance) : 0,
    paymentVerificationStatus:
      (row.payment_verification_status as PaymentVerificationStatus) || 'not_required',
    paymentSubmittedAt: row.payment_submitted_at ? String(row.payment_submitted_at) : undefined,
    paymentAdminNote: row.payment_admin_note ? String(row.payment_admin_note) : undefined,
    trxIdMasked: row.trx_id_masked ? String(row.trx_id_masked) : undefined,
    createdAt: String(row.created_at || ''),
    customerFirstName: String(row.customer_first_name || 'Customer'),
  }));
}

// ---------------------------------------------------------------------------
// Dynamic About Us CMS (Supabase table: about_content)
// ---------------------------------------------------------------------------

export async function fetchAboutContentFromSupabase(): Promise<AboutContent | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('about_content')
    .select('*')
    .eq('id', 1)
    .maybeSingle();
  if (error || !data) return null;
  return {
    published: Boolean(data.published),
    headline: String(data.headline || ''),
    subheadline: String(data.subheadline || ''),
    sections: Array.isArray(data.sections)
      ? (data.sections as AboutSection[]).map((s) => ({
          ...s,
          imageUrl: s.imageUrl && isSafeImageUrl(s.imageUrl) ? s.imageUrl : undefined,
        }))
      : [],
    updatedAt: data.updated_at ? String(data.updated_at) : undefined,
  };
}

export async function saveAboutContentInSupabase(
  content: AboutContent
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured.' };
  const safeSections = (content.sections ?? []).map((s) => ({
    ...s,
    imageUrl: s.imageUrl && isSafeImageUrl(s.imageUrl) ? s.imageUrl : undefined,
  }));
  const { error } = await supabase.from('about_content').upsert({
    id: 1,
    published: Boolean(content.published),
    headline: content.headline.trim(),
    subheadline: content.subheadline.trim(),
    sections: safeSections,
    updated_at: new Date().toISOString(),
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

// ---------------------------------------------------------------------------
// Storage Upload (Product Images & Hero Banners)
// ---------------------------------------------------------------------------

export async function uploadImageToSupabase(
  file: File,
  folderPath: string
): Promise<{ url: string | null; error: string | null }> {
  if (!supabase) {
    return { url: null, error: 'Supabase is not configured.' };
  }
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return { url: null, error: 'Only JPG, PNG, WebP, or GIF images are allowed.' };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { url: null, error: 'Image must be 5 MB or smaller.' };
  }

  const extMatch = file.name.toLowerCase().match(/\.(jpe?g|png|webp|gif)$/);
  const ext = extMatch ? extMatch[1] : file.type.split('/')[1] || 'jpg';
  const baseName = file.name
    .replace(/\.[^/.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'image';
  const cleanFolder = folderPath
    .split('/')
    .map((segment) => slugifyCategory(segment))
    .filter(Boolean)
    .join('/');
  const path = `${cleanFolder}/${Date.now()}-${baseName}.${ext}`;

  const { error } = await supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .upload(path, file, {
      contentType: file.type,
      cacheControl: '3600',
      upsert: false,
    });

  if (error) {
    return { url: null, error: error.message };
  }

  const { data } = supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .getPublicUrl(path);

  return { url: data.publicUrl, error: null };
}
