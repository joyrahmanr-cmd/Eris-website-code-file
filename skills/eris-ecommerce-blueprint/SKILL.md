---
name: eris-ecommerce-blueprint
description: Complete blueprint for building Bangladesh-ready multi-category e-commerce websites deployed on Cloudflare Pages with Supabase, Meta Pixel + Conversions API + Product Catalog Feed, courier tracking, and hidden admin panel. Use whenever the user asks to build a new e-commerce store or online shop matching their preferred style and architecture.
---

# E-Commerce Storefront Blueprint (Cloudflare Pages + Supabase + Meta)

Follow this specification whenever the user asks to build a new e-commerce website. Replace all `<PLACEHOLDER>` values with the new store's brand and credentials. **Never hardcode API keys, access tokens, or passwords in source files or client bundles.**

## 1. Visual Design & Brand Language
- **Theme:** Clean, crisp white storefront (`#FFFFFF` / `#FAFAFA`), dark neutral text (`#171717`).
- **Accent colors:** Primary pine green `#16423C`, WhatsApp / success green `#15803D`.
- **Typography:** Clean pairing (`DM Sans` UI/body, `Fraunces` editorial headings, `IBM Plex Mono` order IDs/SKUs/codes).
- **Buttons:** Keep **Add to Cart** buttons clean without a bag icon. Keep **Order on WhatsApp** prominent in `#15803D`.
- **Header & Footer:**
  - **Never show an `Admin` link** in the header or footer (admin is accessed directly via `/admin`).
  - Footer includes: Social icons (Facebook, Instagram, TikTok), payment trust badges (**bKash**, **Nagad**, **Cash on Delivery**), **24/7 Support phone**, store location, and **Policy links** (`Privacy Policy`, `Terms`, `Return Policy`) opening a clean modal.
  - Keep UI free of telemetry, system logs, or developer status badges.

## 2. Core Tech Stack & Deployment
- **Frontend:** React + Vite + Tailwind CSS v4 + TypeScript.
- **Database & Storage:** Supabase (Postgres with Row Level Security + `product-images` public read / admin-only write storage bucket).
- **Hosting:** **Cloudflare Pages**
  - Build command: `npm run build`
  - Output directory: `dist`
  - **Required SPA fallback:** `public/_redirects` containing `/* /index.html 200` so direct refreshes on `/admin` and `/product/...` do not 404.
  - **Serverless backend parity:** Mirror every `/api/*` Express route (`server.ts` for local preview) inside `/functions/api/*` using native Web APIs (`Request`, `Response`, `fetch`, `crypto.subtle`) with zero Node-only dependencies:
    - `functions/api/meta-capi.ts` — Meta Conversions API proxy
    - `functions/api/meta-catalog.ts` — Live Meta Product Catalog RSS/XML feed
    - `functions/api/orders/notify.ts` — Order email/WhatsApp notifications (`Resend`, WhatsApp Cloud API, CallMeBot)
    - `functions/api/orders/notify-status.ts` — Notification provider status check

## 3. Storefront Features & Bangladesh Checkout
- **Categories:** Multi-category catalog (default example: `Trending Product`, `Combo Offer`, `T-Shirt`, `Bags`, `Jewelry`, `Lifestyle Product`, `Electronic Gadget`, `Toy`), stored as unrestricted `text` on `products.category`.
- **Hidden Categories:** `store_settings.hidden_categories` (`jsonb`) toggleable from `/admin` (Visible / Hidden). Exclude hidden categories everywhere on the storefront (catalog, "You May Also Like", and `/api/meta-catalog`).
- **Product Variants & Color Options:**
  - **Color Options** (`color_options` `jsonb`): swatch name + hex code.
  - **Variety / Size / Option** (`variants` `jsonb`): label, SKU suffix, stock, optional `colorHex`.
  - Use composite React keys (e.g., `${item.productId}-${item.variantId}-${item.selectedColor || ''}-${idx}`) so multi-color orders never clash.
  - Always include empty-image fallbacks in Cart Drawer and Checkout Modal.
- **Shareable Product URLs:** `/product/<slug>--<id>` with History API navigation, `popstate` handling, deep-link `ViewContent` tracking after async Supabase hydration, and **Copy Link** buttons on both the Product Detail Page and Admin Products table.
- **Checkout & Delivery:**
  - Bangladesh 8 divisions & 64 districts, **Inside Dhaka** / **Outside Dhaka** delivery fee logic + free delivery threshold.
  - Payment options: **Cash on Delivery (COD)**, **bKash**, **Nagad** (with optional TrxID), plus **Order on WhatsApp**.
  - Coupon code validation (reset/sync applied coupon cleanly on Checkout Modal open/close).
  - **Fake/seed orders:** Start clean (`INITIAL_ORDERS = []`).
  - **Collision-free Order IDs:** Because `orders` is RLS-locked from anonymous visitors, **never** use sequential `ER-1001` IDs derived from client state. Generate unique, short, phone-readable IDs (e.g., `ER-8K29Q4` using timestamp base36 + `crypto.getRandomValues`).
  - Always check `dhakaDeliveryFee == null` (never `!value`) when merging settings so intentional `0` values persist.
