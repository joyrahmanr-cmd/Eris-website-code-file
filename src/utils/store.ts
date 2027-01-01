import type {
  CartItem,
  Coupon,
  HeroSlide,
  Order,
  OrderStatus,
  PaymentVerificationStatus,
  Product,
  ProductCategory,
  ProductImage,
  ProductVariant,
  StoreSettings,
} from '../types';

export const PREORDER_ADVANCE_PER_UNIT = 200;

export const REGULAR_ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Shipped',
  'Delivered',
  'Cancelled',
];

export const PREORDER_ORDER_STATUSES: OrderStatus[] = [
  'Pre-Order Pending Payment',
  'Pre-Order Payment Submitted',
  'Pre-Order Confirmed',
  'Pre-Order Processing',
  'Ready for Delivery',
  'Completed',
  'Cancelled',
];

export const ALL_ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Shipped',
  'Delivered',
  'Pre-Order Pending Payment',
  'Pre-Order Payment Submitted',
  'Pre-Order Confirmed',
  'Pre-Order Processing',
  'Ready for Delivery',
  'Completed',
  'Cancelled',
];

export function isPreOrderStatus(status: OrderStatus): boolean {
  return status.startsWith('Pre-Order') || status === 'Ready for Delivery' || status === 'Completed';
}

export function getPaymentVerificationLabel(status?: PaymentVerificationStatus): string {
  switch (status) {
    case 'pending':
      return 'Pending Payment';
    case 'submitted':
      return 'Submitted — Awaiting Verification';
    case 'verified':
      return 'Verified';
    case 'rejected':
      return 'Rejected — Please Resubmit';
    case 'info_requested':
      return 'More Info Requested';
    default:
      return 'Not Required';
  }
}

export interface PreOrderBreakdown {
  hasPreOrder: boolean;
  hasRegular: boolean;
  isMixed: boolean;
  preOrderUnits: number;
  regularUnits: number;
  preOrderSubtotal: number;
  regularSubtotal: number;
  subtotal: number;
  advanceRequired: number;
  remainingBalance: number;
  total: number;
}

export function calculatePreOrderBreakdown(
  items: Array<{ price: number; quantity: number; isPreOrder?: boolean }>,
  discount = 0,
  deliveryFee = 0
): PreOrderBreakdown {
  let preOrderUnits = 0;
  let regularUnits = 0;
  let preOrderSubtotal = 0;
  let regularSubtotal = 0;
  let rawAdvance = 0;

  for (const item of items) {
    const qty = Math.max(0, Math.round(Number(item.quantity) || 0));
    const price = Math.max(0, Number(item.price) || 0);
    const lineTotal = price * qty;
    if (item.isPreOrder) {
      preOrderUnits += qty;
      preOrderSubtotal += lineTotal;
      // ৳200 advance per pre-order unit (never exceeds the unit price if priced under ৳200)
      rawAdvance += Math.min(price, PREORDER_ADVANCE_PER_UNIT) * qty;
    } else {
      regularUnits += qty;
      regularSubtotal += lineTotal;
    }
  }

  const subtotal = preOrderSubtotal + regularSubtotal;
  const total = Math.max(0, subtotal - Math.max(0, discount) + Math.max(0, deliveryFee));
  const advanceRequired = Math.min(total, Math.round(rawAdvance));
  const remainingBalance = Math.max(0, total - advanceRequired);

  return {
    hasPreOrder: preOrderUnits > 0,
    hasRegular: regularUnits > 0,
    isMixed: preOrderUnits > 0 && regularUnits > 0,
    preOrderUnits,
    regularUnits,
    preOrderSubtotal,
    regularSubtotal,
    subtotal,
    advanceRequired,
    remainingBalance,
    total,
  };
}

export type StockStatus = 'preorder' | 'in_stock' | 'low_stock' | 'out_of_stock';

