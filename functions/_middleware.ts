import {
  CATEGORY_DEFAULT_DESCRIPTIONS,
  buildAboutFallbackHtml,
  buildBreadcrumbJsonLd,
  buildCanonicalProductPath,
  buildCategoryFallbackHtml,
  buildCategoryPath,
  buildCollectionPageJsonLd,
  buildOrganizationJsonLd,
  buildProductFallbackHtml,
  buildProductJsonLd,
  buildWebSiteJsonLd,
  extractCategorySlugFromPath,
  extractCustomProductSlugFromPath,
  generateDefaultProductSeoDescription,
  generateDefaultProductSeoTitle,
  injectSeoIntoHtml,
  normalizeCanonicalOrigin,
  resolveProductCanonicalUrl,
  slugToCategory,
  slugifySeo,
  toAbsoluteUrl,
} from '../src/lib/seo';
import type { AboutContent, Product, ProductCategory, Review, StoreSettings } from '../src/types';

interface CloudflareEnv {
  CANONICAL_SITE_URL?: string;
  GOOGLE_SITE_VERIFICATION?: string;
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  ASSETS?: { fetch: (request: Request | URL | string) => Promise<Response> };
}

interface PagesMiddlewareContext {
  request: Request;
  env: CloudflareEnv;
  next: () => Promise<Response>;
}

const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'Erisbd.store',
  announcementEnabled: true,
  announcementText: '',
  heroEyebrow: '',
  heroHeadline: '',
  heroSubheadline: '',
  heroCtaLabel: '',
  heroSlideIntervalSec: 10,
  heroSlides: [],
  whatsappNumber: '8801540663054',
  supportPhone: '+880 1540-663054',
  supportEmail: 'joyrahmanr@gmail.com',
  showroomAddress: 'Sylhet 3100, Bangladesh',
  dhakaDeliveryFee: 60,
  outsideDhakaDeliveryFee: 130,
  freeDeliveryThreshold: 3500,
  bkashNumber: '',
  nagadNumber: '',
  adminPin: '',
  hiddenCategories: [],
};

function applySecurityHeaders(headers: Headers): void {
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
}

function extractProductIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/product\/(?:[^/?#]*--)?([^/?#]+)\/?$/i);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export async function onRequest(context: PagesMiddlewareContext): Promise<Response> {
  const { request, env, next } = context;
  const url = new URL(request.url);
  const pathname = url.pathname;

  // Private/API routes: enforce no-store & noindex without altering JSON/XML payloads
  if (pathname.startsWith('/api/')) {
    const res = await next();
    const out = new Response(res.body, res);
    applySecurityHeaders(out.headers);
    if (pathname.startsWith('/api/orders/') || pathname.startsWith('/api/meta-capi')) {
      out.headers.set('Cache-Control', 'no-store');
      out.headers.set('X-Robots-Tag', 'noindex, nofollow');
    }
    return out;
  }

  // Static files (assets, images, sitemap, robots) pass straight through
  if (
    pathname === '/sitemap.xml' ||
    pathname === '/robots.txt' ||
    /\.(js|css|map|png|jpg|jpeg|webp|gif|svg|ico|woff2?|json|xml|txt)$/i.test(pathname)
  ) {
    return next();
  }

  // Fetch base index.html from static assets (works even if _redirects is absent)
  let baseResponse = await next();
  const contentType = baseResponse.headers.get('content-type') || '';
  if (
    baseResponse.status === 404 ||
    !contentType.includes('text/html')
  ) {
    if (env.ASSETS) {
      baseResponse = await env.ASSETS.fetch(new URL('/index.html', url.origin).toString());
    } else {
      return baseResponse;
    }
  }
  const rawHtml = await baseResponse.text();
  if (!rawHtml.includes('<div id="root">')) {
    return new Response(rawHtml, {
      status: baseResponse.status,
      headers: baseResponse.headers,
    });
  }

  const supabaseUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseKey = (env.SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();
  let origin = normalizeCanonicalOrigin(env.CANONICAL_SITE_URL || url.origin);
  let settings: StoreSettings = { ...DEFAULT_SETTINGS };
  let products: Product[] = [];
  let reviews: Review[] = [];
  let about: AboutContent | null = null;
  let dbReachable = false;

  // Never query DB or cache HTML for /admin
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    const html = injectSeoIntoHtml(rawHtml, {
      title: 'Store Admin | Erisbd.store',
      description: 'Private store administration panel.',
      canonicalUrl: `${origin}/admin`,
      robots: 'noindex, nofollow',
      siteName: settings.storeName,
    });
    const headers = new Headers({
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    });
    applySecurityHeaders(headers);
    return new Response(html, { status: 200, headers });
  }

  if (supabaseUrl && supabaseKey) {
    try {
      const apiHeaders = { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` };
      const [prodRes, setRes, revRes, aboutRes] = await Promise.all([
        fetch(`${supabaseUrl}/rest/v1/products?select=*&order=created_at.desc`, { headers: apiHeaders }),
        fetch(`${supabaseUrl}/rest/v1/store_settings?select=*&id=eq.1`, { headers: apiHeaders }),
        fetch(`${supabaseUrl}/rest/v1/reviews?select=product_id,rating`, { headers: apiHeaders }),
        fetch(`${supabaseUrl}/rest/v1/about_content?select=*&id=eq.1`, { headers: apiHeaders }),
      ]);
      if (prodRes.ok) {
        dbReachable = true;
        const rows = (await prodRes.json()) as Array<Record<string, unknown>>;
        products = rows.map((r) => ({
          id: String(r.id ?? ''),
          sku: String(r.sku ?? ''),
          title: String(r.title ?? ''),
          subtitle: String(r.subtitle ?? ''),
          category: String(r.category ?? 'Lifestyle Product') as ProductCategory,
          price: Number(r.price) || 0,
          compareAtPrice: r.compare_at_price != null ? Number(r.compare_at_price) : undefined,
          stock: Number(r.stock) || 0,
          allowBackorders: Boolean(r.allow_backorders),
          isPreOrder: Boolean(r.is_preorder) || r.category === 'Pre-Order Products',
          origin: String(r.origin ?? ''),
          fabric: String(r.fabric ?? ''),
          description: String(r.description ?? ''),
          careInstructions: [],
          highlights: [],
          specs: [],
          variants: [],
          images: Array.isArray(r.images) ? (r.images as Product['images']) : [],
          featured: Boolean(r.featured),
          seoTitle: typeof r.seo_title === 'string' ? r.seo_title : undefined,
          seoDescription: typeof r.seo_description === 'string' ? r.seo_description : undefined,
          seoSlug: typeof r.seo_slug === 'string' ? r.seo_slug : undefined,
          imageAlt: typeof r.image_alt === 'string' ? r.image_alt : undefined,
          canonicalUrl: typeof r.canonical_url === 'string' ? r.canonical_url : undefined,
          isIndexable: r.is_indexable === false ? false : true,
          updatedAt: typeof r.updated_at === 'string' ? r.updated_at : undefined,
          createdAt: String(r.created_at ?? ''),
        }));
      }
      if (setRes.ok) {
        const rows = (await setRes.json()) as Array<Record<string, unknown>>;
        const r = rows[0];
        if (r) {
          settings = {
            ...settings,
            storeName: String(r.store_name || settings.storeName),
            supportPhone: String(r.support_phone || settings.supportPhone),
            supportEmail: String(r.support_email || settings.supportEmail),
            showroomAddress: String(r.showroom_address || settings.showroomAddress),
            hiddenCategories: Array.isArray(r.hidden_categories)
              ? (r.hidden_categories as ProductCategory[])
              : [],
            seoMeta:
              r.seo_meta && typeof r.seo_meta === 'object'
                ? (r.seo_meta as StoreSettings['seoMeta'])
                : undefined,
          };
          if (settings.seoMeta?.canonicalOrigin) {
            origin = normalizeCanonicalOrigin(settings.seoMeta.canonicalOrigin);
          }
        }
      }
      if (revRes.ok) {
        const rows = (await revRes.json()) as Array<{ product_id?: string; rating?: number }>;
        reviews = rows
          .filter((r) => r.product_id && r.rating)
          .map((r, i) => ({
            id: `r-${i}`,
            productId: String(r.product_id),
            author: '',
            city: '',
            rating: Number(r.rating) || 5,
            comment: '',
            createdAt: '',
            verified: true,
          }));
      }
      if (aboutRes.ok) {
        const rows = (await aboutRes.json()) as Array<{
          published?: boolean;
          headline?: string;
          subheadline?: string;
          sections?: AboutContent['sections'];
          updated_at?: string;
        }>;
        if (rows[0]) {
          about = {
            published: rows[0].published !== false,
            headline: rows[0].headline || `About ${settings.storeName}`,
            subheadline: rows[0].subheadline || '',
            sections: Array.isArray(rows[0].sections) ? rows[0].sections : [],
            updatedAt: rows[0].updated_at,
          };
        }
      }
    } catch {
      dbReachable = false;
    }
  }

  const hiddenSet = new Set(settings.hiddenCategories ?? []);
  const gscCode =
    settings.seoMeta?.gscVerificationCode?.trim() || env.GOOGLE_SITE_VERIFICATION?.trim() || undefined;
  const headers = new Headers({
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'public, max-age=120, s-maxage=300',
  });
  applySecurityHeaders(headers);

  // 1. Product Detail Route: /product/<slug>--<id> OR /products/<seo-slug>
  const prodId = extractProductIdFromPath(pathname);
  const customSlug = !prodId ? extractCustomProductSlugFromPath(pathname) : null;
  if (prodId || customSlug) {
    const matched = prodId
      ? products.find((p) => p.id === prodId)
      : products.find(
          (p) =>
            slugifySeo(p.seoSlug || p.title) === slugifySeo(customSlug || '') ||
            p.id === customSlug
        );

    if (matched && !hiddenSet.has(matched.category)) {
      const canonicalUrl = resolveProductCanonicalUrl(matched, origin);
      const firstImg = matched.images?.find((i) => !i.isSpecCard && i.url);
      const ogImage = firstImg ? toAbsoluteUrl(firstImg.url, origin) : undefined;
      const related = products.filter(
        (p) => p.id !== matched.id && !hiddenSet.has(p.category) && p.category === matched.category
      );
      const html = injectSeoIntoHtml(rawHtml, {
        title: generateDefaultProductSeoTitle(matched, settings.storeName),
        description: generateDefaultProductSeoDescription(matched, settings.storeName),
        canonicalUrl,
        robots: matched.isIndexable === false ? 'noindex, follow' : 'index, follow',
        ogType: 'product',
        ogImage,
        siteName: settings.storeName,
        gscVerificationCode: gscCode,
        jsonLdBlocks: [
          buildProductJsonLd({
            product: matched,
            reviews,
            storeName: settings.storeName,
            origin,
          }),
          buildBreadcrumbJsonLd([
            { name: 'Home', url: `${origin}/` },
            { name: matched.category, url: `${origin}${buildCategoryPath(matched.category)}` },
            { name: matched.title, url: canonicalUrl },
          ]),
        ],
        fallbackHtml: buildProductFallbackHtml({
          product: matched,
          storeName: settings.storeName,
          origin,
          related,
        }),
      });
      return new Response(html, { status: 200, headers });
    }

    if (dbReachable) {
      headers.set('Cache-Control', 'no-store');
      const html = injectSeoIntoHtml(rawHtml, {
        title: `Product Not Found | ${settings.storeName}`,
        description: `The product you are looking for is no longer available at ${settings.storeName}.`,
        canonicalUrl: `${origin}${pathname}`,
        robots: 'noindex, nofollow',
        siteName: settings.storeName,
        fallbackHtml: `<main style="max-width:720px;margin:48px auto;padding:24px;font-family:system-ui,sans-serif;"><h1>Product Not Found</h1><p>This product may have been removed or is no longer available.</p><p><a href="${origin}/">Browse all products</a></p></main>`,
      });
      return new Response(html, { status: 404, headers });
    }
  }

  // 2. Category Route: /categories/<slug> or /category/<slug>
  const catSlug = extractCategorySlugFromPath(pathname);
  if (catSlug) {
    const category = slugToCategory(catSlug);
    if (category && !hiddenSet.has(category)) {
      const catMeta = settings.seoMeta?.categories?.[category];
      const catProducts = products.filter((p) => {
        if (hiddenSet.has(p.category)) return false;
        const isPre = Boolean(p.isPreOrder) || p.category === 'Pre-Order Products';
        if (category === 'Pre-Order Products') return isPre;
        if (category === 'Trending Product') return Boolean(p.featured) || p.category === 'Trending Product';
        return !isPre && p.category === category;
      });
      const description =
        catMeta?.seoDescription?.trim() || CATEGORY_DEFAULT_DESCRIPTIONS[category];
      const title =
        catMeta?.seoTitle?.trim() || `${category} — Shop Online in Bangladesh | ${settings.storeName}`;
      const canonicalUrl = `${origin}${buildCategoryPath(category)}`;
      const allowIndex = catMeta?.isIndexable !== false && catProducts.length > 0;
      const html = injectSeoIntoHtml(rawHtml, {
        title,
        description,
        canonicalUrl,
        robots: allowIndex ? 'index, follow' : 'noindex, follow',
        ogType: 'website',
        siteName: settings.storeName,
        gscVerificationCode: gscCode,
        jsonLdBlocks: [
          buildCollectionPageJsonLd({ category, description, products: catProducts, origin }),
          buildBreadcrumbJsonLd([
            { name: 'Home', url: `${origin}/` },
            { name: category, url: canonicalUrl },
          ]),
        ],
        fallbackHtml: buildCategoryFallbackHtml({
          category,
          description,
          products: catProducts,
          storeName: settings.storeName,
          origin,
        }),
      });
      return new Response(html, { status: 200, headers });
    }
    if (dbReachable) {
      headers.set('Cache-Control', 'no-store');
      const html = injectSeoIntoHtml(rawHtml, {
        title: `Category Not Found | ${settings.storeName}`,
        description: `Browse available collections at ${settings.storeName}.`,
        canonicalUrl: `${origin}${pathname}`,
        robots: 'noindex, nofollow',
        siteName: settings.storeName,
        fallbackHtml: `<main style="max-width:720px;margin:48px auto;padding:24px;font-family:system-ui,sans-serif;"><h1>Category Not Found</h1><p><a href="${origin}/">Return to storefront</a></p></main>`,
      });
      return new Response(html, { status: 404, headers });
    }
  }

  // 3. About Us Route: /about
  if (pathname === '/about' || pathname === '/about/') {
    const aboutData: AboutContent = about ?? {
      published: true,
      headline: `About ${settings.storeName}`,
      subheadline: `Curated bags, lifestyle goods, gadgets, and toys delivered across all 64 districts of Bangladesh.`,
      sections: [],
    };
    const html = injectSeoIntoHtml(rawHtml, {
      title: `About Us | ${settings.storeName}`,
      description: (aboutData.subheadline || aboutData.headline).slice(0, 158),
      canonicalUrl: `${origin}/about`,
      robots: aboutData.published ? 'index, follow' : 'noindex, follow',
      ogType: 'website',
      siteName: settings.storeName,
      gscVerificationCode: gscCode,
      jsonLdBlocks: [
        buildOrganizationJsonLd(settings, origin),
        buildBreadcrumbJsonLd([
          { name: 'Home', url: `${origin}/` },
          { name: 'About Us', url: `${origin}/about` },
        ]),
      ],
      fallbackHtml: buildAboutFallbackHtml({ about: aboutData, storeName: settings.storeName, origin }),
    });
    return new Response(html, { status: 200, headers });
  }

  // 4. Homepage Route: /
  const homeHtml = injectSeoIntoHtml(rawHtml, {
    title: `${settings.storeName} — Bags, Lifestyle, Gadgets & Toys, Bangladesh`,
    description:
      'Shop curated bags, lifestyle products, electronic gadgets, pre-orders, and toys at Erisbd.store with Cash on Delivery across all 64 districts of Bangladesh.',
    canonicalUrl: `${origin}/`,
    robots: 'index, follow',
    ogType: 'website',
    siteName: settings.storeName,
    gscVerificationCode: gscCode,
    jsonLdBlocks: [
      buildOrganizationJsonLd(settings, origin),
      buildWebSiteJsonLd(settings, origin),
    ],
  });
  return new Response(homeHtml, { status: 200, headers });
}
