# SEO Implementation Audit — Erisbd.store

## 1. Executive Summary
This repository is a production React 19 + Vite 8 + Tailwind CSS v4 single-page e-commerce application (`Erisbd.store`) paired with:
- **Node.js / Express backend** (`server.ts`, port `3000`) for local dev and Node production serving.
- **Cloudflare Pages Functions** (`functions/api/*`) for serverless edge endpoints (`meta-capi.ts`, `meta-catalog.ts`, `orders/notify.ts`, `orders/notify-status.ts`).
- **Supabase** for PostgreSQL data (`products`, `orders`, `coupons`, `reviews`, `store_settings`, `about_content`, `admin_users`), Auth, and Storage (`product-images` bucket).
- **Package manager**: `bun.lock` present (also compatible with `npm`).

The app currently has good Meta Pixel + CAPI + catalog feed plumbing, clean product titles, and a basic static `index.html`, **but lacks server-side metadata injection, XML sitemap, `robots.txt`, structured data (JSON-LD), real HTTP 404 status codes for missing products, SEO database fields, category routes, Admin SEO controls, GA4 e-commerce tracking, and multiple-`<h1>` hygiene.**

---

## 2. Detected Architecture Inventory

| Area | Finding |
|---|---|
| Frontend framework | React `19.0.1` + TypeScript (`~7.0.2` in devDeps) |
| Bundler & Styling | Vite `8.3.0`, `@vitejs/plugin-react`, `@tailwindcss/vite` `4.3.3` |
| Entry point | `index.html` → `src/main.tsx` → `src/App.tsx` |
| Routing architecture | Client-side History API (`window.history.pushState` / `popstate`). Routes: `/`, `/product/<slug>--<id>`, `/about`, `/admin` (`#/admin` supported). |
| Rendering strategy | Client-side rendering (CSR / SPA). Raw HTTP HTML returned by Express/Cloudflare is identical static `index.html` for all routes. |
| API architecture | Dual mirror: Express routes in `server.ts` + Cloudflare Pages Functions in `functions/api/*`. |
| Wrangler config | No `wrangler.toml` / `wrangler.jsonc` present in repo (deployed via Cloudflare dashboard + `functions/`). Do not introduce conflicting Wrangler config. |
| Build & start commands | `npm run dev` (`tsx server.ts`), `npm run build` (`vite build`), `npm run start` (`node server.ts`), `npm run lint` (`tsc --noEmit`). |
| Environment variables | `.env.example` defines `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_META_PIXEL_ID`, server-only `META_CAPI_ACCESS_TOKEN`, email/WhatsApp notification keys, `APP_URL`, `GEMINI_API_KEY`. |
| Supabase client | `src/lib/supabase.ts` using `@supabase/supabase-js` `2.121.0` with public publishable/anon key. |
| Database schema | `supabase/schema.sql` + `supabase/migrations/001_feature_update.sql`. Tables: `admin_users`, `products`, `orders`, `coupons`, `reviews`, `store_settings`, `about_content`. |
| Product columns | `id`, `sku`, `title`, `subtitle`, `category`, `price`, `compare_at_price`, `stock`, `origin`, `fabric`, `description`, `size_guide_note`, `care_instructions`, `highlights`, `specs`, `variants`, `color_options`, `images`, `featured`, `tag`, `created_at`, plus migration cols `is_preorder`, `low_stock_threshold`, `allow_backorders`. **No SEO columns yet.** |
| Category model | Category is a `text` column on `products` (no separate `categories` table). Visibility controlled by `store_settings.hidden_categories`. |
| Image storage | Supabase Storage bucket `product-images` (public read, admin-only write, 5 MB limit, `jpeg/png/webp/gif`). Also supports local bundled `/src/assets/images/*`. |
| Auth & permissions | Supabase Auth + `admin_users` allowlist + `public.is_admin()` RLS policy across all mutations. Public anon `SELECT` allowed on `products`, `coupons` (active), `reviews`, `store_settings`, `about_content`. Orders block anon `SELECT`. |
| Existing SEO metadata | Static `<title>`, `<meta name="description">`, `og:title`, `og:description`, `og:type`, `twitter:card` in `index.html`. No dynamic per-route metadata, no canonical link, no JSON-LD, no `robots` meta. |
| Existing sitemap / robots | **Missing.** Neither `/sitemap.xml` nor `/robots.txt` exists. |
| Existing caching | `/api/meta-catalog` sends `Cache-Control: public, max-age=300`. Static assets default. No HTML route caching or `X-Robots-Tag` rules. |