export function getProductStockStatus(
  product: Pick<Product, 'stock' | 'lowStockThreshold' | 'allowBackorders' | 'isPreOrder' | 'category'>,
  variant?: Pick<ProductVariant, 'stock'>
): StockStatus {
  if (product.isPreOrder || product.category === 'Pre-Order Products') {
    return 'preorder';
  }
  const qty = Math.max(0, Number(variant ? variant.stock : product.stock) || 0);
  const threshold = Math.max(1, Number(product.lowStockThreshold ?? 5));
  if (qty <= 0) {
    return product.allowBackorders ? 'low_stock' : 'out_of_stock';
  }
  if (qty <= threshold) {
    return 'low_stock';
  }
  return 'in_stock';
}

export function isSafeDestinationUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatBDT(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `৳${safe.toLocaleString('en-US')}`;
}

export function isValidBDPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s\-()]/g, '');
  return /^(\+?88)?01[3-9]\d{8}$/.test(cleaned);
}

export function normalizeBDPhone(phone: string): string {
  const cleaned = phone.replace(/[^\d]/g, '');
  if (cleaned.startsWith('8801') && cleaned.length === 13) {
    return cleaned.slice(2);
  }
  return cleaned;
}

export function calculateDeliveryFee(
  subtotal: number,
  zone: 'Inside Dhaka' | 'Outside Dhaka',
  settings: StoreSettings
): number {
  if (subtotal <= 0) return 0;
  if (settings.freeDeliveryThreshold > 0 && subtotal >= settings.freeDeliveryThreshold) {
    return 0;
  }
  return zone === 'Inside Dhaka' ? settings.dhakaDeliveryFee : settings.outsideDhakaDeliveryFee;
}

export function calculateCouponDiscount(subtotal: number, coupon?: Coupon | null): number {
  if (!coupon || !coupon.active) return 0;
  if (subtotal < coupon.minSubtotal) return 0;
  if (coupon.type === 'percent') {
    return Math.round((subtotal * coupon.value) / 100);
  }
  return Math.min(subtotal, Math.round(coupon.value));
}

export function sanitizeWhatsAppNumber(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.startsWith('01')) return `88${digits}`;
  return digits || '8801540663054';
}

export function buildWhatsAppProductMessage(params: {
  storeName: string;
  productTitle: string;
  sku: string;
  variantLabel: string;
  quantity: number;
  unitPrice: number;
  orderId?: string;
}): string {
  const subtotal = params.unitPrice * params.quantity;
  const lines = [
    `Assalamu Alaikum ${params.storeName},`,
    `I would like to order:`,
    params.orderId ? `Order Ref: ${params.orderId}` : null,
    `• Product: ${params.productTitle}`,
    `• Variant: ${params.variantLabel}`,
    `• SKU: ${params.sku}`,
    `• Quantity: ${params.quantity}`,
    `• Subtotal: ${formatBDT(subtotal)}`,
    ``,
    `Please confirm availability & delivery schedule. Thank you!`,
  ].filter(Boolean);
  return lines.join('\n');
}

export function buildWhatsAppCartMessage(params: {
  storeName: string;
  items: CartItem[];
  subtotal: number;
  discount?: number;
  couponCode?: string;
  orderId?: string;
}): string {
  const lines = [
    `Assalamu Alaikum ${params.storeName},`,
    params.orderId ? `I placed an order (Ref: ${params.orderId}):` : `I would like to order the following items:`,
    ...params.items.map(
      (item, idx) =>
        `${idx + 1}. ${item.title} (${item.variantLabel}) x${item.quantity} — ${formatBDT(item.price * item.quantity)}`
    ),
    ``,
    `Subtotal: ${formatBDT(params.subtotal)}`,
    params.discount && params.discount > 0
      ? `Discount${params.couponCode ? ` (${params.couponCode})` : ''}: -${formatBDT(params.discount)}`
      : null,
    `Please share delivery confirmation for my address.`,
  ].filter((x) => x !== null);
  return lines.join('\n');
}

export function buildWhatsAppUrl(whatsappNumber: string, message: string): string {
  return `https://wa.me/${sanitizeWhatsAppNumber(whatsappNumber)}?text=${encodeURIComponent(message)}`;
}

export function slugifyProductTitle(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'item'
  );
}

export function buildProductPath(product: { id: string; title: string }): string {
  const slug = slugifyProductTitle(product.title);
  return `/product/${slug}--${encodeURIComponent(product.id)}`;
}

