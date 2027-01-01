/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Check } from 'lucide-react';
import type { User } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { AboutUsPage } from './components/AboutUsPage';
import { AdminPanel } from './components/AdminPanel';
import { CartDrawer } from './components/CartDrawer';
import { CatalogSection } from './components/CatalogSection';
import { CheckoutModal } from './components/CheckoutModal';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { ProductDetailPage } from './components/ProductDetailPage';
import { PolicyModal, type PolicyType } from './components/PolicyModal';
import { TrackOrderModal } from './components/TrackOrderModal';
import { WishlistDrawer } from './components/WishlistDrawer';
import {
  INITIAL_ABOUT_CONTENT,
  INITIAL_COUPONS,
  INITIAL_ORDERS,
  INITIAL_PRODUCTS,
  INITIAL_REVIEWS,
  INITIAL_SETTINGS,
} from './data/seedData';
import type {
  AboutContent,
  CartItem,
  Coupon,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentVerificationStatus,
  Product,
  ProductCategory,
  Review,
  StoreSettings,
} from './types';
import { getDeliveryZone } from './data/bdLocations';
import {
  buildProductPath,
  calculateDeliveryFee,
  extractProductIdFromPath,
  formatBDT,
  generateOrderId,
  loadFromStorage,
  saveToStorage,
} from './utils/store';
import {
  connectGmailWithGoogle,
  disconnectGmail,
  initGmailAuth,
  sendOrderEmailViaGmailApi,
} from './utils/gmailAuth';
import {
  adminVerifyOrderPaymentInSupabase,
  bulkUpsertProductsInSupabase,
  deleteCouponInSupabase,
  deleteOrderInSupabase,
  deleteProductInSupabase,
  fetchAboutContentFromSupabase,
  fetchAdminOrdersAndCoupons,
  fetchStorefrontFromSupabase,
  insertOrderInSupabase,
  insertReviewInSupabase,
  isSupabaseConfigured,
  saveAboutContentInSupabase,
  saveSettingsInSupabase,
  signInAdminWithSupabase,
  signOutAdminFromSupabase,
  submitBkashTrxIdInSupabase,
  updateOrderCourierInSupabase,
  updateOrderStatusInSupabase,
  uploadImageToSupabase,
  upsertCouponInSupabase,
  upsertProductInSupabase,
  type SupabaseStatus,
} from './lib/supabase';
import {
  initMetaPixel,
  trackMetaAddToCart,
  trackMetaContact,
  trackMetaInitiateCheckout,
  trackMetaPageView,
  trackMetaPurchase,
  trackMetaSearch,
  trackMetaViewContent,
} from './lib/metaPixel';
import {
  CATEGORY_DEFAULT_DESCRIPTIONS,
  buildBreadcrumbJsonLd,
  buildCategoryPath,
  buildCollectionPageJsonLd,
  buildOrganizationJsonLd,
  buildProductJsonLd,
  buildWebSiteJsonLd,
  extractCategorySlugFromPath,
  extractCustomProductSlugFromPath,
  generateDefaultProductSeoDescription,
  generateDefaultProductSeoTitle,
  normalizeCanonicalOrigin,
  resolveProductCanonicalUrl,
  safeJsonLd,
  slugToCategory,
  slugifySeo,
  toAbsoluteUrl,
} from './lib/seo';
import {
  initGA4,
  trackGA4AddToCart,
  trackGA4BeginCheckout,
  trackGA4PageView,
  trackGA4Purchase,
  trackGA4RemoveFromCart,
  trackGA4SelectItem,
  trackGA4ViewItem,
  trackGA4ViewItemList,
} from './lib/analytics';

const STORAGE_KEYS = {
  products: 'eris_products_v2',
  orders: 'eris_orders_v2',
  coupons: 'eris_coupons_v2',
  reviews: 'eris_reviews_v2',
  settings: 'eris_settings_v5',
  about: 'eris_about_v1',
  cart: 'eris_cart_v2',
  wishlist: 'eris_wishlist_v1',
};