---

## 3. Existing vs Missing SEO Functionality

### Present
- Descriptive static homepage `<title>` and `<meta name="description">` in `index.html`.
- Existing SEO-friendly product slug format `/product/<slug>--<id>` (used by storefront and Meta Ads catalog feed).
- Clean `<html lang="en">` and semantic `<main>`, `<article>`, `<section>`, `<header>`, `<footer>` landmarks.
- Meta Pixel & Conversions API (`/api/meta-capi`) and Meta Product Catalog RSS feed (`/api/meta-catalog`).
- `loading="eager"` on active PDP image and `loading="lazy"` on below-the-fold catalog cards.

### Missing / Issues Found
1. **No dynamic metadata** — Every product, category, `/about`, and `/admin` page shares the exact same static `<title>`, description, OG tags, and lacks `<link rel="canonical">`.
2. **No XML sitemap (`/sitemap.xml`)** or **`/robots.txt`**.
3. **No server-rendered HTML / meta injection** — Search crawlers and social link scrapers requesting `/product/...` or `/categories/...` receive an empty `<div id="root"></div>` with generic homepage tags.
4. **No HTTP 404 status for missing products** — Unknown `/product/...` URLs return HTTP 200 with homepage fallback.
5. **No JSON-LD structured data** (`Organization`, `WebSite`, `Product`, `Offer`, `AggregateRating`, `BreadcrumbList`, `CollectionPage`).
6. **Multiple `<h1>` headings on homepage** — `Hero.tsx` renders an `<h1>` inside *every* carousel slide simultaneously in the DOM. Only the active/first slide should render `<h1>`.
7. **Missing explicit `width`/`height` and `fetchPriority="high"`** on hero/product images in `Hero.tsx` and `ProductMedia.tsx`, affecting CLS and LCP.
8. **No SEO-friendly category routes** (`/categories/<slug>`) — Category tabs only filter React state without updating URLs or metadata.
9. **No SEO columns in Supabase** (`seo_title`, `seo_description`, `seo_slug`, `image_alt`, `canonical_url`, `is_indexable`, `updated_at`) and no `store_settings.seo_meta` for category SEO / GA4 / Search Console verification.
10. **No Admin SEO editor or SEO overview dashboard**.
11. **No optional Google Analytics 4 (`gtag.js`) e-commerce tracking** (`view_item`, `view_item_list`, `select_item`, `add_to_cart`, `remove_from_cart`, `begin_checkout`, `purchase`).
12. **No dedicated Google Merchant Center feed endpoint** (`/api/google-feed`) with `preorder` / `in stock` / `out of stock` availability.
13. **No `X-Robots-Tag: noindex, nofollow`** on `/admin` or private API routes, and no baseline security headers on HTML responses.
14. **Deleted `public/_redirects`** (flagged in snapshot awareness from an earlier session) — Cloudflare Pages SPA fallback routing must be handled cleanly via `functions/_middleware.ts`.

---