- **Order Tracking & Courier Info:**
  - Safe public `track_order(p_query text)` Postgres `security definer` RPC returning order status, items, totals, first name, **`courier_name`**, and **`tracking_code`** without exposing full customer phone/address.
  - Note: when changing `track_order` return columns, `drop function if exists public.track_order(text);` before recreating and re-`grant execute`.
  - Admin supports courier selection (`Steadfast`, `Pathao`, `RedX`, `Sundarban`, `Other`) + tracking code + customer WhatsApp copy message.
  - Public **Track Order** modal displays a courier & tracking banner with 1-click **Copy** button.

## 4. Admin Panel (`/admin`)
- Hidden from header/footer; protected by Supabase Auth (`is_admin()` RPC against `public.admin_users` allowlist) when Supabase is connected, with configurable PIN fallback only for local unconfigured preview.
- Keep Supabase Auth sessions in memory (`persistSession: false`).
- Tabs: **Overview**, **Orders** (CSV export, status, courier & tracking), **Products** (CRUD, color/variant builders, Supabase Storage image upload, CSV import/template, Copy Link), **Coupons**, **Settings** (store info, hero slides, category visibility toggles, delivery fees including `৳0` support, bKash/Nagad numbers, **Meta Product Catalog Feed** card with 1-click Copy Feed URL).

## 5. Meta (Facebook) Pixel, Conversions API & Catalog Feed
- **Browser Pixel (`src/lib/metaPixel.ts`):**
  - Public ID only via `VITE_META_PIXEL_ID`.
  - Official Meta `arguments` queue signature for `fbq`.
  - Tracks: `PageView`, `ViewContent`, `Search`, `AddToCart`, `InitiateCheckout`, `Purchase`, `Contact`.
  - Skip tracking when on `/admin`.
  - Deduplicate every event with a shared `event_id` sent to both browser Pixel and `/api/meta-capi`.
- **Conversions API (`/api/meta-capi`):**
  - Server-side secret `META_CAPI_ACCESS_TOKEN` (never `VITE_`-prefixed, never committed, never printed).
  - SHA-256 hash normalized PII (`ph` with `88` BD prefix, `fn`, `ln`, `ct`, `st`, `country`).
  - Pass real client IP (`CF-Connecting-IP` / `X-Forwarded-For`), User-Agent, `_fbp`, and `_fbc`.
  - Validate event name against allowlist and numeric `pixelId` regex; use fixed `https://graph.facebook.com/v21.0/${pixelId}/events` host.
- **Product Catalog Feed (`/api/meta-catalog`):**
  - Live RSS/XML feed (`xmlns:g="http://base.google.com/ns/1.0"`), `Cache-Control: public, max-age=300`.
  - XML-escape every field; allow only `http:`/`https:` image URLs; exclude `hidden_categories`.
  - **Content ID alignment:** Use `product.sku || product.id` for both Pixel `content_ids` and XML `<g:id>` so Dynamic Retargeting matches automatically.
  - Link `<g:link>` to `/product/<slug>--<id>`. Support `<g:sale_price>` and `<g:color>`.
  - Once deployed, owner pastes `https://<DOMAIN>/api/meta-catalog` into **Meta Commerce Manager → Data Sources → Data Feed**.

## 6. Environment Variables Template (`.env.example`)
Keep `.env` gitignored (`.env*` + `!.env.example`) and never expose real secrets:
- Public browser (`VITE_*`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_META_PIXEL_ID`
- Server-only secrets: `META_PIXEL_ID`, `META_CAPI_ACCESS_TOKEN`, `META_TEST_EVENT_CODE` (testing only—remove for prod)
- Optional order alerts: `RESEND_API_KEY`, `ORDER_NOTIFY_EMAIL`, `ORDER_NOTIFY_FROM`, `ADMIN_WHATSAPP_NUMBER`, `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `CALLMEBOT_API_KEY`

## 7. Pre-Launch Verification Checklist
1. `npm run build` (`vite build`) and `tsc --noEmit` pass with zero errors.
2. Client `dist/` contains zero server-side secrets (`META_CAPI_ACCESS_TOKEN`, service keys, SMTP/API keys).
3. `dist/_redirects` exists with `/* /index.html 200`.
4. All `/api/*` fetches check `content-type` includes `application/json` before parsing.
5. Supabase checks: `products` (incl. `color_options`), `store_settings` (incl. `hidden_categories`), `coupons`, `reviews`, `product-images` bucket return HTTP `200`; `orders` blocks anon SELECT (`401`); `track_order` RPC returns `courier_name` and `tracking_code`.
6. Cloudflare Pages checks: `/api/meta-capi/status` returns `{"configured":true,...}`, `/api/meta-catalog` returns HTTP `200` valid RSS XML, and `/api/orders/notify-status` returns valid JSON.
