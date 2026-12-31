import type { CartItem, Order, Product } from '../types';

declare global {
  interface Window {
    fbq?: ((...args: unknown[]) => void) & {
      callMethod?: (...args: unknown[]) => void;
      queue?: unknown[];
      loaded?: boolean;
      version?: string;
      push?: (...args: unknown[]) => void;
    };
    _fbq?: Window['fbq'];
  }
}

export type MetaEventName =
  | 'PageView'
  | 'ViewContent'
  | 'Search'
  | 'AddToCart'
  | 'InitiateCheckout'
  | 'Purchase'
  | 'Contact';

interface MetaUserData {
  name?: string;
  phone?: string;
  city?: string;
  state?: string;
  country?: string;
  fbp?: string;
  fbc?: string;
}

interface MetaEventContent {
  id: string;
  quantity: number;
  item_price?: number;
}

interface MetaCustomData {
  currency?: string;
  value?: number;
  content_type?: string;
  content_ids?: string[];
  content_name?: string;
  content_category?: string;
  contents?: MetaEventContent[];
  num_items?: number;
  search_string?: string;
  order_id?: string;
}

const RAW_PIXEL_ID = (import.meta.env.VITE_META_PIXEL_ID as string | undefined)?.trim() || '';
const META_PIXEL_ID = /^\d{6,24}$/.test(RAW_PIXEL_ID) ? RAW_PIXEL_ID : '';

let initialized = false;

export function isMetaPixelConfigured(): boolean {
  return Boolean(META_PIXEL_ID);
}

function readCookie(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : undefined;
}

function createEventId(eventName: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Math.random().toString(36).slice(2)}-${Date.now()}`;
  return `${eventName.toLowerCase()}_${Date.now()}_${randomPart}`;
}

export function initMetaPixel(): void {
  if (initialized || !META_PIXEL_ID || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  initialized = true;

  if (!window.fbq) {
    const fbqFn: NonNullable<Window['fbq']> = function () {
      // eslint-disable-next-line prefer-rest-params
      const args = arguments;
      if (fbqFn.callMethod) {
        fbqFn.callMethod.apply(fbqFn, args as unknown as unknown[]);
      } else {
        fbqFn.queue?.push(args);
      }
    };
    fbqFn.queue = [];
    fbqFn.loaded = true;
    fbqFn.version = '2.0';
    fbqFn.push = fbqFn;
    window.fbq = fbqFn;
    window._fbq = fbqFn;

    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    const firstScript = document.getElementsByTagName('script')[0];
    if (firstScript?.parentNode) {
      firstScript.parentNode.insertBefore(script, firstScript);
    } else {
      document.head.appendChild(script);
    }
  }

  window.fbq?.('init', META_PIXEL_ID);
}

function sendToServerCAPI(params: {
  eventName: MetaEventName;
  eventId: string;
  eventSourceUrl: string;
  customData?: MetaCustomData;
  userData?: MetaUserData;
}): void {
  if (typeof window === 'undefined') return;
  const fbp = params.userData?.fbp ?? readCookie('_fbp');
  const fbc = params.userData?.fbc ?? readCookie('_fbc');

  void fetch('/api/meta-capi', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    keepalive: true,
    body: JSON.stringify({
      eventName: params.eventName,
      eventId: params.eventId,
      eventSourceUrl: params.eventSourceUrl,
      customData: params.customData,
      userData: {
        ...params.userData,
        ...(fbp ? { fbp } : {}),
        ...(fbc ? { fbc } : {}),
      },
    }),
  }).catch(() => {
    // Keep storefront UX uninterrupted when CAPI endpoint is unavailable (e.g. static hosting)
  });
}

function emitMetaEvent(
  eventName: MetaEventName,
  customData?: MetaCustomData,
  userData?: MetaUserData,
  eventSourceUrl?: string
): void {
  if (typeof window === 'undefined') return;
  const eventId = createEventId(eventName);
  const url = eventSourceUrl || window.location.href;

  if (META_PIXEL_ID) {
    initMetaPixel();
    if (customData) {
      window.fbq?.('track', eventName, customData, { eventID: eventId });
    } else {
      window.fbq?.('track', eventName, {}, { eventID: eventId });
    }
  }

  sendToServerCAPI({
    eventName,
    eventId,
    eventSourceUrl: url,
    customData,
    userData,
  });
}

export function trackMetaPageView(pageUrl?: string): void {
  emitMetaEvent('PageView', undefined, undefined, pageUrl);
}

export function trackMetaViewContent(product: Product): void {
  emitMetaEvent('ViewContent', {
    currency: 'BDT',
    value: Number(product.price) || 0,
    content_type: 'product',
    content_ids: [product.sku || product.id],
    content_name: product.title,
    content_category: product.category,
    contents: [
      {
        id: product.sku || product.id,
        quantity: 1,
        item_price: Number(product.price) || 0,
      },
    ],
  });
}

export function trackMetaSearch(query: string): void {
  const trimmed = query.trim();
  if (!trimmed) return;
  emitMetaEvent('Search', { search_string: trimmed.slice(0, 120) });
}

export function trackMetaAddToCart(item: CartItem): void {
  const qty = Math.max(1, Number(item.quantity) || 1);
  const price = Number(item.price) || 0;
  emitMetaEvent('AddToCart', {
    currency: 'BDT',
    value: price * qty,
    content_type: 'product',
    content_ids: [item.sku || item.productId],
    content_name: item.title,
    contents: [{ id: item.sku || item.productId, quantity: qty, item_price: price }],
    num_items: qty,
  });
}

export function trackMetaInitiateCheckout(items: CartItem[], totalValue: number): void {
  if (items.length === 0) return;
  emitMetaEvent('InitiateCheckout', {
    currency: 'BDT',
    value: Math.max(0, Number(totalValue) || 0),
    content_type: 'product',
    content_ids: items.map((i) => i.sku || i.productId),
    contents: items.map((i) => ({
      id: i.sku || i.productId,
      quantity: Math.max(1, Number(i.quantity) || 1),
      item_price: Number(i.price) || 0,
    })),
    num_items: items.reduce((s, i) => s + Math.max(1, Number(i.quantity) || 1), 0),
  });
}

export function trackMetaPurchase(order: Order): void {
  emitMetaEvent(
    'Purchase',
    {
      currency: 'BDT',
      value: Math.max(0, Number(order.total) || 0),
      order_id: order.id,
      content_type: 'product',
      content_ids: order.items.map((i) => i.sku || i.productId),
      contents: order.items.map((i) => ({
        id: i.sku || i.productId,
        quantity: Math.max(1, Number(i.quantity) || 1),
        item_price: Number(i.price) || 0,
      })),
      num_items: order.items.reduce((s, i) => s + Math.max(1, Number(i.quantity) || 1), 0),
    },
    {
      name: order.customerName,
      phone: order.phone,
      city: order.district,
      state: order.division,
      country: 'bd',
    }
  );
}

export function trackMetaContact(channel: string, label?: string, value?: number): void {
  emitMetaEvent('Contact', {
    content_name: label ? `${channel}: ${label}` : channel,
    ...(typeof value === 'number' && value >= 0
      ? { currency: 'BDT', value }
      : {}),
  });
}
