import type { CartItem, Order, Product } from '../types';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const ENV_GA4_ID = (import.meta.env.VITE_GA4_MEASUREMENT_ID as string | undefined)?.trim() || '';
const SENT_PURCHASES_KEY = 'eris_ga4_purchases_v1';

let activeMeasurementId = '';

function isValidMeasurementId(id: string): boolean {
  return /^G-[A-Z0-9]{6,14}$/i.test(id.trim());
}

export function initGA4(overrideMeasurementId?: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const candidate = (overrideMeasurementId?.trim() || ENV_GA4_ID).trim();
  if (!isValidMeasurementId(candidate)) return;
  if (activeMeasurementId === candidate) return;

  activeMeasurementId = candidate;
  window.dataLayer = window.dataLayer || [];
  if (!window.gtag) {
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer?.push(arguments);
    };
  }

  const existingScript = document.querySelector(`script[data-eris-ga4="${candidate}"]`);
  if (!existingScript) {
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(candidate)}`;
    script.setAttribute('data-eris-ga4', candidate);
    document.head.appendChild(script);
  }

  window.gtag('js', new Date());
  window.gtag('config', candidate, { send_page_view: false });
}

function sendGtagEvent(name: string, params: Record<string, unknown>): void {
  if (typeof window === 'undefined' || !activeMeasurementId || !window.gtag) return;
  window.gtag('event', name, params);
}

export function trackGA4PageView(pagePath: string, pageTitle: string): void {
  sendGtagEvent('page_view', {
    page_path: pagePath,
    page_title: pageTitle,
    page_location: typeof window !== 'undefined' ? window.location.href : pagePath,
  });
}

function mapProductToGaItem(product: Product, quantity = 1) {
  return {
    item_id: product.sku || product.id,
    item_name: product.title,
    item_category: product.category,
    price: Number(product.price) || 0,
    quantity: Math.max(1, quantity),
  };
}

function mapCartItemToGaItem(item: CartItem) {
  return {
    item_id: item.sku || item.productId,
    item_name: item.title,
    item_variant: item.variantLabel,
    price: Number(item.price) || 0,
    quantity: Math.max(1, item.quantity),
  };
}

export function trackGA4ViewItem(product: Product): void {
  sendGtagEvent('view_item', {
    currency: 'BDT',
    value: Number(product.price) || 0,
    items: [mapProductToGaItem(product)],
  });
}

export function trackGA4ViewItemList(listName: string, products: Product[]): void {
  if (products.length === 0) return;
  sendGtagEvent('view_item_list', {
    item_list_name: listName,
    items: products.slice(0, 20).map((p, idx) => ({ ...mapProductToGaItem(p), index: idx })),
  });
}

export function trackGA4SelectItem(listName: string, product: Product): void {
  sendGtagEvent('select_item', {
    item_list_name: listName,
    items: [mapProductToGaItem(product)],
  });
}

export function trackGA4AddToCart(item: CartItem): void {
  const qty = Math.max(1, item.quantity);
  const price = Number(item.price) || 0;
  sendGtagEvent('add_to_cart', {
    currency: 'BDT',
    value: price * qty,
    items: [mapCartItemToGaItem(item)],
  });
}

export function trackGA4RemoveFromCart(item: CartItem): void {
  const qty = Math.max(1, item.quantity);
  const price = Number(item.price) || 0;
  sendGtagEvent('remove_from_cart', {
    currency: 'BDT',
    value: price * qty,
    items: [mapCartItemToGaItem(item)],
  });
}

export function trackGA4BeginCheckout(items: CartItem[], value: number): void {
  if (items.length === 0) return;
  sendGtagEvent('begin_checkout', {
    currency: 'BDT',
    value: Math.max(0, Number(value) || 0),
    items: items.map(mapCartItemToGaItem),
  });
}

export function trackGA4Purchase(order: Order): void {
  if (typeof window === 'undefined' || !order.id) return;
  try {
    const raw = window.sessionStorage.getItem(SENT_PURCHASES_KEY);
    const sent = raw ? (JSON.parse(raw) as string[]) : [];
    if (sent.includes(order.id)) return;
    sent.push(order.id);
    window.sessionStorage.setItem(SENT_PURCHASES_KEY, JSON.stringify(sent.slice(-50)));
  } catch {
    // Continue gracefully if sessionStorage is restricted
  }

  sendGtagEvent('purchase', {
    transaction_id: order.id,
    currency: 'BDT',
    value: Math.max(0, Number(order.total) || 0),
    shipping: Math.max(0, Number(order.deliveryFee) || 0),
    coupon: order.couponCode || undefined,
    items: order.items.map((item) => ({
      item_id: item.sku || item.productId,
      item_name: item.title,
      item_variant: item.variantLabel,
      price: Number(item.price) || 0,
      quantity: Math.max(1, item.quantity),
    })),
  });
}
