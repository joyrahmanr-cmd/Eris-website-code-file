export type ProductCategory =
  | 'Trending Product'
  | 'Combo Offer'
  | 'T-Shirt'
  | 'Bags'
  | 'Jewelry'
  | 'Lifestyle Product'
  | 'Electronic Gadget'
  | 'Toy';

export interface ProductImage {
  id: string;
  url: string;
  alt: string;
  label: string;
  /** Optional CSS framing preset for rich multi-angle studio galleries */
  objectPosition?: string;
  zoomScale?: number;
  tone?: 'natural' | 'warm' | 'mono';
  /** When true, renders the crisp studio Specification & Care card in this slot */
  isSpecCard?: boolean;
}

export interface ProductColorOption {
  id: string;
  name: string;
  hex: string;
}

export interface ProductVariant {
  id: string;
  label: string;
  skuSuffix: string;
  stock: number;
  colorHex?: string;
}

export interface ProductSpec {
  label: string;
  value: string;
}

export interface Review {
  id: string;
  productId: string;
  author: string;
  city: string;
  rating: number;
  comment: string;
  createdAt: string;
  verified: boolean;
}

export interface Product {
  id: string;
  sku: string;
  title: string;
  subtitle: string;
  category: ProductCategory;
  price: number;
  compareAtPrice?: number;
  stock: number;
  origin: string;
  fabric: string;
  description: string;
  careInstructions: string[];
  highlights: string[];
  specs: ProductSpec[];
  variants: ProductVariant[];
  colors?: ProductColorOption[];
  images: ProductImage[];
  featured: boolean;
  tag?: string;
  sizeGuideNote?: string;
  createdAt: string;
}

export interface CartItem {
  productId: string;
  variantId: string;
  variantLabel: string;
  title: string;
  sku: string;
  price: number;
  image: string;
  quantity: number;
  maxStock: number;
}

export type OrderStatus = 'Pending' | 'Confirmed' | 'Shipped' | 'Delivered' | 'Cancelled';
export type PaymentMethod = 'Cash on Delivery' | 'WhatsApp Order' | 'bKash' | 'Nagad';
export type DeliveryZone = 'Inside Dhaka' | 'Outside Dhaka';

export interface OrderItem {
  productId: string;
  title: string;
  sku: string;
  variantLabel: string;
  price: number;
  quantity: number;
  image: string;
}

export interface Order {
  id: string;
  customerName: string;
  phone: string;
  division: string;
  district: string;
  address: string;
  deliveryZone: DeliveryZone;
  paymentMethod: PaymentMethod;
  trxId?: string;
  note?: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  deliveryFee: number;
  total: number;
  status: OrderStatus;
  courierName?: string;
  trackingCode?: string;
  createdAt: string;
  notificationStatus?: {
    emailSent: boolean;
    whatsappSent: boolean;
  };
}

export interface Coupon {
  id: string;
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  minSubtotal: number;
  active: boolean;
  description: string;
}

export interface HeroSlide {
  id: string;
  image: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  category?: ProductCategory;
  productId?: string;
}

export interface StoreSettings {
  storeName: string;
  announcementEnabled: boolean;
  announcementText: string;
  heroEyebrow: string;
  heroHeadline: string;
  heroSubheadline: string;
  heroCtaLabel: string;
  heroSlideIntervalSec: number;
  heroSlides: HeroSlide[];
  whatsappNumber: string; // digits with country code, e.g. 8801711000000
  supportPhone: string;
  supportEmail: string;
  showroomAddress: string;
  dhakaDeliveryFee: number;
  outsideDhakaDeliveryFee: number;
  freeDeliveryThreshold: number;
  bkashNumber: string;
  nagadNumber: string;
  adminPin: string;
  hiddenCategories?: ProductCategory[];
}
