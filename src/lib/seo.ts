import type {
  AboutContent,
  Product,
  ProductCategory,
  Review,
  StoreSettings,
} from '../types';

export interface CategorySeoMeta {
  seoTitle?: string;
  seoDescription?: string;
  intro?: string;
  isIndexable?: boolean;
}

export interface SiteSeoSettings {
  canonicalOrigin?: string;
  ga4MeasurementId?: string;
  gscVerificationCode?: string;
  categories?: Record<string, CategorySeoMeta>;
}

export const ALL_PUBLIC_CATEGORIES: ProductCategory[] = [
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

export const CATEGORY_DEFAULT_DESCRIPTIONS: Record<ProductCategory, string> = {
  'Trending Product':
    'Shop the most popular trending bags, gadgets, apparel, and lifestyle picks in Bangladesh with Cash on Delivery.',
  'Combo Offer':
    'Save more with curated combo bundles across everyday bags, accessories, and essentials delivered nationwide.',
  'Pre-Order Products':
    'Reserve upcoming curated releases with a ৳200 advance payment per unit via bKash and pay the rest on delivery.',
  'T-Shirt':
    'Comfortable minimal t-shirts curated in Sylhet with clean fits, breathable cotton, and 64-district Cash on Delivery.',
  Bags: 'Durable commuter backpacks, leather totes, and everyday carry bags delivered across Bangladesh.',
  Jewelry:
    'Minimal everyday jewelry pieces crafted for subtle styling with Cash on Delivery across all 64 districts.',
  'Lifestyle Product':
    'Thoughtful homeware, bottles, lamps, and daily lifestyle essentials curated by Erisbd.store.',
  'Electronic Gadget':
    'Practical everyday tech, audio gear, and smart gadgets checked for quality before dispatch in Bangladesh.',
  Toy: 'Safe, engaging wooden blocks and thoughtful toys for kids delivered fast across Bangladesh.',
};

export function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function safeJsonLd(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

export function isSafeHttpOrRelativeUrl(raw: string | undefined | null): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function toAbsoluteUrl(raw: string | undefined | null, origin: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const cleanOrigin = normalizeCanonicalOrigin(origin);
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return `${cleanOrigin}${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function normalizeCanonicalOrigin(raw: string | undefined | null): string {
  const fallback = 'https://erisbd.store';
  if (!raw) return fallback;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return fallback;
    return parsed.origin;
  } catch {
    return fallback;
  }
}

export function slugifySeo(input: string, maxLen = 64): string {
  return (
    String(input ?? '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, maxLen) || 'item'
  );
}

export function categoryToSlug(category: ProductCategory | string): string {
  return slugifySeo(category, 60);
}

export function slugToCategory(slug: string): ProductCategory | null {
  const target = slugifySeo(slug, 60);
  if (!target) return null;
  return ALL_PUBLIC_CATEGORIES.find((c) => categoryToSlug(c) === target) ?? null;
}

export function buildCategoryPath(category: ProductCategory): string {
  return `/categories/${categoryToSlug(category)}`;
}

export function extractCategorySlugFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/(?:categories|category)\/([^/?#]+)\/?$/i);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export function extractCustomProductSlugFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/products\/([^/?#]+)\/?$/i);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export function buildCanonicalProductPath(product: {
  id: string;
  title: string;
  seoSlug?: string;
}): string {
  const slug = slugifySeo(product.seoSlug?.trim() || product.title || 'item', 60);
  return `/product/${slug}--${encodeURIComponent(product.id)}`;
}

export function resolveProductCanonicalUrl(
  product: { id: string; title: string; seoSlug?: string; canonicalUrl?: string },
  origin: string
): string {
  const cleanOrigin = normalizeCanonicalOrigin(origin);
  if (product.canonicalUrl && isSafeHttpOrRelativeUrl(product.canonicalUrl)) {
    const abs = toAbsoluteUrl(product.canonicalUrl, cleanOrigin);
    if (abs) return abs;
  }
  return `${cleanOrigin}${buildCanonicalProductPath(product)}`;
}

export function truncateSeoText(text: string, maxLen: number): string {
  const clean = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

export function generateDefaultProductSeoTitle(product: Product, storeName = 'Erisbd.store'): string {
  const custom = product.seoTitle?.trim();
  if (custom) return custom;
  const base = `${product.title.trim()} — ${product.category} | ${storeName}`;
  if (base.length <= 65) return base;
  const short = `${product.title.trim()} | ${storeName}`;
  return truncateSeoText(short, 65);
}

export function generateDefaultProductSeoDescription(
  product: Product,
  storeName = 'Erisbd.store'
): string {
  const custom = product.seoDescription?.trim();
  if (custom) return custom;
  const raw = (product.description || product.subtitle || '').replace(/\s+/g, ' ').trim();
  const isPreOrder = Boolean(product.isPreOrder) || product.category === 'Pre-Order Products';
  const pricePart = `৳${Math.round(Number(product.price) || 0).toLocaleString('en-US')}`;
  const suffix = isPreOrder
    ? ` Pre-order at ${pricePart} (৳200 advance) from ${storeName}.`
    : ` ${pricePart} with Cash on Delivery across Bangladesh.`;
  if (raw) {
    return truncateSeoText(`${raw}${suffix}`, 158);
  }
  return truncateSeoText(
    `Buy ${product.title} (${product.category}) at ${pricePart} from ${storeName}. Nationwide delivery across all 64 districts of Bangladesh.`,
    158
  );
}

export function generateDefaultImageAlt(product: Product): string {
  const custom = product.imageAlt?.trim();
  if (custom) return custom;
  const firstAlt = product.images?.find((i) => !i.isSpecCard && i.alt?.trim())?.alt?.trim();
  if (firstAlt) return firstAlt;
  return `${product.title} — ${product.category}`;
}

export function buildOrganizationJsonLd(settings: StoreSettings, origin: string) {
  const cleanOrigin = normalizeCanonicalOrigin(origin);
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: settings.storeName || 'Erisbd.store',
    url: cleanOrigin,
    email: settings.supportEmail || undefined,
    telephone: settings.supportPhone || undefined,
    address: {
      '@type': 'PostalAddress',
      streetAddress: settings.showroomAddress || 'Sylhet 3100, Bangladesh',
      addressLocality: 'Sylhet',
      postalCode: '3100',
      addressCountry: 'BD',
    },
  };
}

export function buildWebSiteJsonLd(settings: StoreSettings, origin: string) {
  const cleanOrigin = normalizeCanonicalOrigin(origin);
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: settings.storeName || 'Erisbd.store',
    url: cleanOrigin,
  };
}

export function buildBreadcrumbJsonLd(
  items: Array<{ name: string; url: string }>
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function buildProductJsonLd(params: {
  product: Product;
  reviews?: Review[];
  storeName: string;
  origin: string;
}) {
  const { product, reviews = [], storeName, origin } = params;
  const cleanOrigin = normalizeCanonicalOrigin(origin);
  const canonicalUrl = resolveProductCanonicalUrl(product, cleanOrigin);
  const isPreOrder = Boolean(product.isPreOrder) || product.category === 'Pre-Order Products';
  const availability = isPreOrder
    ? 'https://schema.org/PreOrder'
    : Number(product.stock) > 0 || product.allowBackorders
    ? 'https://schema.org/InStock'
    : 'https://schema.org/OutOfStock';

  const validImages = (product.images ?? [])
    .filter((img) => !img.isSpecCard && img.url)
    .map((img) => toAbsoluteUrl(img.url, cleanOrigin))
    .filter((u): u is string => Boolean(u));

  const genuineReviews = reviews.filter((r) => r.productId === product.id && r.rating >= 1 && r.rating <= 5);
  const avgRating =
    genuineReviews.length > 0
      ? Number(
          (genuineReviews.reduce((s, r) => s + r.rating, 0) / genuineReviews.length).toFixed(2)
        )
      : undefined;

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    description: truncateSeoText(
      product.description || product.subtitle || generateDefaultProductSeoDescription(product, storeName),
      500
    ),
    sku: product.sku || product.id,
    image: validImages.length > 0 ? validImages : undefined,
    category: product.category,
    brand: {
      '@type': 'Brand',
      name: storeName || 'Erisbd.store',
    },
    offers: {
      '@type': 'Offer',
      url: canonicalUrl,
      priceCurrency: 'BDT',
      price: Number(product.price || 0).toFixed(2),
      availability,
      itemCondition: 'https://schema.org/NewCondition',
    },
    ...(genuineReviews.length > 0 && avgRating !== undefined
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: avgRating,
            reviewCount: genuineReviews.length,
          },
        }
      : {}),
  };
}

export function buildCollectionPageJsonLd(params: {
  category: ProductCategory;
  description: string;
  products: Product[];
  origin: string;
}) {
  const cleanOrigin = normalizeCanonicalOrigin(params.origin);
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: params.category,
    description: params.description,
    url: `${cleanOrigin}${buildCategoryPath(params.category)}`,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: params.products.length,
      itemListElement: params.products.slice(0, 24).map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: p.title,
        url: resolveProductCanonicalUrl(p, cleanOrigin),
      })),
    },
  };
}

export interface ProductSeoIssue {
  code: string;
  severity: 'error' | 'warning';
  message: string;
}

export function auditProductSeo(
  product: Product,
  allProducts: Product[],
  hiddenCategories: ProductCategory[] = []
): ProductSeoIssue[] {
  const issues: ProductSeoIssue[] = [];
  if (!product.seoTitle?.trim()) {
    issues.push({
      code: 'missing_title',
      severity: 'warning',
      message: 'Custom SEO title not set (auto-generated default is active).',
    });
  } else if (product.seoTitle.trim().length > 65) {
    issues.push({
      code: 'long_title',
      severity: 'warning',
      message: `SEO title is ${product.seoTitle.trim().length} chars (aim for 30–60).`,
    });
  }

  if (!product.seoDescription?.trim()) {
    issues.push({
      code: 'missing_description',
      severity: 'warning',
      message: 'Custom meta description not set (auto-generated default is active).',
    });
  } else if (product.seoDescription.trim().length > 165) {
    issues.push({
      code: 'long_description',
      severity: 'warning',
      message: `Meta description is ${product.seoDescription.trim().length} chars (aim for 120–160).`,
    });
  }

  if (!product.description?.trim()) {
    issues.push({
      code: 'missing_product_desc',
      severity: 'warning',
      message: 'Product description is empty — reduces ranking and snippet quality.',
    });
  }

  const effectiveSlug = slugifySeo(product.seoSlug?.trim() || product.title || '');
  if (effectiveSlug) {
    const dupCount = allProducts.filter(
      (p) =>
        p.id !== product.id &&
        slugifySeo(p.seoSlug?.trim() || p.title || '') === effectiveSlug
    ).length;
    if (dupCount > 0) {
      issues.push({
        code: 'duplicate_slug',
        severity: 'error',
        message: `URL slug "${effectiveSlug}" conflicts with ${dupCount} other product(s).`,
      });
    }
  }

  const hasPhoto = (product.images ?? []).some((i) => !i.isSpecCard && i.url?.trim());
  if (!hasPhoto) {
    issues.push({
      code: 'missing_image',
      severity: 'error',
      message: 'Product has no primary image (excluded from Google/Meta feeds).',
    });
  }
  const hasAlt =
    Boolean(product.imageAlt?.trim()) ||
    (product.images ?? []).some((i) => !i.isSpecCard && i.alt?.trim());
  if (!hasAlt) {
    issues.push({
      code: 'missing_alt',
      severity: 'warning',
      message: 'Primary image ALT text is missing.',
    });
  }

  if (product.canonicalUrl?.trim() && !isSafeHttpOrRelativeUrl(product.canonicalUrl.trim())) {
    issues.push({
      code: 'invalid_canonical',
      severity: 'error',
      message: 'Canonical URL must start with https://, http://, or /.',
    });
  }

  if (hiddenCategories.includes(product.category) || product.isIndexable === false) {
    issues.push({
      code: 'not_indexed',
      severity: 'warning',
      message: 'Hidden category or noindex enabled — excluded from sitemap.',
    });
  }

  return issues;
}

export interface HeadMetaPayload {
  title: string;
  description: string;
  canonicalUrl: string;
  robots: string;
  ogType?: 'website' | 'product' | 'article';
  ogImage?: string;
  siteName: string;
  gscVerificationCode?: string;
  jsonLdBlocks?: unknown[];
  fallbackHtml?: string;
}

/**
 * Safely injects dynamic SEO tags, JSON-LD structured data, and crawlable semantic HTML
 * into the built SPA index.html template without mutating layout or breaking hydration.
 */
export function injectSeoIntoHtml(html: string, meta: HeadMetaPayload): string {
  const safeTitle = escapeHtml(meta.title);
  const safeDesc = escapeHtml(meta.description);
  const safeCanon = escapeHtml(meta.canonicalUrl);
  const safeRobots = escapeHtml(meta.robots);
  const safeSite = escapeHtml(meta.siteName || 'Erisbd.store');
  const safeOgType = escapeHtml(meta.ogType || 'website');
  const safeImg = meta.ogImage ? escapeHtml(meta.ogImage) : '';

  const tags = [
    `<meta name="description" content="${safeDesc}" />`,
    `<meta name="robots" content="${safeRobots}" />`,
    `<link rel="canonical" href="${safeCanon}" />`,
    `<meta property="og:site_name" content="${safeSite}" />`,
    `<meta property="og:type" content="${safeOgType}" />`,
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDesc}" />`,
    `<meta property="og:url" content="${safeCanon}" />`,
    safeImg ? `<meta property="og:image" content="${safeImg}" />` : '',
    `<meta name="twitter:card" content="${safeImg ? 'summary_large_image' : 'summary'}" />`,
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDesc}" />`,
    safeImg ? `<meta name="twitter:image" content="${safeImg}" />` : '',
    meta.gscVerificationCode?.trim()
      ? `<meta name="google-site-verification" content="${escapeHtml(meta.gscVerificationCode.trim())}" />`
      : '',
    ...(meta.jsonLdBlocks ?? []).map(
      (block) => `<script type="application/ld+json" data-eris-ssr="true">${safeJsonLd(block)}</script>`
    ),
  ]
    .filter(Boolean)
    .join('\n    ');

  let out = html;
  // Replace existing <title>
  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  // Remove existing static meta description / og / twitter / canonical / robots tags to prevent duplicates
  out = out.replace(/\s*<meta\s+(?:name|property)=["'](?:description|robots|og:[^"']+|twitter:[^"']+|google-site-verification)["'][^>]*\/?>/gi, '');
  out = out.replace(/\s*<link\s+rel=["']canonical["'][^>]*\/?>/gi, '');
  out = out.replace(/\s*<script\s+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi, '');

  // Inject dynamic tags right before </head>
  out = out.replace(/<\/head>/i, `    ${tags}\n  </head>`);

  // Inject crawlable semantic HTML inside empty #root (replaced on React mount)
  if (meta.fallbackHtml) {
    out = out.replace(
      /<div\s+id=["']root["']\s*><\/div>/i,
      `<div id="root">${meta.fallbackHtml}</div>`
    );
  }

  return out;
}

export function buildProductFallbackHtml(params: {
  product: Product;
  storeName: string;
  origin: string;
  related?: Product[];
}): string {
  const { product, storeName, origin, related = [] } = params;
  const cleanOrigin = normalizeCanonicalOrigin(origin);
  const img = product.images?.find((i) => !i.isSpecCard && i.url);
  const imgUrl = img ? toAbsoluteUrl(img.url, cleanOrigin) : undefined;
  const catUrl = `${cleanOrigin}${buildCategoryPath(product.category)}`;
  const isPreOrder = Boolean(product.isPreOrder) || product.category === 'Pre-Order Products';
  const stockLabel = isPreOrder
    ? 'Pre-Order (৳200 Advance)'
    : Number(product.stock) > 0 || product.allowBackorders
    ? 'In Stock'
    : 'Out of Stock';

  return `
    <main style="max-width:960px;margin:0 auto;padding:24px;font-family:system-ui,sans-serif;color:#171717;">
      <nav aria-label="Breadcrumb" style="font-size:13px;color:#525252;margin-bottom:16px;">
        <a href="${escapeHtml(cleanOrigin)}/">Home</a> /
        <a href="${escapeHtml(catUrl)}">${escapeHtml(product.category)}</a> /
        <span>${escapeHtml(product.title)}</span>
      </nav>
      <h1>${escapeHtml(product.title)}</h1>
      <p><strong>Price:</strong> ৳${Math.round(Number(product.price) || 0).toLocaleString('en-US')} BDT · <strong>Availability:</strong> ${escapeHtml(stockLabel)}</p>
      ${product.sku ? `<p><strong>SKU:</strong> ${escapeHtml(product.sku)}</p>` : ''}
      ${imgUrl ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(generateDefaultImageAlt(product))}" style="max-width:480px;width:100%;height:auto;" />` : ''}
      <p>${escapeHtml(product.description || product.subtitle || '')}</p>
      ${
        related.length > 0
          ? `<section><h2>Related Products</h2><ul>${related
              .slice(0, 6)
              .map(
                (r) =>
                  `<li><a href="${escapeHtml(`${cleanOrigin}${buildCanonicalProductPath(r)}`)}">${escapeHtml(r.title)}</a> — ৳${Math.round(Number(r.price) || 0).toLocaleString('en-US')}</li>`
              )
              .join('')}</ul></section>`
          : ''
      }
      <p><a href="${escapeHtml(cleanOrigin)}/">Browse all products at ${escapeHtml(storeName)}</a></p>
    </main>
  `.trim();
}

export function buildCategoryFallbackHtml(params: {
  category: ProductCategory;
  description: string;
  products: Product[];
  storeName: string;
  origin: string;
}): string {
  const { category, description, products, storeName, origin } = params;
  const cleanOrigin = normalizeCanonicalOrigin(origin);
  return `
    <main style="max-width:960px;margin:0 auto;padding:24px;font-family:system-ui,sans-serif;color:#171717;">
      <nav aria-label="Breadcrumb" style="font-size:13px;color:#525252;margin-bottom:16px;">
        <a href="${escapeHtml(cleanOrigin)}/">Home</a> / <span>${escapeHtml(category)}</span>
      </nav>
      <h1>${escapeHtml(category)} — ${escapeHtml(storeName)}</h1>
      <p>${escapeHtml(description)}</p>
      <ul>
        ${products
          .slice(0, 48)
          .map(
            (p) =>
              `<li><a href="${escapeHtml(`${cleanOrigin}${buildCanonicalProductPath(p)}`)}">${escapeHtml(p.title)}</a> — ৳${Math.round(Number(p.price) || 0).toLocaleString('en-US')} BDT</li>`
          )
          .join('')}
      </ul>
    </main>
  `.trim();
}

export function buildAboutFallbackHtml(params: {
  about: AboutContent;
  storeName: string;
  origin: string;
}): string {
  const cleanOrigin = normalizeCanonicalOrigin(params.origin);
  return `
    <main style="max-width:960px;margin:0 auto;padding:24px;font-family:system-ui,sans-serif;color:#171717;">
      <nav aria-label="Breadcrumb" style="font-size:13px;color:#525252;margin-bottom:16px;">
        <a href="${escapeHtml(cleanOrigin)}/">Home</a> / <span>About Us</span>
      </nav>
      <h1>${escapeHtml(params.about.headline || `About ${params.storeName}`)}</h1>
      <p>${escapeHtml(params.about.subheadline || '')}</p>
      ${(params.about.sections ?? [])
        .map(
          (s) =>
            `<section><h2>${escapeHtml(s.title)}</h2><p>${escapeHtml(s.body)}</p></section>`
        )
        .join('')}
    </main>
  `.trim();
}

export function buildSitemapXml(params: {
  origin: string;
  products: Product[];
  hiddenCategories?: string[];
  aboutPublished?: boolean;
  aboutUpdatedAt?: string;
  categoryMeta?: Record<string, CategorySeoMeta>;
}): string {
  const cleanOrigin = normalizeCanonicalOrigin(params.origin);
  const hiddenSet = new Set(params.hiddenCategories ?? []);
  const seen = new Set<string>();
  const urls: Array<{ loc: string; lastmod?: string; changefreq?: string; priority?: string }> = [];

  const pushUrl = (entry: { loc: string; lastmod?: string; changefreq?: string; priority?: string }) => {
    const clean = entry.loc.trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    urls.push({ ...entry, loc: clean });
  };

  pushUrl({ loc: `${cleanOrigin}/`, changefreq: 'daily', priority: '1.0' });

  if (params.aboutPublished !== false) {
    pushUrl({
      loc: `${cleanOrigin}/about`,
      lastmod: formatIsoDate(params.aboutUpdatedAt),
      changefreq: 'monthly',
      priority: '0.6',
    });
  }

  // Visible, non-empty, indexable category pages
  for (const cat of ALL_PUBLIC_CATEGORIES) {
    if (hiddenSet.has(cat)) continue;
    if (params.categoryMeta?.[cat]?.isIndexable === false) continue;
    const catProducts = params.products.filter((p) => {
      if (p.isIndexable === false) return false;
      const isPre = Boolean(p.isPreOrder) || p.category === 'Pre-Order Products';
      if (cat === 'Pre-Order Products') return isPre;
      if (cat === 'Trending Product') return Boolean(p.featured) || p.category === 'Trending Product';
      return !isPre && p.category === cat;
    });
    if (catProducts.length === 0) continue;
    pushUrl({
      loc: `${cleanOrigin}${buildCategoryPath(cat)}`,
      changefreq: 'daily',
      priority: '0.8',
    });
  }

  // Published, indexable products
  for (const product of params.products) {
    if (!product.id || !product.title) continue;
    if (product.isIndexable === false) continue;
    if (product.category && hiddenSet.has(product.category)) continue;
    pushUrl({
      loc: resolveProductCanonicalUrl(product, cleanOrigin),
      lastmod: formatIsoDate(product.updatedAt || product.createdAt),
      changefreq: 'weekly',
      priority: '0.9',
    });
  }

  const body = urls
    .map((u) =>
      [
        '  <url>',
        `    <loc>${escapeXml(u.loc)}</loc>`,
        u.lastmod ? `    <lastmod>${escapeXml(u.lastmod)}</lastmod>` : '',
        u.changefreq ? `    <changefreq>${u.changefreq}</changefreq>` : '',
        u.priority ? `    <priority>${u.priority}</priority>` : '',
        '  </url>',
      ]
        .filter(Boolean)
        .join('\n')
    )
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    body,
    '</urlset>',
  ].join('\n');
}

function formatIsoDate(raw?: string): string | undefined {
  if (!raw) return undefined;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toISOString().slice(0, 10);
}

export function buildRobotsTxt(origin: string): string {
  const cleanOrigin = normalizeCanonicalOrigin(origin);
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /api/orders/',
    'Disallow: /api/meta-capi',
    '',
    `Sitemap: ${cleanOrigin}/sitemap.xml`,
    '',
  ].join('\n');
}