export default function App() {
  const [products, setProducts] = useState<Product[]>(() => {
    const loaded = loadFromStorage(STORAGE_KEYS.products, INITIAL_PRODUCTS);
    const hasTShirt = loaded.some((p) => p.category === 'T-Shirt');
    if (hasTShirt) return loaded;
    const seedTees = INITIAL_PRODUCTS.filter(
      (p) => p.category === 'T-Shirt' && !loaded.some((existing) => existing.id === p.id)
    );
    return seedTees.length > 0 ? [...loaded, ...seedTees] : loaded;
  });
  const [orders, setOrders] = useState<Order[]>(() => {
    const loaded = loadFromStorage(STORAGE_KEYS.orders, INITIAL_ORDERS);
    const demoSignatures = new Set([
      'ER-1041:01712345678',
      'ER-1042:01819876543',
      'ER-1043:01911223344',
      'ER-1044:01678901234',
      'ER-1045:01755667788',
    ]);
    return loaded.filter((o) => !demoSignatures.has(`${o.id}:${o.phone}`));
  });
  const [coupons, setCoupons] = useState<Coupon[]>(() =>
    loadFromStorage(STORAGE_KEYS.coupons, INITIAL_COUPONS)
  );
  const [reviews, setReviews] = useState<Review[]>(() =>
    loadFromStorage(STORAGE_KEYS.reviews, INITIAL_REVIEWS)
  );
  const [settings, setSettings] = useState<StoreSettings>(() => {
    const loaded = loadFromStorage(STORAGE_KEYS.settings, INITIAL_SETTINGS);
    const next = { ...loaded };
    if (!next.supportEmail || next.supportEmail === 'hello@erisbd.store') {
      next.supportEmail = 'joyrahmanr@gmail.com';
    }
    if (!next.whatsappNumber || next.whatsappNumber === '8801711245890') {
      next.whatsappNumber = '8801540663054';
    }
    if (!next.supportPhone || next.supportPhone === '+880 1711-245890') {
      next.supportPhone = '+880 1540-663054';
    }
    if (
      !next.announcementText ||
      next.announcementText === 'Free delivery over ৳3,500 · Cash on Delivery'
    ) {
      next.announcementText =
        'Free delivery over ৳3,500 · Cash on Delivery · Order on WhatsApp: 01540663054 · Nationwide delivery in Bangladesh';
    }
    if (
      !next.showroomAddress ||
      next.showroomAddress === 'House 18, Road 11, Banani, Dhaka 1213, Bangladesh'
    ) {
      next.showroomAddress = 'Sylhet 3100, Bangladesh';
    }
    if (!next.adminPin || next.adminPin === '1234') {
      next.adminPin = '000000';
    }
    if (next.dhakaDeliveryFee == null || next.dhakaDeliveryFee === 70) {
      next.dhakaDeliveryFee = 60;
    }
    return next;
  });
  const [aboutContent, setAboutContent] = useState<AboutContent>(() =>
    loadFromStorage(STORAGE_KEYS.about, INITIAL_ABOUT_CONTENT)
  );
  const [cart, setCart] = useState<CartItem[]>(() =>
    loadFromStorage(STORAGE_KEYS.cart, [])
  );
  const [wishlistIds, setWishlistIds] = useState<string[]>(() =>
    loadFromStorage(STORAGE_KEYS.wishlist, [])
  );

  // Navigation & filter state (supports direct /admin, /about, /categories/<slug>, /products/<slug>, and /product/<slug>--<id>)
  const [activeView, setActiveView] = useState<'home' | 'product' | 'about' | 'admin'>(() => {
    const cleanPath = window.location.pathname.replace(/\/+$/, '');
    if (cleanPath === '/admin' || window.location.hash === '#/admin') return 'admin';
    if (cleanPath === '/about') return 'about';
    if (
      extractProductIdFromPath(window.location.pathname) ||
      extractCustomProductSlugFromPath(window.location.pathname)
    ) {
      return 'product';
    }
    return 'home';
  });
  const [selectedProductId, setSelectedProductId] = useState<string | null>(() => {
    const directId = extractProductIdFromPath(window.location.pathname);
    if (directId) return directId;
    const customSlug = extractCustomProductSlugFromPath(window.location.pathname);
    if (customSlug) {
      const target = slugifySeo(customSlug);
      const matched = loadFromStorage(STORAGE_KEYS.products, INITIAL_PRODUCTS).find(
        (p) => slugifySeo(p.seoSlug?.trim() || p.title || '') === target
      );
      return matched?.id ?? null;
    }
    return null;
  });
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory | 'All'>(() => {
    const catSlug = extractCategorySlugFromPath(window.location.pathname);
    return catSlug ? slugToCategory(catSlug) ?? 'All' : 'All';
  });
  const [searchQuery, setSearchQuery] = useState('');

  // Overlays
  const [cartOpen, setCartOpen] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutItems, setCheckoutItems] = useState<CartItem[]>([]);
  const [checkoutIsCart, setCheckoutIsCart] = useState(true);
  const [trackOpen, setTrackOpen] = useState(false);
  const [activePolicy, setActivePolicy] = useState<PolicyType | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // In-memory Gmail connection state (never stored in localStorage/sessionStorage)
  const [gmailUser, setGmailUser] = useState<User | null>(null);
  const [gmailToken, setGmailToken] = useState<string | null>(null);
  const [gmailConnecting, setGmailConnecting] = useState(false);
  const [gmailError, setGmailError] = useState<string | null>(null);

  // In-memory Supabase connection & admin session state
  const [supabaseStatus, setSupabaseStatus] = useState<SupabaseStatus>(
    isSupabaseConfigured ? 'needs_schema' : 'unconfigured'
  );
  const [supabaseAdminEmail, setSupabaseAdminEmail] = useState<string | null>(null);
  const [supabaseSigningIn, setSupabaseSigningIn] = useState(false);
  const [supabaseAuthError, setSupabaseAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    fetchStorefrontFromSupabase(INITIAL_SETTINGS).then((res) => {
      if (!active) return;
      setSupabaseStatus(res.status);
      if (res.status === 'connected') {
        if (res.products) setProducts(res.products);
        if (res.coupons) setCoupons(res.coupons);
        if (res.reviews) setReviews(res.reviews);
        if (res.settings) setSettings(res.settings);
      }
    });
    fetchAboutContentFromSupabase().then((remoteAbout) => {
      if (active && remoteAbout) setAboutContent(remoteAbout);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return initGmailAuth(
      (user, token) => {
        setGmailUser(user);
        setGmailToken(token);
      },
      () => {
        setGmailUser(null);
        setGmailToken(null);
      }
    );
  }, []);

  // Keep /admin, /about, /categories/<slug>, /products/<slug>, and /product/<slug>--<id> synced with browser navigation
  useEffect(() => {
    const syncRoute = () => {
      const cleanPath = window.location.pathname.replace(/\/+$/, '');
      if (cleanPath === '/admin' || window.location.hash === '#/admin') {
        setActiveView('admin');
        setSelectedProductId(null);
        return;
      }
      if (cleanPath === '/about') {
        setActiveView('about');
        setSelectedProductId(null);
        return;
      }
      const productId = extractProductIdFromPath(window.location.pathname);
      if (productId) {
        setSelectedProductId(productId);
        setActiveView('product');
        return;
      }
      const customSlug = extractCustomProductSlugFromPath(window.location.pathname);
      if (customSlug) {
        const target = slugifySeo(customSlug);
        const match = products.find(
          (p) => slugifySeo(p.seoSlug?.trim() || p.title || '') === target
        );
        if (match) {
          setSelectedProductId(match.id);
          setActiveView('product');
          return;
        }
      }
      const catSlug = extractCategorySlugFromPath(window.location.pathname);
      if (catSlug) {
        const cat = slugToCategory(catSlug);
        setSelectedCategory(cat ?? 'All');
      } else if (cleanPath === '' || cleanPath === '/') {
        setSelectedCategory('All');
      }
      setActiveView('home');
      setSelectedProductId(null);
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, [products]);

  // Resolve /products/<slug> if Supabase catalog loaded after mount
  useEffect(() => {
    if (activeView === 'product' && !selectedProductId) {
      const customSlug = extractCustomProductSlugFromPath(window.location.pathname);
      if (customSlug) {
        const target = slugifySeo(customSlug);
        const match = products.find(
          (p) => slugifySeo(p.seoSlug?.trim() || p.title || '') === target
        );
        if (match) setSelectedProductId(match.id);
      }
    }
  }, [activeView, selectedProductId, products]);

  // Initialize Meta (Facebook) Pixel once on load
  useEffect(() => {
    initMetaPixel();
  }, []);

  // Initialize optional GA4 when configured via env or Admin SEO settings
  useEffect(() => {
    initGA4(settings.seoMeta?.ga4MeasurementId);
  }, [settings.seoMeta?.ga4MeasurementId]);

  const resolvedProductForTracking =
    activeView === 'product' && selectedProductId
      ? products.find((p) => p.id === selectedProductId) ?? null
      : null;

  // Dynamic <head> metadata, canonical URL, Open Graph, Twitter cards, and JSON-LD structured data
  useEffect(() => {
    const origin = normalizeCanonicalOrigin(
      settings.seoMeta?.canonicalOrigin || window.location.origin
    );
    const storeName = settings.storeName || 'Erisbd.store';
    const hiddenSet = new Set<ProductCategory>(settings.hiddenCategories ?? []);

    const upsertMeta = (attr: 'name' | 'property', key: string, content: string | undefined) => {
      const selector = `meta[${attr}="${key}"]`;
      let el = document.head.querySelector(selector) as HTMLMetaElement | null;
      if (!content) {
        el?.remove();
        return;
      }
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    const setCanonical = (href: string) => {
      let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement('link');
        link.rel = 'canonical';
        document.head.appendChild(link);
      }
      link.href = href;
    };

    const setJsonLd = (blocks: unknown[]) => {
      document.head.querySelectorAll('script[data-eris-ssr="true"]').forEach((n) => n.remove());
      let el = document.getElementById('eris-jsonld') as HTMLScriptElement | null;
      if (blocks.length === 0) {
        el?.remove();
        return;
      }
      if (!el) {
        el = document.createElement('script');
        el.id = 'eris-jsonld';
        el.type = 'application/ld+json';
        document.head.appendChild(el);
      }
      el.textContent = safeJsonLd(blocks.length === 1 ? blocks[0] : blocks);
    };

    upsertMeta('name', 'google-site-verification', settings.seoMeta?.gscVerificationCode?.trim());

    if (activeView === 'admin') {
      document.title = `Admin — ${storeName}`;
      upsertMeta('name', 'robots', 'noindex, nofollow');
      upsertMeta('name', 'description', `${storeName} store administration panel.`);
      setCanonical(`${origin}/admin`);
      setJsonLd([]);
      return;
    }

    if (activeView === 'product' && resolvedProductForTracking) {
      const title = generateDefaultProductSeoTitle(resolvedProductForTracking, storeName);
      const description = generateDefaultProductSeoDescription(
        resolvedProductForTracking,
        storeName
      );
      const canonical = resolveProductCanonicalUrl(resolvedProductForTracking, origin);
      const primaryImg = resolvedProductForTracking.images.find((i) => !i.isSpecCard && i.url);
      const ogImage = primaryImg ? toAbsoluteUrl(primaryImg.url, origin) : undefined;
      const isNoindex =
        resolvedProductForTracking.isIndexable === false ||
        hiddenSet.has(resolvedProductForTracking.category);

      document.title = title;
      upsertMeta('name', 'description', description);
      upsertMeta('name', 'robots', isNoindex ? 'noindex, follow' : 'index, follow');
      setCanonical(canonical);
      upsertMeta('property', 'og:site_name', storeName);
      upsertMeta('property', 'og:type', 'product');
      upsertMeta('property', 'og:title', title);
      upsertMeta('property', 'og:description', description);
      upsertMeta('property', 'og:url', canonical);
      upsertMeta('property', 'og:image', ogImage);
      upsertMeta('name', 'twitter:card', ogImage ? 'summary_large_image' : 'summary');
      upsertMeta('name', 'twitter:title', title);
      upsertMeta('name', 'twitter:description', description);
      upsertMeta('name', 'twitter:image', ogImage);
      setJsonLd([
        buildProductJsonLd({
          product: resolvedProductForTracking,
          reviews,
          storeName,
          origin,
        }),
        buildBreadcrumbJsonLd([
          { name: 'Home', url: `${origin}/` },
          {
            name: resolvedProductForTracking.category,
            url: `${origin}${buildCategoryPath(resolvedProductForTracking.category)}`,
          },
          { name: resolvedProductForTracking.title, url: canonical },
        ]),
      ]);
      return;
    }

    if (activeView === 'about') {
      const title = `About Us — ${storeName}`;
      const description = (
        aboutContent.subheadline ||
        `Learn about ${storeName}, our story, quality promise, and nationwide Cash on Delivery across Bangladesh.`
      ).slice(0, 160);
      const canonical = `${origin}/about`;
      document.title = title;
      upsertMeta('name', 'description', description);
      upsertMeta('name', 'robots', aboutContent.published === false ? 'noindex, follow' : 'index, follow');
      setCanonical(canonical);
      upsertMeta('property', 'og:site_name', storeName);
      upsertMeta('property', 'og:type', 'website');
      upsertMeta('property', 'og:title', title);
      upsertMeta('property', 'og:description', description);
      upsertMeta('property', 'og:url', canonical);
      upsertMeta('name', 'twitter:title', title);
      upsertMeta('name', 'twitter:description', description);
      setJsonLd([
        buildOrganizationJsonLd(settings, origin),
        buildBreadcrumbJsonLd([
          { name: 'Home', url: `${origin}/` },
          { name: 'About Us', url: canonical },
        ]),
      ]);
      return;
    }

    if (selectedCategory !== 'All') {
      const catMeta = settings.seoMeta?.categories?.[selectedCategory];
      const title = catMeta?.seoTitle?.trim() || `${selectedCategory} — ${storeName}`;
      const description =
        catMeta?.seoDescription?.trim() ||
        CATEGORY_DEFAULT_DESCRIPTIONS[selectedCategory] ||
        `Shop ${selectedCategory} at ${storeName} with Cash on Delivery across Bangladesh.`;
      const canonical = `${origin}${buildCategoryPath(selectedCategory)}`;
      const catProducts = products.filter((p) => {
        const isPre = Boolean(p.isPreOrder) || p.category === 'Pre-Order Products';
        if (hiddenSet.has(isPre ? 'Pre-Order Products' : p.category)) return false;
        if (selectedCategory === 'Pre-Order Products') return isPre;
        if (selectedCategory === 'Trending Product')
          return Boolean(p.featured) || p.category === 'Trending Product';
        return !isPre && p.category === selectedCategory;
      });
      const isNoindex = catMeta?.isIndexable === false || hiddenSet.has(selectedCategory);

      document.title = title;
      upsertMeta('name', 'description', description);
      upsertMeta('name', 'robots', isNoindex ? 'noindex, follow' : 'index, follow');
      setCanonical(canonical);
      upsertMeta('property', 'og:site_name', storeName);
      upsertMeta('property', 'og:type', 'website');
      upsertMeta('property', 'og:title', title);
      upsertMeta('property', 'og:description', description);
      upsertMeta('property', 'og:url', canonical);
      upsertMeta('name', 'twitter:title', title);
      upsertMeta('name', 'twitter:description', description);
      setJsonLd([
        buildCollectionPageJsonLd({
          category: selectedCategory,
          description,
          products: catProducts,
          origin,
        }),
        buildBreadcrumbJsonLd([
          { name: 'Home', url: `${origin}/` },
          { name: selectedCategory, url: canonical },
        ]),
      ]);
      return;
    }

    const homeTitle = `${storeName} — Curated Bags, Apparel & Everyday Goods in Bangladesh`;
    const homeDesc =
      'Shop curated bags, minimalist t-shirts, jewelry, lifestyle goods, gadgets, and toys at Erisbd.store. Nationwide Cash on Delivery across all 64 districts of Bangladesh.';
    const homeCanonical = `${origin}/`;
    const heroImg = settings.heroSlides?.[0]?.image
      ? toAbsoluteUrl(settings.heroSlides[0].image, origin)
      : undefined;

    document.title = homeTitle;
    upsertMeta('name', 'description', homeDesc);
    upsertMeta('name', 'robots', 'index, follow');
    setCanonical(homeCanonical);
    upsertMeta('property', 'og:site_name', storeName);
    upsertMeta('property', 'og:type', 'website');
    upsertMeta('property', 'og:title', homeTitle);
    upsertMeta('property', 'og:description', homeDesc);
    upsertMeta('property', 'og:url', homeCanonical);
    upsertMeta('property', 'og:image', heroImg);
    upsertMeta('name', 'twitter:card', heroImg ? 'summary_large_image' : 'summary');
    upsertMeta('name', 'twitter:title', homeTitle);
    upsertMeta('name', 'twitter:description', homeDesc);
    upsertMeta('name', 'twitter:image', heroImg);
    setJsonLd([
      buildOrganizationJsonLd(settings, origin),
      buildWebSiteJsonLd(settings, origin),
    ]);
  }, [activeView, selectedProductId, selectedCategory, resolvedProductForTracking, products, reviews, settings, aboutContent]);

  // Track every customer page/view change (skipping /admin)
  useEffect(() => {
    if (activeView === 'admin') return;
    trackMetaPageView();
    trackGA4PageView(window.location.pathname, document.title);
    if (activeView === 'home') {
      const visible = products.filter(
        (p) => !(settings.hiddenCategories ?? []).includes(p.category)
      );
      trackGA4ViewItemList(selectedCategory === 'All' ? 'All Products' : selectedCategory, visible);
    }
  }, [activeView, selectedProductId, selectedCategory]);

  useEffect(() => {
    if (resolvedProductForTracking) {
      trackMetaViewContent(resolvedProductForTracking);
      trackGA4ViewItem(resolvedProductForTracking);
    }
  }, [resolvedProductForTracking?.id]);

  // Persist to localStorage
  useEffect(() => saveToStorage(STORAGE_KEYS.products, products), [products]);
  useEffect(() => saveToStorage(STORAGE_KEYS.orders, orders), [orders]);
  useEffect(() => saveToStorage(STORAGE_KEYS.coupons, coupons), [coupons]);
  useEffect(() => saveToStorage(STORAGE_KEYS.reviews, reviews), [reviews]);
  useEffect(() => saveToStorage(STORAGE_KEYS.settings, settings), [settings]);
  useEffect(() => saveToStorage(STORAGE_KEYS.about, aboutContent), [aboutContent]);
  useEffect(() => saveToStorage(STORAGE_KEYS.cart, cart), [cart]);
  useEffect(() => saveToStorage(STORAGE_KEYS.wishlist, wishlistIds), [wishlistIds]);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 2600);
  };

  const handleConnectGmail = async () => {
    setGmailConnecting(true);
    setGmailError(null);
    try {
      const res = await connectGmailWithGoogle();
      if (res) {
        setGmailUser(res.user);
        setGmailToken(res.accessToken);
        showToast(`Connected Gmail: ${res.user.email ?? 'ready'}`);
      }
    } catch {
      setGmailError('Sign-in was cancelled or blocked. Please allow pop-ups and try again.');
    } finally {
      setGmailConnecting(false);
    }
  };

  const handleDisconnectGmail = async () => {
    await disconnectGmail();
    setGmailUser(null);
    setGmailToken(null);
    setGmailError(null);
    showToast('Gmail disconnected');
  };

  const handleSupabaseSignIn = async (email: string, password: string): Promise<boolean> => {
    setSupabaseSigningIn(true);
    setSupabaseAuthError(null);
    try {
      const res = await signInAdminWithSupabase(email, password);
      if (!res.user || !res.isAdmin) {
        setSupabaseAuthError(res.error || 'Unable to sign in.');
        return false;
      }
      setSupabaseAdminEmail(res.user.email ?? email.trim());
      const adminData = await fetchAdminOrdersAndCoupons();
      if (adminData.orders) setOrders(adminData.orders);
      if (adminData.coupons) setCoupons(adminData.coupons);
      showToast(`Signed in as ${res.user.email ?? 'Admin'}`);
      return true;
    } finally {
      setSupabaseSigningIn(false);
    }
  };

  const handleSupabaseSignOut = async () => {
    await signOutAdminFromSupabase();
    setSupabaseAdminEmail(null);
    setSupabaseAuthError(null);
    showToast('Signed out of Supabase');
  };

  const handleSendGmailEmail = async (params: {
    to: string;
    subject: string;
    text: string;
    orderId?: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!gmailToken) {
      setGmailError('Please sign in with Google to send emails through Gmail.');
      return { ok: false, error: 'Gmail is not connected.' };
    }
    const result = await sendOrderEmailViaGmailApi(gmailToken, {
      to: params.to,
      subject: params.subject,
      text: params.text,
    });
    if (!result.ok) {
      if (result.status === 401) {
        setGmailToken(null);
        setGmailError('Your Gmail session expired. Please sign in with Google again.');
      } else {
        setGmailError(result.error ?? 'Could not send email via Gmail.');
      }
      return { ok: false, error: result.error };
    }
    setGmailError(null);
    if (params.orderId) {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === params.orderId
            ? {
                ...o,
                notificationStatus: {
                  emailSent: true,
                  whatsappSent: Boolean(o.notificationStatus?.whatsappSent),
                },
              }
            : o
        )
      );
    }
    showToast(`Email sent to ${params.to}`);
    return { ok: true };
  };

  const handleSendOrderViaGmail = async (order: Order) => {
    const body = [
      `Order #${order.id} — ${settings.storeName}`,
      `Customer: ${order.customerName}`,
      `Phone: ${order.phone}`,
      `Address: ${order.address}, ${order.district}, ${order.division} (${order.deliveryZone})`,
      `Payment: ${order.paymentMethod}${order.trxId ? ` | TrxID: ${order.trxId}` : ''}`,
      '',
      'Items:',
      ...order.items.map(
        (item, i) =>
          `${i + 1}. ${item.title} (${item.variantLabel}) x${item.quantity} - ${formatBDT(item.price * item.quantity)}`
      ),
      '',
      `Subtotal: ${formatBDT(order.subtotal)}`,
      order.discount > 0 ? `Discount: -${formatBDT(order.discount)}` : null,
      `Delivery: ${order.deliveryFee === 0 ? 'Free' : formatBDT(order.deliveryFee)}`,
      `Total Payable: ${formatBDT(order.total)}`,
      order.note ? `Note: ${order.note}` : null,
    ]
      .filter((line) => line !== null)
      .join('\n');

    return handleSendGmailEmail({
      to: settings.supportEmail,
      subject: `[${settings.storeName}] Order #${order.id} — ${formatBDT(order.total)}`,
      text: body,
      orderId: order.id,
    });
  };

  const triggerOrderNotifications = (order: Order) => {
    void fetch('/api/orders/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        order,
        storeName: settings.storeName,
        adminEmail: settings.supportEmail,
        adminWhatsApp: settings.whatsappNumber,
      }),
    })
      .then(async (res) => {
        if (!res.ok) return;
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('application/json')) return;
        const data = (await res.json()) as {
          email?: { sent?: boolean };
          whatsapp?: { sent?: boolean };
        };
        const emailSent = Boolean(data.email?.sent);
        const whatsappSent = Boolean(data.whatsapp?.sent);
        setOrders((prev) =>
          prev.map((o) =>
            o.id === order.id ? { ...o, notificationStatus: { emailSent, whatsappSent } } : o
          )
        );
        if (emailSent && whatsappSent) {
          showToast(`Owner notified on WhatsApp & Email for ${order.id}`);
        } else if (emailSent) {
          showToast(`Owner email alert sent for ${order.id}`);
        } else if (whatsappSent) {
          showToast(`Owner WhatsApp alert sent for ${order.id}`);
        }
      })
      .catch(() => {
        // Keep order confirmation uninterrupted if notification endpoint is unreachable
      });
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const visibleWishlistedProducts = wishlistIds
    .map((id) => products.find((p) => p.id === id))
    .filter(
      (p): p is Product =>
        p !== undefined && !(settings.hiddenCategories ?? []).includes(p.category)
    );
  const selectedProduct = products.find((p) => p.id === selectedProductId) ?? null;

  const handleToggleWishlist = (productId: string) => {
    setWishlistIds((prev) => {
      const exists = prev.includes(productId);
      const next = exists ? prev.filter((id) => id !== productId) : [productId, ...prev];
      showToast(exists ? 'Removed from saved items' : 'Saved to your list');
      return next;
    });
  };

  const scrollToCatalog = () => {
    window.setTimeout(() => {
      document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
    }, 40);
  };

  const handleGoHome = (category?: ProductCategory | 'All') => {
    const targetPath =
      category && category !== 'All' ? buildCategoryPath(category) : '/';
    if (window.location.pathname !== targetPath || window.location.hash === '#/admin') {
      window.history.pushState({}, '', targetPath);
    }
    setActiveView('home');
    setSelectedProductId(null);
    if (category) {
      setSelectedCategory(category);
      scrollToCatalog();
    } else {
      setSelectedCategory('All');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleCategoryChange = (category: ProductCategory | 'All') => {
    const nextPath = category === 'All' ? '/' : buildCategoryPath(category);
    if (window.location.pathname !== nextPath || window.location.hash === '#/admin') {
      window.history.pushState({}, '', nextPath);
    }
    setSelectedCategory(category);
  };

  const handleSelectProduct = (product: Product) => {
    const nextPath = buildProductPath(product);
    if (window.location.pathname !== nextPath || window.location.hash === '#/admin') {
      window.history.pushState({}, '', nextPath);
    }
    trackGA4SelectItem(selectedCategory === 'All' ? 'All Products' : selectedCategory, product);
    setSelectedProductId(product.id);
    setActiveView('product');
  };

  const handleOpenAbout = () => {
    if (window.location.pathname !== '/about' || window.location.hash === '#/admin') {
      window.history.pushState({}, '', '/about');
    }
    setSelectedProductId(null);
    setActiveView('about');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSearchSubmit = () => {
    if (searchQuery.trim()) {
      trackMetaSearch(searchQuery);
    }
    if (activeView !== 'home') {
      setActiveView('home');
      setSelectedProductId(null);
    }
    scrollToCatalog();
  };

  const buildCartItem = (
    product: Product,
    variantId: string,
    quantity: number,
    selectedColor?: string
  ): CartItem => {
    const variant = product.variants.find((v) => v.id === variantId) ?? product.variants[0];
    const primaryImg = product.images.find((i) => !i.isSpecCard && i.url) ?? product.images[0];
    const cleanColor = selectedColor?.trim() || '';
    const baseVariantId = variant?.id ?? 'default';
    const baseLabel = variant?.label?.trim() || '';
    const colorSlug = cleanColor
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const combinedLabel = cleanColor
      ? !baseLabel || baseLabel.toLowerCase() === 'standard'
        ? cleanColor
        : `${cleanColor} / ${baseLabel}`
      : baseLabel || 'Standard';
    return {
      productId: product.id,
      variantId: colorSlug ? `${baseVariantId}::${colorSlug}` : baseVariantId,
      variantLabel: combinedLabel,
      title: product.title,
      sku: variant ? `${product.sku}-${variant.skuSuffix}` : product.sku,
      price: product.price,
      image: primaryImg?.url ?? '',
      quantity,
      maxStock: variant ? variant.stock : product.stock,
      isPreOrder: Boolean(product.isPreOrder) || product.category === 'Pre-Order Products',
      allowBackorders: Boolean(product.allowBackorders),
    };
  };

  const handleAddToCart = (
    product: Product,
    variantId: string,
    quantity: number,
    selectedColor?: string
  ) => {
    const nextItem = buildCartItem(product, variantId, quantity, selectedColor);
    const unlimited = Boolean(nextItem.isPreOrder || nextItem.allowBackorders);
    if (!unlimited && nextItem.maxStock <= 0) {
      showToast('This item is currently out of stock.');
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex(
        (i) => i.productId === nextItem.productId && i.variantId === nextItem.variantId
      );
      if (idx >= 0) {
        const updated = [...prev];
        const cap = unlimited ? 20 : Math.max(1, nextItem.maxStock);
        updated[idx] = {
          ...updated[idx],
          quantity: Math.min(cap, updated[idx].quantity + quantity),
        };
        return updated;
      }
      return [...prev, nextItem];
    });
    setCartOpen(true);
    trackMetaAddToCart(nextItem);
    trackGA4AddToCart(nextItem);
    showToast(
      nextItem.isPreOrder
        ? `Added ${product.title} (Pre-Order) to your bag`
        : `Added ${product.title} to your bag`
    );
  };

  const handleUpdateCartQty = (productId: string, variantId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId || item.variantId !== variantId) return item;
          const unlimited = Boolean(item.isPreOrder || item.allowBackorders);
          const cap = unlimited ? 20 : Math.max(1, item.maxStock);
          const nextQty = Math.min(cap, item.quantity + delta);
          return delta < 0 && item.quantity === 1 ? null : { ...item, quantity: nextQty };
        })
        .filter((x): x is CartItem => x !== null)
    );
  };

  const handleRemoveCartItem = (productId: string, variantId: string) => {
    const removed = cart.find((i) => i.productId === productId && i.variantId === variantId);
    if (removed) trackGA4RemoveFromCart(removed);
    setCart((prev) =>
      prev.filter((item) => !(item.productId === productId && item.variantId === variantId))
    );
  };

  const handleBuyCOD = (
    product: Product,
    variantId: string,
    quantity: number,
    selectedColor?: string
  ) => {
    const item = buildCartItem(product, variantId, quantity, selectedColor);
    setCheckoutItems([item]);
    setCheckoutIsCart(false);
    setCheckoutOpen(true);
    trackMetaInitiateCheckout([item], item.price * item.quantity);
    trackGA4BeginCheckout([item], item.price * item.quantity);
  };

  const handleProceedCartCheckout = () => {
    const subtotal = cart.reduce((s, i) => s + i.price * i.quantity, 0);
    setCartOpen(false);
    setCheckoutItems(cart);
    setCheckoutIsCart(true);
    setCheckoutOpen(true);
    trackMetaInitiateCheckout(cart, subtotal);
    trackGA4BeginCheckout(cart, subtotal);
  };

  const handlePlaceOrder = (payload: {
    customerName: string;
    phone: string;
    division: string;
    district: string;
    address: string;
    paymentMethod: PaymentMethod;
    trxId?: string;
    note?: string;
    couponCode?: string;
    discount: number;
    deliveryFee: number;
    subtotal: number;
    total: number;
    isPreOrder: boolean;
    advanceRequired: number;
    remainingBalance: number;
    items: CartItem[];
  }): Order => {
    const cleanTrxId = payload.trxId?.trim() || undefined;
    const verificationStatus: PaymentVerificationStatus = payload.isPreOrder
      ? cleanTrxId
        ? 'submitted'
        : 'pending'
      : payload.paymentMethod === 'bKash'
      ? cleanTrxId
        ? 'submitted'
        : 'pending'
      : 'not_required';
    const initialStatus: OrderStatus = payload.isPreOrder
      ? cleanTrxId
        ? 'Pre-Order Payment Submitted'
        : 'Pre-Order Pending Payment'
      : 'Pending';

    const newOrder: Order = {
      id: generateOrderId(orders),
      customerName: payload.customerName,
      phone: payload.phone,
      division: payload.division,
      district: payload.district,
      address: payload.address,
      deliveryZone: getDeliveryZone(payload.district),
      paymentMethod: payload.paymentMethod,
      trxId: cleanTrxId,
      note: payload.note,
      items: payload.items.map((item) => ({
        productId: item.productId,
        title: item.title,
        sku: item.sku,
        variantLabel: item.variantLabel,
        price: item.price,
        quantity: item.quantity,
        image: item.image,
        isPreOrder: Boolean(item.isPreOrder),
      })),
      subtotal: payload.subtotal,
      discount: payload.discount,
      couponCode: payload.couponCode,
      deliveryFee: payload.deliveryFee,
      total: payload.total,
      status: initialStatus,
      isPreOrder: payload.isPreOrder,
      advanceRequired: payload.advanceRequired,
      remainingBalance: payload.remainingBalance,
      paymentVerificationStatus: verificationStatus,
      paymentSubmittedAt: cleanTrxId ? new Date().toISOString() : undefined,
      createdAt: new Date().toISOString(),
    };

    setOrders((prev) => [newOrder, ...prev]);

    // Decrement stock locally for regular (non-preorder) items only
    setProducts((prev) =>
      prev.map((prod) => {
        if (prod.isPreOrder || prod.category === 'Pre-Order Products') return prod;
        const matchedItems = payload.items.filter(
          (i) => i.productId === prod.id && !i.isPreOrder
        );
        if (matchedItems.length === 0) return prod;
        const nextVariants = prod.variants.map((v) => {
          const orderedQty = matchedItems
            .filter((i) => i.variantId.split('::')[0] === v.id)
            .reduce((s, i) => s + i.quantity, 0);
          return orderedQty > 0 ? { ...v, stock: Math.max(0, v.stock - orderedQty) } : v;
        });
        const totalQty = matchedItems.reduce((s, i) => s + i.quantity, 0);
        return {
          ...prod,
          variants: nextVariants,
          stock: Math.max(0, prod.stock - totalQty),
        };
      })
    );

    if (checkoutIsCart) {
      setCart([]);
      setAppliedCoupon(null);
    }
    showToast(
      newOrder.isPreOrder
        ? `Pre-order ${newOrder.id} placed!`
        : `Order ${newOrder.id} confirmed!`
    );
    if (supabaseStatus === 'connected') {
      void insertOrderInSupabase(newOrder).then((res) => {
        if (!res.ok) showToast(`Saved locally; cloud sync error: ${res.error}`);
      });
    }
    triggerOrderNotifications(newOrder);
    trackMetaPurchase(newOrder);
    trackGA4Purchase(newOrder);
    return newOrder;
  };

  const handleLogWhatsAppOrder = (params: {
    product: Product;
    variantId: string;
    quantity: number;
    selectedColor?: string;
  }): string => {
    const item = buildCartItem(
      params.product,
      params.variantId,
      params.quantity,
      params.selectedColor
    );
    const subtotal = item.price * item.quantity;
    const deliveryFee = calculateDeliveryFee(subtotal, 'Inside Dhaka', settings);
    const newId = generateOrderId(orders);
    const order: Order = {
      id: newId,
      customerName: 'WhatsApp Inquiry',
      phone: 'Via WhatsApp',
      division: 'Dhaka',
      district: 'Dhaka',
      address: 'To be confirmed in WhatsApp chat',
      deliveryZone: 'Inside Dhaka',
      paymentMethod: 'WhatsApp Order',
      note: 'Initiated directly from product page',
      items: [
        {
          productId: item.productId,
          title: item.title,
          sku: item.sku,
          variantLabel: item.variantLabel,
          price: item.price,
          quantity: item.quantity,
          image: item.image,
        },
      ],
      subtotal,
      discount: 0,
      deliveryFee,
      total: subtotal + deliveryFee,
      status: 'Pending',
      createdAt: new Date().toISOString(),
    };
    setOrders((prev) => [order, ...prev]);
    if (supabaseStatus === 'connected') {
      void insertOrderInSupabase(order);
    }
    triggerOrderNotifications(order);
    trackMetaContact('WhatsApp', item.title, subtotal);
    return newId;
  };

  const handleLogCartWhatsApp = () => {
    if (cart.length === 0) return;
    const subtotal = cart.reduce((s, i) => s + i.price * i.quantity, 0);
    const deliveryFee = calculateDeliveryFee(subtotal, 'Inside Dhaka', settings);
    const newId = generateOrderId(orders);
    const order: Order = {
      id: newId,
      customerName: 'WhatsApp Bag Order',
      phone: 'Via WhatsApp',
      division: 'Dhaka',
      district: 'Dhaka',
      address: 'To be confirmed in WhatsApp chat',
      deliveryZone: 'Inside Dhaka',
      paymentMethod: 'WhatsApp Order',
      note: 'Initiated from shopping bag drawer',
      items: cart.map((item) => ({
        productId: item.productId,
        title: item.title,
        sku: item.sku,
        variantLabel: item.variantLabel,
        price: item.price,
        quantity: item.quantity,
        image: item.image,
      })),
      subtotal,
      discount: 0,
      deliveryFee,
      total: subtotal + deliveryFee,
      status: 'Pending',
      createdAt: new Date().toISOString(),
    };
    setOrders((prev) => [order, ...prev]);
    if (supabaseStatus === 'connected') {
      void insertOrderInSupabase(order);
    }
    triggerOrderNotifications(order);
    trackMetaContact('WhatsApp', 'Cart Order', subtotal);
    showToast(`WhatsApp order ${newId} logged`);
  };

  const handleAddReview = (review: Omit<Review, 'id' | 'createdAt' | 'verified'>) => {
    const newRev: Review = {
      ...review,
      id: `rev-${Date.now()}`,
      createdAt: new Date().toISOString(),
      verified: true,
    };
    setReviews((prev) => [newRev, ...prev]);
    if (supabaseStatus === 'connected') {
      void insertReviewInSupabase(newRev);
    }
    showToast('Thank you for your review!');
  };

  const handleSaveProduct = (product: Product) => {
    setProducts((prev) => {
      const exists = prev.some((p) => p.id === product.id);
      return exists ? prev.map((p) => (p.id === product.id ? product : p)) : [product, ...prev];
    });
    if (supabaseStatus === 'connected' && supabaseAdminEmail) {
      void upsertProductInSupabase(product).then((res) => {
        if (!res.ok) {
          showToast(`Save failed: ${res.error}`);
        } else if (res.error) {
          showToast(res.error);
        } else {
          showToast(`Saved ${product.title} to Supabase`);
        }
      });
      return;
    }
    showToast(`Saved ${product.title}`);
  };

  const handleBulkImportProducts = (incoming: Product[]) => {
    if (incoming.length === 0) return;
    const existingBySku = new Map(products.map((p) => [p.sku.toUpperCase(), p]));
    const normalizedIncoming = incoming.map((prod) => {
      const existing = existingBySku.get(prod.sku.toUpperCase());
      return existing ? { ...prod, id: existing.id } : prod;
    });
    setProducts((prev) => {
      const bySku = new Map(prev.map((p) => [p.sku.toUpperCase(), p]));
      normalizedIncoming.forEach((prod) => {
        bySku.set(prod.sku.toUpperCase(), prod);
      });
      return Array.from(bySku.values());
    });
    if (supabaseStatus === 'connected' && supabaseAdminEmail) {
      void bulkUpsertProductsInSupabase(normalizedIncoming).then((res) => {
        if (!res.ok) {
          showToast(`Import error: ${res.error}`);
        } else if (res.error) {
          showToast(res.error);
        } else {
          showToast(
            `Imported ${normalizedIncoming.length} product${normalizedIncoming.length === 1 ? '' : 's'} to Supabase`
          );
        }
      });
      return;
    }
    showToast(
      `Imported ${normalizedIncoming.length} product${normalizedIncoming.length === 1 ? '' : 's'} from CSV`
    );
  };

  const handleDeleteProduct = (productId: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== productId));
    setCart((prev) => prev.filter((i) => i.productId !== productId));
    if (selectedProductId === productId) {
      setSelectedProductId(null);
      setActiveView('home');
    }
    if (supabaseStatus === 'connected' && supabaseAdminEmail) {
      void deleteProductInSupabase(productId).then((res) => {
        showToast(res.ok ? 'Product removed from Supabase' : `Delete failed: ${res.error}`);
      });
      return;
    }
    showToast('Product removed');
  };

  const handleAdjustProductStock = (productId: string, delta: number) => {
    let updatedProduct: Product | null = null;
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== productId) return p;
        const nextStock = Math.max(0, p.stock + delta);
        const nextVariants =
          p.variants.length === 1
            ? [{ ...p.variants[0], stock: nextStock }]
            : p.variants;
        updatedProduct = { ...p, stock: nextStock, variants: nextVariants };
        return updatedProduct;
      })
    );
    if (updatedProduct && supabaseStatus === 'connected' && supabaseAdminEmail) {
      void upsertProductInSupabase(updatedProduct).then((res) => {
        if (!res.ok) showToast(`Stock sync failed: ${res.error}`);
      });
    }
  };

  const handleSubmitBkashTrxId = async (
    orderId: string,
    phone: string,
    trxId: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanTrx = trxId.trim().toUpperCase();
    if (cleanTrx.length < 6) {
      return { ok: false, error: 'Please enter a valid bKash Transaction ID.' };
    }
    if (supabaseStatus === 'connected') {
      const res = await submitBkashTrxIdInSupabase(orderId, phone, cleanTrx);
      if (!res.ok) return res;
    }
    const nowIso = new Date().toISOString();
    setOrders((prev) =>
      prev.map((o) =>
        o.id.toLowerCase() === orderId.toLowerCase()
          ? {
              ...o,
              trxId: cleanTrx,
              paymentVerificationStatus: 'submitted',
              paymentSubmittedAt: nowIso,
              status: o.isPreOrder ? 'Pre-Order Payment Submitted' : o.status,
            }
          : o
      )
    );
    showToast(`TrxID submitted for ${orderId}`);
    return { ok: true };
  };

  const handleVerifyOrderPayment = (
    orderId: string,
    action: 'verify' | 'reject' | 'info_requested',
    adminNote?: string
  ) => {
    const nowIso = new Date().toISOString();
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        const nextVerification: PaymentVerificationStatus =
          action === 'verify'
            ? 'verified'
            : action === 'reject'
            ? 'rejected'
            : 'info_requested';
        const nextStatus: OrderStatus =
          action === 'verify'
            ? o.isPreOrder
              ? 'Pre-Order Confirmed'
              : o.status === 'Pending'
              ? 'Confirmed'
              : o.status
            : action === 'reject' && o.isPreOrder
            ? 'Pre-Order Pending Payment'
            : o.status;
        return {
          ...o,
          paymentVerificationStatus: nextVerification,
          paymentVerifiedAt: action === 'verify' ? nowIso : o.paymentVerifiedAt,
          paymentAdminNote: adminNote,
          status: nextStatus,
        };
      })
    );
    if (supabaseStatus === 'connected' && supabaseAdminEmail) {
      void adminVerifyOrderPaymentInSupabase(orderId, action, adminNote).then((res) => {
        showToast(
          res.ok
            ? `Payment status updated for ${orderId}`
            : `Update failed: ${res.error}`
        );
      });
      return;
    }
    showToast(`Payment status updated for ${orderId}`);
  };

  const handleSaveAboutContent = async (
    next: AboutContent
  ): Promise<{ ok: boolean; error?: string }> => {
    setAboutContent(next);
    if (supabaseStatus === 'connected' && supabaseAdminEmail) {
      const res = await saveAboutContentInSupabase(next);
      if (res.ok) {
        showToast('About Us page saved to Supabase');
      } else {
        showToast(`Saved locally; cloud sync error: ${res.error}`);
      }
      return res;
    }
    showToast('About Us page updated');
    return { ok: true };
  };

  const handleUpdateOrderStatus = (orderId: string, status: OrderStatus) => {
    setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
    if (supabaseStatus === 'connected' && supabaseAdminEmail) {
      void updateOrderStatusInSupabase(orderId, status).then((res) => {
        showToast(res.ok ? `${orderId} marked as ${status}` : `Update failed: ${res.error}`);
      });
      return;
    }
    showToast(`${orderId} marked as ${status}`);
  };

  const handleUpdateOrderCourier = (
    orderId: string,
    courierName: string,
    trackingCode: string
  ) => {
    const cleanCourier = courierName.trim();
    const cleanCode = trackingCode.trim();
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              courierName: cleanCourier || undefined,
              trackingCode: cleanCode || undefined,
            }
          : o
      )
    );
    if (supabaseStatus === 'connected' && supabaseAdminEmail) {
      void updateOrderCourierInSupabase(orderId, cleanCourier, cleanCode).then((res) => {
        if (!res.ok) {
          showToast(`Tracking update failed: ${res.error}`);
        } else if (res.error) {
          showToast(res.error);
        } else {
          showToast(`Saved tracking for ${orderId}`);
        }
      });
      return;
    }
    showToast(`Saved tracking for ${orderId}`);
  };

  const handleResetDemoData = () => {
    setProducts(INITIAL_PRODUCTS);
    setOrders(INITIAL_ORDERS);
    setCoupons(INITIAL_COUPONS);
    setReviews(INITIAL_REVIEWS);
    setSettings(INITIAL_SETTINGS);
    setCart([]);
    setAppliedCoupon(null);
    showToast('Demo catalog & settings restored');
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#1C1C1C]">
      {!(activeView === 'product' && selectedProduct) && (
        <Header
          settings={settings}
          cartCount={cartCount}
          wishlistCount={visibleWishlistedProducts.length}
          searchQuery={searchQuery}
          selectedCategory={selectedCategory}
          activeView={activeView}
          onSearchChange={setSearchQuery}
          onGoHome={handleGoHome}
          onOpenAbout={handleOpenAbout}
          onOpenCart={() => setCartOpen(true)}
          onOpenWishlist={() => setWishlistOpen(true)}
          onOpenTrackOrder={() => setTrackOpen(true)}
          onSearchSubmit={handleSearchSubmit}
        />
      )}

      <main className="flex-1">
        {activeView === 'admin' ? (
          <AdminPanel
            products={products}
            orders={orders}
            coupons={coupons}
            settings={settings}
            aboutContent={aboutContent}
            onExitAdmin={() => handleGoHome()}
            onSaveProduct={handleSaveProduct}
            onAdjustProductStock={handleAdjustProductStock}
            onBulkImportProducts={handleBulkImportProducts}
            onDeleteProduct={handleDeleteProduct}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onVerifyOrderPayment={handleVerifyOrderPayment}
            onUpdateOrderCourier={handleUpdateOrderCourier}
            onDeleteOrder={(id) => {
              setOrders((prev) => prev.filter((o) => o.id !== id));
              if (supabaseStatus === 'connected' && supabaseAdminEmail) {
                void deleteOrderInSupabase(id);
              }
              showToast('Order deleted');
            }}
            onAddCoupon={(c) => {
              setCoupons((prev) => [c, ...prev]);
              if (supabaseStatus === 'connected' && supabaseAdminEmail) {
                void upsertCouponInSupabase(c);
              }
              showToast(`Coupon ${c.code} created`);
            }}
            onToggleCoupon={(id) => {
              setCoupons((prev) => {
                const next = prev.map((c) => (c.id === id ? { ...c, active: !c.active } : c));
                const toggled = next.find((c) => c.id === id);
                if (toggled && supabaseStatus === 'connected' && supabaseAdminEmail) {
                  void upsertCouponInSupabase(toggled);
                }
                return next;
              });
            }}
            onDeleteCoupon={(id) => {
              setCoupons((prev) => prev.filter((c) => c.id !== id));
              if (supabaseStatus === 'connected' && supabaseAdminEmail) {
                void deleteCouponInSupabase(id);
              }
              showToast('Coupon removed');
            }}
            onSaveSettings={(next) => {
              setSettings(next);
              if (
                selectedCategory !== 'All' &&
                (next.hiddenCategories ?? []).includes(selectedCategory)
              ) {
                setSelectedCategory('All');
              }
              if (supabaseStatus === 'connected' && supabaseAdminEmail) {
                void saveSettingsInSupabase(next).then((res) => {
                  if (!res.ok) {
                    showToast(`Save failed: ${res.error}`);
                  } else if (res.error) {
                    showToast(res.error);
                  } else {
                    showToast('Settings saved to Supabase');
                  }
                });
                return;
              }
              showToast('Store settings saved');
            }}
            onSaveAboutContent={handleSaveAboutContent}
            onResetDemoData={handleResetDemoData}
            gmailConnected={Boolean(gmailToken)}
            gmailUserEmail={gmailUser?.email ?? null}
            gmailConnecting={gmailConnecting}
            gmailError={gmailError}
            onConnectGmail={handleConnectGmail}
            onDisconnectGmail={handleDisconnectGmail}
            onSendTestGmail={(recipient) =>
              handleSendGmailEmail({
                to: recipient,
                subject: `[${settings.storeName}] Gmail Order Alerts Connected`,
                text: `Your Gmail order alert connection for ${settings.storeName} is active.\n\nOrders and dispatch confirmations can now be sent directly to ${recipient}.`,
              })
            }
            onSendOrderViaGmail={handleSendOrderViaGmail}
            supabaseStatus={supabaseStatus}
            supabaseAdminEmail={supabaseAdminEmail}
            supabaseSigningIn={supabaseSigningIn}
            supabaseAuthError={supabaseAuthError}
            onSupabaseSignIn={handleSupabaseSignIn}
            onSupabaseSignOut={handleSupabaseSignOut}
            onUploadImage={uploadImageToSupabase}
          />
        ) : activeView === 'product' && selectedProduct ? (
          <ProductDetailPage
            product={selectedProduct}
            allProducts={products.filter(
              (p) => !(settings.hiddenCategories ?? []).includes(p.category)
            )}
            reviews={reviews}
            settings={settings}
            cartCount={cartCount}
            isWishlisted={wishlistIds.includes(selectedProduct.id)}
            onToggleWishlist={handleToggleWishlist}
            onOpenCart={() => setCartOpen(true)}
            onNotify={showToast}
            onBack={() => handleGoHome()}
            onSelectCategory={(cat) => handleGoHome(cat)}
            onSelectProduct={handleSelectProduct}
            onAddToCart={handleAddToCart}
            onBuyCOD={handleBuyCOD}
            onLogWhatsAppOrder={handleLogWhatsAppOrder}
            onAddReview={handleAddReview}
          />
        ) : activeView === 'about' ? (
          <AboutUsPage
            content={aboutContent}
            settings={settings}
            onBack={() => handleGoHome()}
            onExploreCatalog={() => handleGoHome('All')}
          />
        ) : (
          <>
            <Hero
              settings={settings}
              products={products}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onSearchSubmit={handleSearchSubmit}
              onExplore={scrollToCatalog}
              onSelectCategory={(cat) => handleGoHome(cat)}
              onSelectProduct={handleSelectProduct}
              onOpenTrackOrder={() => setTrackOpen(true)}
            />
            <CatalogSection
              products={products}
              reviews={reviews}
              settings={settings}
              selectedCategory={selectedCategory}
              hiddenCategories={settings.hiddenCategories ?? []}
              categoryIntro={
                selectedCategory === 'All'
                  ? undefined
                  : settings.seoMeta?.categories?.[selectedCategory]?.intro
              }
              wishlistIds={wishlistIds}
              onToggleWishlist={handleToggleWishlist}
              onCategoryChange={handleCategoryChange}
              searchQuery={searchQuery}
              onClearSearch={() => setSearchQuery('')}
              onSelectProduct={handleSelectProduct}
            />
          </>
        )}
      </main>

      {activeView !== 'admin' && (
        <Footer
          settings={settings}
          onSelectCategory={(cat) => handleGoHome(cat)}
          onOpenAbout={handleOpenAbout}
          onOpenTrackOrder={() => setTrackOpen(true)}
          onOpenPolicy={(policy) => setActivePolicy(policy)}
        />
      )}

      {/* Slide-over Wishlist Drawer */}
      <WishlistDrawer
        open={wishlistOpen}
        products={visibleWishlistedProducts}
        onClose={() => setWishlistOpen(false)}
        onRemove={(id) => handleToggleWishlist(id)}
        onSelectProduct={handleSelectProduct}
      />

      {/* Slide-over Cart Drawer */}
      <CartDrawer
        open={cartOpen}
        items={cart}
        coupons={coupons}
        appliedCoupon={appliedCoupon}
        settings={settings}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onApplyCoupon={setAppliedCoupon}
        onProceedCheckout={handleProceedCartCheckout}
        onLogCartWhatsApp={handleLogCartWhatsApp}
      />

      {/* COD / bKash / Nagad Checkout Modal */}
      <CheckoutModal
        open={checkoutOpen}
        items={checkoutItems}
        orders={orders}
        coupons={coupons}
        initialCoupon={checkoutIsCart ? appliedCoupon : null}
        settings={settings}
        gmailConnected={Boolean(gmailToken)}
        onSendOrderViaGmail={handleSendOrderViaGmail}
        onSubmitBkashTrxId={handleSubmitBkashTrxId}
        onClose={() => setCheckoutOpen(false)}
        onPlaceOrder={handlePlaceOrder}
      />

      {/* Order Tracking Modal */}
      <TrackOrderModal
        open={trackOpen}
        orders={orders}
        bkashNumber={settings.bkashNumber}
        supabaseConnected={supabaseStatus === 'connected'}
        onSubmitBkashTrxId={handleSubmitBkashTrxId}
        onClose={() => setTrackOpen(false)}
      />

      {/* Store Policy Modal (Privacy, Terms, Return Policy) */}
      <PolicyModal
        policy={activePolicy}
        settings={settings}
        onClose={() => setActivePolicy(null)}
      />

      {/* Subtle Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-md bg-neutral-950 px-4 py-2.5 text-sm font-medium text-white shadow-lg"
        >
          <Check className="h-4 w-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