## 4. Security & Performance Considerations
- **Keep RLS strict**: Public SEO routes (`sitemap.xml`, HTML middleware, `/api/google-feed`) read *only* public catalog/settings/about rows using the existing publishable/anon key. Never use or expose `service_role` keys.
- **No XSS in HTML/JSON-LD injection**: All dynamic values injected into `<head>`, fallback HTML, XML, and `<script type="application/ld+json">` must be strictly escaped (`escapeHtml`, `escapeXml`, and escaping `<` as `\u003c` inside JSON-LD script blocks).
- **Safe URLs only**: Canonical URLs, product images, and redirects must validate `http:` / `https:` or safe relative `/` paths.
- **No public caching of private routes**: `/admin`, `/api/orders/*`, `/api/meta-capi`, and any authenticated traffic must emit `Cache-Control: no-store`. Public SEO pages/sitemaps/feeds may use `public, max-age=300, s-maxage=300`.
- **Database indexes**: Add btree indexes on `products (seo_slug)`, `products (category, is_indexable)`, and `products (updated_at desc)` for fast sitemap & slug queries.

---

## 5. Recommended Implementation Approach (Minimal, Zero-Breakage)
1. **Shared pure-TS SEO engine (`src/lib/seo.ts`)** — Zero runtime dependencies; shared by client SPA, Node Express (`server.ts`), and Cloudflare Pages Functions (`functions/*`).
2. **Backward-compatible DB migration (`supabase/migrations/002_seo_engine.sql`)** — Adds optional SEO columns + `updated_at` trigger + indexes to `products` and `seo_meta` jsonb to `store_settings`. All code works seamlessly with fallback defaults even before the migration is executed.
3. **Edge & Server SEO endpoints**:
   - `functions/sitemap.xml.ts` + `server.ts` `/sitemap.xml`
   - `functions/robots.txt.ts` + `server.ts` `/robots.txt`
   - `functions/api/google-feed.ts` + `server.ts` `/api/google-feed`
   - `functions/_middleware.ts` + `server.ts` HTML meta/JSON-LD/semantic-fallback injection, real HTTP 404 for missing products/categories, `noindex` on `/admin`, and security headers.
4. **Preserve existing URLs** (`/product/<slug>--<id>` continues to return HTTP 200 and remains primary canonical to protect existing Facebook Ads and indexed links) while also supporting `/products/<seo_slug>` and `/categories/<slug>`.
5. **GA4 optional e-commerce integration (`src/lib/analytics.ts`)** with duplicate-purchase guard.
6. **Admin SEO Overview tab (`src/components/SeoOverviewAdmin.tsx`)** + SEO editor fields in the existing Product Editor modal.
7. **On-page SEO & Core Web Vitals polish** in `Hero.tsx` (single `<h1>` + `fetchPriority`), `ProductMedia.tsx` (`width`/`height`/`decoding`/`fetchPriority` + ALT fallback), `ProductDetailPage.tsx` (real clickable `<nav aria-label="Breadcrumb">`), and `CatalogSection.tsx` (GA4 list/select events + category links).

---

## 6. Files Planned to Create / Modify
### Create
- `SEO_IMPLEMENTATION_AUDIT.md` (this file)
- `SEO_IMPLEMENTATION_REPORT.md`
- `supabase/migrations/002_seo_engine.sql`
- `src/lib/seo.ts`
- `src/lib/analytics.ts`
- `src/components/SeoOverviewAdmin.tsx`
- `functions/_middleware.ts`
- `functions/sitemap.xml.ts`
- `functions/robots.txt.ts`
- `functions/api/google-feed.ts`
- `public/robots.txt`

### Modify
- `src/types.ts`
- `src/lib/supabase.ts`
- `src/utils/store.ts`
- `src/components/Hero.tsx`
- `src/components/ProductMedia.tsx`
- `src/components/ProductDetailPage.tsx`
- `src/components/CatalogSection.tsx`
- `src/components/AdminPanel.tsx`
- `src/App.tsx`
- `server.ts`
- `index.html`
- `.env.example`

### Potential Breaking Changes
- **None.** Existing `/product/<slug>--<id>`, `/about`, `/admin`, `/api/*`, cart, checkout, pre-order, bKash verification, and Supabase RLS policies remain completely intact.