export function buildProductShareUrl(product: { id: string; title: string }): string {
  const path = buildProductPath(product);
  if (typeof window === 'undefined') return path;
  return `${window.location.origin}${path}`;
}

export function extractProductIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/product\/([^/]+)\/?$/);
  if (!match) return null;
  const raw = decodeURIComponent(match[1]);
  const splitIdx = raw.lastIndexOf('--');
  return splitIdx >= 0 ? raw.slice(splitIdx + 2) : raw;
}

export function buildOrderCustomerMessage(order: Order, storeName: string): string {
  const lines = [
    `Hello ${order.customerName},`,
    `Thank you for ordering from ${storeName}!`,
    `Order ID: ${order.id}`,
    `Status: ${order.status}`,
    order.courierName ? `Courier: ${order.courierName}` : null,
    order.trackingCode ? `Tracking Code: ${order.trackingCode}` : null,
    `Total: ${formatBDT(order.total)} (${order.paymentMethod})`,
    `Delivery to: ${order.address}, ${order.district}`,
  ];
  return lines.filter((l): l is string => l !== null).join('\n');
}

export function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveToStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function exportOrdersToCSV(orders: Order[]): void {
  const headers = [
    'Order ID',
    'Date',
    'Customer',
    'Phone',
    'Division',
    'District',
    'Address',
    'Zone',
    'Payment Method',
    'TrxID',
    'Items',
    'Subtotal (BDT)',
    'Discount (BDT)',
    'Delivery Fee (BDT)',
    'Total (BDT)',
    'Status',
  ];

  const escape = (val: string | number | undefined) => {
    const str = String(val ?? '');
    return `"${str.replace(/"/g, '""')}"`;
  };

  const rows = orders.map((o) =>
    [
      o.id,
      new Date(o.createdAt).toLocaleString('en-GB'),
      o.customerName,
      o.phone,
      o.division,
      o.district,
      o.address,
      o.deliveryZone,
      o.paymentMethod,
      o.trxId ?? '',
      o.items.map((i) => `${i.title} (${i.variantLabel}) x${i.quantity}`).join('; '),
      o.subtotal,
      o.discount,
      o.deliveryFee,
      o.total,
      o.status,
    ]
      .map(escape)
      .join(',')
  );

  const csv = [headers.map(escape).join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `erisbd-orders-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function generateOrderId(existingOrders: Order[]): string {
  const existing = new Set(existingOrders.map((o) => o.id.toUpperCase()));
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (let attempt = 0; attempt < 20; attempt++) {
    const timePart = Math.floor(Date.now() / 1000)
      .toString(36)
      .slice(-3)
      .toUpperCase();
    let randPart = '';
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(3);
      crypto.getRandomValues(bytes);
      randPart = Array.from(bytes, (b) => chars[b % chars.length]).join('');
    } else {
      for (let i = 0; i < 3; i++) {
        randPart += chars[Math.floor(Math.random() * chars.length)];
      }
    }
    const candidate = `ER-${timePart}${randPart}`;
    if (!existing.has(candidate)) return candidate;
  }
  return `ER-${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

const VALID_CATEGORIES: ProductCategory[] = [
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

function normalizeCategory(raw: string): ProductCategory {
  const clean = raw.trim().toLowerCase();
  if (clean.includes('pre-order') || clean.includes('preorder') || clean.includes('pre order')) {
    return 'Pre-Order Products';
  }
  if (clean.includes('combo') || clean.includes('bundle') || clean.includes('offer')) {
    return 'Combo Offer';
  }
  if (clean.includes('trending') || clean.includes('popular') || clean.includes('bestseller')) {
    return 'Trending Product';
  }
  if (clean.includes('t-shirt') || clean.includes('tshirt') || clean.includes('tee') || clean.includes('shirt')) {
    return 'T-Shirt';
  }
  if (clean.includes('bag') || clean.includes('tote') || clean.includes('backpack')) return 'Bags';
  if (
    clean.includes('jewel') ||
    clean.includes('ring') ||
    clean.includes('necklace') ||
    clean.includes('earring') ||
    clean.includes('bracelet')
  ) {
    return 'Jewelry';
  }
  if (clean.includes('electronic') || clean.includes('gadget') || clean.includes('tech') || clean.includes('audio')) {
    return 'Electronic Gadget';
  }
  if (clean.includes('toy') || clean.includes('kid') || clean.includes('play')) return 'Toy';
  const exact = VALID_CATEGORIES.find((c) => c.toLowerCase() === clean);
  return exact ?? 'Lifestyle Product';
}

function parseCSVRows(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(field.trim());
        field = '';
      } else if (ch === '\n' || (ch === '\r' && next === '\n')) {
        currentRow.push(field.trim());
        if (currentRow.some((cell) => cell.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        field = '';
        if (ch === '\r') i++;
      } else if (ch === '\r') {
        currentRow.push(field.trim());
        if (currentRow.some((cell) => cell.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || currentRow.length > 0) {
    currentRow.push(field.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      rows.push(currentRow);
    }
  }
  return rows;
}

export interface BulkCSVResult {
  products: Product[];
  errors: string[];
}

export function parseProductsCSV(
  csvText: string,
  overrideCategory?: ProductCategory
): BulkCSVResult {
  const rows = parseCSVRows(csvText.replace(/^\uFEFF/, ''));
  const errors: string[] = [];
  if (rows.length < 2) {
    return {
      products: [],
      errors: ['CSV must include a header row and at least one product row.'],
    };
  }

  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const idx = (...candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  const col = {
    sku: idx('sku', 'code'),
    title: idx('title', 'name', 'productname'),
    subtitle: idx('subtitle', 'tagline', 'shortdescription'),
    category: idx('category', 'type'),
    price: idx('price', 'saleprice', 'bdt'),
    compareAt: idx('compareat', 'regularprice', 'mrp', 'oldprice'),
    stock: idx('stock', 'qty', 'quantity'),
    origin: idx('origin', 'brand', 'source'),
    fabric: idx('material', 'fabric', 'spec'),
    description: idx('description', 'details'),
    tag: idx('tag', 'badge'),
    variants: idx('variants', 'sizes', 'options'),
    images: idx('images', 'imageurls', 'image1', 'image'),
  };

  if (col.title === -1) {
    return {
      products: [],
      errors: ['Missing required column: "title" (or "name"). Download the CSV template to match format.'],
    };
  }

  const parsed: Product[] = [];
  const now = Date.now();

  rows.slice(1).forEach((row, rIdx) => {
    const lineNum = rIdx + 2;
    const title = (row[col.title] ?? '').trim();
    if (!title) {
      errors.push(`Row ${lineNum}: skipped (empty title).`);
      return;
    }

    const rawPrice = col.price >= 0 ? Number((row[col.price] ?? '').replace(/[^\d.]/g, '')) : 0;
    const price = Number.isFinite(rawPrice) && rawPrice > 0 ? Math.round(rawPrice) : 990;
    const rawCompare =
      col.compareAt >= 0 ? Number((row[col.compareAt] ?? '').replace(/[^\d.]/g, '')) : 0;
    const compareAtPrice =
      Number.isFinite(rawCompare) && rawCompare > price ? Math.round(rawCompare) : undefined;
    const rawStock = col.stock >= 0 ? Number((row[col.stock] ?? '').replace(/[^\d]/g, '')) : 10;
    const stock = Number.isFinite(rawStock) && rawStock >= 0 ? rawStock : 10;

    const category: ProductCategory =
      overrideCategory ??
      normalizeCategory(col.category >= 0 ? row[col.category] ?? '' : 'Lifestyle Product');
    const skuRaw = col.sku >= 0 ? (row[col.sku] ?? '').trim() : '';
    const catPrefix = category.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'IMP';
    const sku = skuRaw || `ER-${catPrefix}-${String(100 + rIdx)}`;
    const id = `prod-csv-${now}-${rIdx}`;

    const rawVariants = col.variants >= 0 ? (row[col.variants] ?? '').trim() : '';
    const variantLabels = rawVariants
      ? rawVariants.split('|').map((v) => v.trim()).filter(Boolean)
      : ['Standard'];
    const perVarStock = Math.max(0, Math.floor(stock / variantLabels.length));
    const variants = variantLabels.map((label, vIdx) => ({
      id: `${id}-v${vIdx + 1}`,
      label,
      skuSuffix: label.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || `V${vIdx + 1}`,
      stock: vIdx === 0 ? stock - perVarStock * (variantLabels.length - 1) : perVarStock,
    }));

    // Support pipe-separated image URLs in "images" column, or multiple image1..image5 columns
    const imageUrls: string[] = [];
    if (col.images >= 0 && row[col.images]) {
      row[col.images]
        .split('|')
        .map((u) => u.trim())
        .filter(Boolean)
        .forEach((u) => imageUrls.push(u));
    }
    ['image2', 'image3', 'image4', 'image5'].forEach((name) => {
      const cIdx = headers.indexOf(name);
      if (cIdx >= 0 && row[cIdx]?.trim()) {
        imageUrls.push(row[cIdx].trim());
      }
    });

    const primaryUrl = imageUrls[0] ?? '';
    const images: ProductImage[] = [];
    if (imageUrls.length > 0) {
      imageUrls.slice(0, 4).forEach((url, iIdx) => {
        images.push({
          id: `${id}-img-${iIdx + 1}`,
          url,
          alt: `${title} view ${iIdx + 1}`,
          label: iIdx === 0 ? 'Full View' : `Angle ${iIdx + 1}`,
        });
      });
    } else if (primaryUrl === '') {
      images.push({
        id: `${id}-img-1`,
        url: '',
        alt: `${title} preview`,
        label: 'Full View',
      });
    }
    images.push({
      id: `${id}-img-spec`,
      url: primaryUrl,
      alt: `${title} specifications and care`,
      label: 'Spec & Care',
      isSpecCard: true,
    });

    const subtitle =
      col.subtitle >= 0 && row[col.subtitle]
        ? row[col.subtitle]
        : `${category} curated by Erisbd.store`;
    const origin = col.origin >= 0 && row[col.origin] ? row[col.origin] : 'Dhaka, Bangladesh';
    const fabric = col.fabric >= 0 && row[col.fabric] ? row[col.fabric] : 'Quality checked by Erisbd.store';
    const description =
      col.description >= 0 && row[col.description]
        ? row[col.description]
        : `${title} — curated ${category.toLowerCase()} available for Cash on Delivery across all 64 districts in Bangladesh.`;
    const tag = col.tag >= 0 && row[col.tag] ? row[col.tag] : 'Imported';

    parsed.push({
      id,
      sku,
      title,
      subtitle,
      category,
      price,
      compareAtPrice,
      stock,
      origin,
      fabric,
      description,
      careInstructions: ['Keep clean and dry when not in use', 'Eligible for 7-day easy exchange'],
      highlights: [`Category: ${category}`, 'Cash on Delivery across 64 districts'],
      specs: [
        { label: 'Category', value: category },
        { label: 'Material / Spec', value: fabric },
        { label: 'Source', value: origin },
      ],
      variants,
      images,
      featured: true,
      tag,
      createdAt: new Date(now + rIdx).toISOString(),
    });
  });

  return { products: parsed, errors };
}

export function downloadProductCSVTemplate(targetCategory?: ProductCategory): void {
  const headers = [
    'sku',
    'title',
    'subtitle',
    'category',
    'price',
    'compareAtPrice',
    'stock',
    'origin',
    'material',
    'description',
    'tag',
    'variants',
    'images',
  ];

  const samples: string[][] = [
    [
      'ER-TSH-901',
      'Heavyweight Cotton Crewneck',
      '240 GSM combed cotton everyday t-shirt',
      'T-Shirt',
      '850',
      '1100',
      '30',
      'Gazipur Studio, BD',
      '100% Combed Cotton',
      'Soft pre-shrunk cotton tee with thick ribbed collar and relaxed fit.',
      'Trending',
      'Black / M|Black / L|White / M|White / L',
      '/src/assets/images/eris_tshirt_minimal_1798566915527.jpg',
    ],
    [
      'ER-BAG-901',
      'Minimalist Travel Duffel',
      'Water-resistant waxed canvas weekender bag',
      'Bags',
      '3250',
      '3800',
      '14',
      'Dhaka Workshop',
      'Waxed Canvas & Leather',
      'Carry-on ready weekend duffel with padded strap and interior shoe pocket.',
      'New Arrival',
      'Charcoal|Olive Green',
      '/src/assets/images/eris_bag_minimal_1798562241335.jpg',
    ],
    [
      'ER-ELC-902',
      'USB-C Desk Charging Hub',
      'Compact 65W GaN multi-port fast charger',
      'Electronic Gadget',
      '2150',
      '2450',
      '25',
      'Authorized Import',
      'Matte Polycarbonate & Aluminum',
      'Charge laptop, phone, and earbuds simultaneously with built-in surge protection.',
      'Bestseller',
      'Matte White|Space Gray',
      '/src/assets/images/eris_gadget_smartwatch_1798562241956.jpg',
    ],
    [
      'ER-TOY-903',
      'Montessori Stacking Set',
      'Non-toxic painted beechwood rainbow blocks',
      'Toy',
      '1650',
      '',
      '18',
      'Safe Toy Studio',
      'FSC Beechwood',
      'Smooth-edged wooden toy encouraging balance, color recognition, and open play.',
      'Safe for 2+',
      'Natural Multi',
      '/src/assets/images/eris_toy_wooden_blocks_1798562240284.jpg',
    ],
    [
      'ER-LIF-904',
      'Matte Desk Lamp Set',
      'Rechargeable touch-dimmable warm bedside lamp',
      'Lifestyle Product',
      '2450',
      '2800',
      '16',
      'Dhaka Design Studio',
      'Powder-Coated Steel',
      'Soft ambient desk lighting with USB-C charging and three brightness levels.',
      'New Arrival',
      'Warm Cream|Matte Black',
      '/src/assets/images/eris_lifestyle_lamp_1798562240383.jpg',
    ],
    [
      'ER-TRD-905',
      'Featured Gift Combo',
      'Popular everyday gift box ready to ship',
      'Trending Product',
      '1990',
      '2350',
      '20',
      'Erisbd.store Studio',
      'Curated Gift Set',
      'Bestselling curated essentials packaged for Cash on Delivery across Bangladesh.',
      'Trending',
      'Standard',
      '/src/assets/images/eris_lifestyle_bottle_1798562240106.jpg',
    ],
    [
      'ER-CMB-906',
      'Essential Everyday Combo Offer',
      '2-piece value bundle with discounted combo pricing',
      'Combo Offer',
      '1490',
      '1950',
      '25',
      'Sylhet 3100, Bangladesh',
      'Curated Value Bundle',
      'Two customer-favorite essentials paired together in one money-saving combo pack.',
      'Combo Offer',
      'Pack of 2|Pack of 3',
      '/src/assets/images/eris_lifestyle_bottle_1798562240106.jpg',
    ],
    [
      'ER-JWL-907',
      'Minimal Gold-Plated Necklace',
      'Everyday anti-tarnish stainless steel pendant',
      'Jewelry',
      '650',
      '850',
      '30',
      'Sylhet 3100, Bangladesh',
      '18K Gold-Plated Steel',
      'Lightweight everyday necklace with secure clasp and gift-ready jewelry box.',
      'New Arrival',
      'Gold|Silver',
      '',
    ],
  ];

  const rowsToExport = targetCategory
    ? samples.filter((r) => r[3] === targetCategory)
    : samples;
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const csv = [
    headers.join(','),
    ...(rowsToExport.length > 0 ? rowsToExport : samples.slice(0, 1)).map((r) =>
      r.map(esc).join(',')
    ),
  ].join('\n');
  const slug = targetCategory
    ? targetCategory.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    : 'products';
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `erisbd-${slug}-template.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------
// Hero Trending Slider Bulk CSV Import & Template
// ---------------------------------------------------------------------------

export interface HeroSlideCSVRowPreview {
  rowNumber: number;
  valid: boolean;
  error?: string;
  slide?: HeroSlide;
}

export interface HeroSlideCSVResult {
  validSlides: HeroSlide[];
  rows: HeroSlideCSVRowPreview[];
  errors: string[];
  headerError?: string;
}

function parseActiveFlag(raw: string): boolean {
  const clean = raw.trim().toLowerCase();
  if (!clean) return true;
  if (['false', '0', 'no', 'inactive', 'off', 'hidden', 'disabled'].includes(clean)) return false;
  return true;
}

export function parseHeroSlidesCSV(
  csvText: string,
  existingSlides: HeroSlide[],
  products: Product[],
  mode: 'append' | 'replace'
): HeroSlideCSVResult {
  const rows = parseCSVRows(csvText.replace(/^\uFEFF/, ''));
  if (rows.length < 2) {
    return {
      validSlides: [],
      rows: [],
      errors: ['CSV must include a header row and at least one slider row.'],
      headerError: 'Empty or missing data rows.',
    };
  }

  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const idx = (...candidates: string[]) => {
    const exact = headers.findIndex((h) => candidates.includes(h));
    if (exact !== -1) return exact;
    return headers.findIndex((h) => candidates.some((c) => c.length >= 4 && h.includes(c)));
  };

  const col = {
    sku: idx('sku', 'productsku', 'code'),
    productId: idx('productid', 'itemid'),
    title: idx('title', 'productname', 'name', 'headline'),
    image: idx('imageurl', 'image', 'banner', 'photo'),
    destinationUrl: idx('destinationurl', 'producturl', 'desturl', 'link', 'url'),
    eyebrow: idx('eyebrow', 'label', 'tag'),
    subtitle: idx('subtitle', 'description', 'desc'),
    ctaLabel: idx('ctalabel', 'cta', 'button'),
    category: idx('category', 'cat'),
    displayOrder: idx('displayorder', 'sortorder', 'position', 'order'),
    active: idx('active', 'status', 'enabled', 'visible'),
  };

  if (col.title === -1 && col.sku === -1 && col.productId === -1) {
    return {
      validSlides: [],
      rows: [],
      errors: [
        'Missing required header. Include at least "title" (or "productName"), or "sku" / "productId". Download the sample CSV template to match format.',
      ],
      headerError: 'Invalid CSV headers.',
    };
  }

  const seenKeys = new Set<string>();
  if (mode === 'append') {
    for (const s of existingSlides) {
      if (s.sku) seenKeys.add(`sku:${s.sku.toLowerCase()}`);
      if (s.productId) seenKeys.add(`id:${s.productId.toLowerCase()}`);
      if (s.title) seenKeys.add(`title:${s.title.trim().toLowerCase()}`);
    }
  }

  const previews: HeroSlideCSVRowPreview[] = [];
  const validSlides: HeroSlide[] = [];
  const errors: string[] = [];
  const now = Date.now();

  rows.slice(1).forEach((row, rIdx) => {
    const rowNumber = rIdx + 2;
    const rawSku = col.sku >= 0 ? (row[col.sku] ?? '').trim() : '';
    const rawProductId = col.productId >= 0 ? (row[col.productId] ?? '').trim() : '';
    const rawTitle = col.title >= 0 ? (row[col.title] ?? '').trim() : '';
    const rawImage = col.image >= 0 ? (row[col.image] ?? '').trim() : '';
    const rawDest = col.destinationUrl >= 0 ? (row[col.destinationUrl] ?? '').trim() : '';
    const rawEyebrow = col.eyebrow >= 0 ? (row[col.eyebrow] ?? '').trim() : '';
    const rawSubtitle = col.subtitle >= 0 ? (row[col.subtitle] ?? '').trim() : '';
    const rawCta = col.ctaLabel >= 0 ? (row[col.ctaLabel] ?? '').trim() : '';
    const rawCat = col.category >= 0 ? (row[col.category] ?? '').trim() : '';
    const rawOrder = col.displayOrder >= 0 ? (row[col.displayOrder] ?? '').trim() : '';
    const rawActive = col.active >= 0 ? (row[col.active] ?? '').trim() : '';

    // Try matching existing product by productId or SKU
    const matchedProduct =
      (rawProductId && products.find((p) => p.id.toLowerCase() === rawProductId.toLowerCase())) ||
      (rawSku && products.find((p) => p.sku.toLowerCase() === rawSku.toLowerCase())) ||
      undefined;

    const finalTitle = rawTitle || matchedProduct?.title || '';
    const finalSku = rawSku || matchedProduct?.sku || '';
    const finalImage =
      rawImage || matchedProduct?.images.find((i) => !i.isSpecCard && i.url)?.url || '';

    if (!finalTitle) {
      const msg = `Row ${rowNumber}: Missing product/slide name (and no matching product found).`;
      errors.push(msg);
      previews.push({ rowNumber, valid: false, error: 'Missing title / matching product.' });
      return;
    }

    if (rawImage && !isSafeDestinationUrl(rawImage)) {
      const msg = `Row ${rowNumber}: Invalid image URL "${rawImage}". Use https://, http://, or a /path.`;
      errors.push(msg);
      previews.push({ rowNumber, valid: false, error: 'Invalid image URL protocol.' });
      return;
    }

    if (rawDest && !isSafeDestinationUrl(rawDest)) {
      const msg = `Row ${rowNumber}: Invalid destination URL "${rawDest}". Use https://, http://, or a /path.`;
      errors.push(msg);
      previews.push({ rowNumber, valid: false, error: 'Invalid destination URL.' });
      return;
    }

    const parsedOrder = rawOrder ? Number(rawOrder) : NaN;
    if (rawOrder && (!Number.isFinite(parsedOrder) || parsedOrder < 0)) {
      const msg = `Row ${rowNumber}: Display order "${rawOrder}" must be a non-negative number.`;
      errors.push(msg);
      previews.push({ rowNumber, valid: false, error: 'Display order must be a number >= 0.' });
      return;
    }

    const dedupeKeys = [
      finalSku ? `sku:${finalSku.toLowerCase()}` : '',
      matchedProduct?.id ? `id:${matchedProduct.id.toLowerCase()}` : '',
      `title:${finalTitle.toLowerCase()}`,
    ].filter(Boolean);

    if (dedupeKeys.some((k) => seenKeys.has(k))) {
      const msg = `Row ${rowNumber}: Duplicate slider entry skipped ("${finalTitle}").`;
      errors.push(msg);
      previews.push({ rowNumber, valid: false, error: 'Duplicate entry.' });
      return;
    }
    dedupeKeys.forEach((k) => seenKeys.add(k));

    const slide: HeroSlide = {
      id: `slide-csv-${now}-${rIdx}`,
      image: finalImage,
      eyebrow: rawEyebrow || (matchedProduct ? `Trending · ${matchedProduct.category}` : 'Trending'),
      title: finalTitle,
      subtitle: rawSubtitle || matchedProduct?.subtitle || 'Available across Bangladesh.',
      ctaLabel: rawCta || 'Shop Now',
      category: rawCat ? normalizeCategory(rawCat) : matchedProduct?.category,
      productId: matchedProduct?.id || (rawProductId || undefined),
      sku: finalSku || undefined,
      destinationUrl: rawDest || undefined,
      displayOrder: Number.isFinite(parsedOrder) ? Math.round(parsedOrder) : rIdx + 1,
      active: parseActiveFlag(rawActive),
    };

    validSlides.push(slide);
    previews.push({ rowNumber, valid: true, slide });
  });

  return { validSlides, rows: previews, errors };
}

export function downloadHeroSlidesCSVTemplate(): void {
  const headers = [
    'sku',
    'productName',
    'imageUrl',
    'destinationUrl',
    'eyebrow',
    'subtitle',
    'ctaLabel',
    'category',
    'displayOrder',
    'active',
  ];
  const samples = [
    [
      'ER-BAG-101',
      'Charcoal Canvas Commuter Backpack',
      'https://example.com/images/backpack.jpg',
      '/product/charcoal-canvas-commuter-backpack--prod-bag-01',
      'Trending · Bags',
      'Water-resistant daily carry backpack',
      'Shop Now',
      'Bags',
      '1',
      'active',
    ],
    [
      'ER-PRE-201',
      'Limited Edition Smart Desk Lamp',
      'https://example.com/images/desk-lamp.jpg',
      '/product/limited-edition-smart-desk-lamp--prod-pre-01',
      'Pre-Order · ৳200 Advance',
      'Reserve now with ৳200 bKash advance',
      'Pre-Order Now',
      'Pre-Order Products',
      '2',
      'active',
    ],
  ];
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const csv = [headers.join(','), ...samples.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'erisbd-hero-slider-template.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
