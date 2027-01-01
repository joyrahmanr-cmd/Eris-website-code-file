import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  CATEGORY_DEFAULT_DESCRIPTIONS,
  buildAboutFallbackHtml,
  buildBreadcrumbJsonLd,
  buildCategoryFallbackHtml,
  buildCategoryPath,
  buildCollectionPageJsonLd,
  buildOrganizationJsonLd,
  buildProductFallbackHtml,
  buildProductJsonLd,
  buildRobotsTxt,
  buildSitemapXml,
  buildWebSiteJsonLd,
  escapeXml,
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
} from './src/lib/seo.ts';
import type { AboutContent, Product, ProductCategory, Review, StoreSettings } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface NotifyOrderItem {
  title: string;
  variantLabel: string;
  sku: string;
  price: number;
  quantity: number;
}

interface NotifyOrderPayload {
  id: string;
  customerName: string;
  phone: string;
  division: string;
  district: string;
  address: string;
  deliveryZone: string;
  paymentMethod: string;
  trxId?: string;
  note?: string;
  items: NotifyOrderItem[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  deliveryFee: number;
  total: number;
  createdAt: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatBDT(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `৳${safe.toLocaleString('en-US')}`;
}

function sanitizePhoneDigits(raw: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.startsWith('01') && digits.length === 11) return `88${digits}`;
  return digits;
}

function isGmailSmtpConfigured(): boolean {
  return Boolean(process.env.GMAIL_APP_PASSWORD);
}

function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

function isWhatsAppCloudConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_CLOUD_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

function isCallMeBotConfigured(): boolean {
  return Boolean(process.env.CALLMEBOT_API_KEY);
}

function buildOrderTextSummary(order: NotifyOrderPayload, storeName: string): string {
  const itemLines = order.items.map(
    (item, i) =>
      `${i + 1}. ${item.title} (${item.variantLabel}) x${item.quantity} - ${formatBDT(item.price * item.quantity)}`
  );

  return [
    `New Order on ${storeName} — #${order.id}`,
    `Customer: ${order.customerName}`,
    `Phone: ${order.phone}`,
    `Address: ${order.address}, ${order.district}, ${order.division} (${order.deliveryZone})`,
    `Payment: ${order.paymentMethod}${order.trxId ? ` | TrxID: ${order.trxId}` : ''}`,
    ``,
    `Items:`,
    ...itemLines,
    ``,
    `Subtotal: ${formatBDT(order.subtotal)}`,
    order.discount > 0
      ? `Discount${order.couponCode ? ` (${order.couponCode})` : ''}: -${formatBDT(order.discount)}`
      : null,
    `Delivery: ${order.deliveryFee === 0 ? 'Free' : formatBDT(order.deliveryFee)}`,
    `Total: ${formatBDT(order.total)}`,
    order.note ? `Note: ${order.note}` : null,
  ]
    .filter((line) => line !== null)
    .join('\n');
}

function buildOrderHtmlEmail(order: NotifyOrderPayload, storeName: string): string {
  const rows = order.items
    .map(
      (item) => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5e5e5;">
          <strong>${escapeHtml(item.title)}</strong><br/>
          <span style="color:#666;font-size:12px;">${escapeHtml(item.variantLabel)} · ${escapeHtml(item.sku)}</span>
        </td>
        <td style="padding:8px 12px;border-bottom:1px solid #e5e5e5;text-align:center;">${Number(item.quantity)}</td>
        <td style="padding:8px 0;border-bottom:1px solid #e5e5e5;text-align:right;white-space:nowrap;">${formatBDT(item.price * item.quantity)}</td>
      </tr>`
    )
    .join('');

  return `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:580px;margin:0 auto;color:#111;padding:24px;border:1px solid #e5e5e5;border-radius:8px;">
      <p style="margin:0;color:#C84C18;font-size:12px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;">${escapeHtml(storeName)} · New Order</p>
      <h1 style="margin:6px 0 18px;font-size:24px;">Order #${escapeHtml(order.id)}</h1>

      <table style="width:100%;font-size:13px;background:#fafafa;padding:12px;border-radius:6px;margin-bottom:18px;">
        <tr><td style="color:#666;padding:3px 0;width:110px;">Customer</td><td><strong>${escapeHtml(order.customerName)}</strong></td></tr>
        <tr><td style="color:#666;padding:3px 0;">Phone</td><td>${escapeHtml(order.phone)}</td></tr>
        <tr><td style="color:#666;padding:3px 0;">Address</td><td>${escapeHtml(order.address)}, ${escapeHtml(order.district)}, ${escapeHtml(order.division)} (${escapeHtml(order.deliveryZone)})</td></tr>
        <tr><td style="color:#666;padding:3px 0;">Payment</td><td>${escapeHtml(order.paymentMethod)}${order.trxId ? ` · TrxID: <code>${escapeHtml(order.trxId)}</code>` : ''}</td></tr>
        ${order.note ? `<tr><td style="color:#666;padding:3px 0;">Note</td><td>${escapeHtml(order.note)}</td></tr>` : ''}
      </table>

      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        <thead>
          <tr style="border-bottom:1px solid #111;text-align:left;">
            <th style="padding:6px 0;">Item</th>
            <th style="padding:6px 12px;text-align:center;">Qty</th>
            <th style="padding:6px 0;text-align:right;">Amount</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>

      <div style="margin-top:16px;font-size:13px;text-align:right;">
        <p style="margin:4px 0;color:#555;">Subtotal: ${formatBDT(order.subtotal)}</p>
        ${order.discount > 0 ? `<p style="margin:4px 0;color:#C84C18;">Discount: -${formatBDT(order.discount)}</p>` : ''}
        <p style="margin:4px 0;color:#555;">Delivery: ${order.deliveryFee === 0 ? 'Free' : formatBDT(order.deliveryFee)}</p>
        <p style="margin:10px 0 0;font-size:16px;font-weight:700;">Total: ${formatBDT(order.total)}</p>
      </div>
    </div>
  `;
}

async function sendEmailNotification(
  order: NotifyOrderPayload,
  storeName: string,
  fallbackRecipient?: string
): Promise<{ sent: boolean; provider: string; error?: string }> {
  const recipient = (
    process.env.ORDER_NOTIFY_EMAIL ||
    fallbackRecipient ||
    'joyrahmanr@gmail.com'
  ).trim();
  if (!recipient) {
    return { sent: false, provider: 'none', error: 'No recipient email configured' };
  }

  const subject = `[${storeName}] New Order #${order.id} — ${formatBDT(order.total)} (${order.paymentMethod})`;
  const text = buildOrderTextSummary(order, storeName);
  const html = buildOrderHtmlEmail(order, storeName);

  if (isGmailSmtpConfigured()) {
    const gmailUser = (process.env.GMAIL_USER || process.env.SMTP_USER || recipient).trim();
    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: {
        user: gmailUser,
        pass: process.env.GMAIL_APP_PASSWORD,
      },
    });
    const from = process.env.ORDER_NOTIFY_FROM || gmailUser;
    await transporter.sendMail({ from, to: recipient, subject, text, html });
    return { sent: true, provider: 'gmail-smtp' };
  }

  if (isSmtpConfigured()) {
    const port = Number(process.env.SMTP_PORT) || 465;
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
    const from = process.env.ORDER_NOTIFY_FROM || process.env.SMTP_USER;
    await transporter.sendMail({ from, to: recipient, subject, text, html });
    return { sent: true, provider: 'smtp' };
  }

  if (isResendConfigured()) {
    const from = process.env.ORDER_NOTIFY_FROM || 'orders@erisbd.store';
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [recipient], subject, text, html }),
    });
    if (!resp.ok) {
      const body = await resp.text();
      throw new Error(`Resend HTTP ${resp.status}: ${body}`);
    }
    return { sent: true, provider: 'resend' };
  }

  return { sent: false, provider: 'unconfigured', error: 'SMTP or RESEND_API_KEY not set' };
}

async function sendWhatsAppNotification(
  order: NotifyOrderPayload,
  storeName: string,
  fallbackNumber?: string
): Promise<{ sent: boolean; provider: string; error?: string }> {
  const target = sanitizePhoneDigits(
    process.env.ADMIN_WHATSAPP_NUMBER || fallbackNumber || '8801540663054'
  );
  if (!target) {
    return { sent: false, provider: 'none', error: 'No admin WhatsApp number configured' };
  }

  const message = buildOrderTextSummary(order, storeName);

  if (isWhatsAppCloudConfigured()) {
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const token = process.env.WHATSAPP_CLOUD_TOKEN;
    const resp = await fetch(`https://graph.facebook.com/v20.0/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: target,
        type: 'text',
        text: { body: message },
      }),
    });
    if (!resp.ok) {
      const body = await resp.text();
      throw new Error(`WhatsApp Cloud HTTP ${resp.status}: ${body}`);
    }
    return { sent: true, provider: 'whatsapp-cloud' };
  }

  if (isCallMeBotConfigured()) {
    const apiKey = process.env.CALLMEBOT_API_KEY as string;
    const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(
      target
    )}&text=${encodeURIComponent(message)}&apikey=${encodeURIComponent(apiKey)}`;
    const resp = await fetch(url);
    if (!resp.ok) {
      throw new Error(`CallMeBot HTTP ${resp.status}`);
    }
    return { sent: true, provider: 'callmebot' };
  }

  return {
    sent: false,
    provider: 'unconfigured',
    error: 'WHATSAPP_CLOUD_TOKEN or CALLMEBOT_API_KEY not set',
  };
}

const ALLOWED_META_EVENTS = new Set([
  'PageView',
  'ViewContent',
  'Search',
  'AddToCart',
  'InitiateCheckout',
  'Purchase',
  'Contact',
]);

function getMetaCapiConfig(): {
  pixelId: string;
  accessToken: string;
  testEventCode: string;
} {
  const rawPixelId = (process.env.META_PIXEL_ID || process.env.VITE_META_PIXEL_ID || '').trim();
  const pixelId = /^\d{6,24}$/.test(rawPixelId) ? rawPixelId : '';
  const accessToken = (process.env.META_CAPI_ACCESS_TOKEN || '').trim();
  const testEventCode = (process.env.META_TEST_EVENT_CODE || '').trim();
  return { pixelId, accessToken, testEventCode };
}

function sha256Lower(value: string): string {
  return crypto.createHash('sha256').update(value.trim().toLowerCase()).digest('hex');
}

function normalizeHttpUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 500);
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function sanitizeClientIp(req: express.Request): string | undefined {
  const forwarded = req.headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
    ? forwarded.split(',')[0]
    : req.socket.remoteAddress;
  const cleaned = typeof raw === 'string' ? raw.trim() : '';
  return cleaned || undefined;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Baseline security headers & cache/indexing safeguards for private API routes
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (req.path.startsWith('/api/orders/') || req.path.startsWith('/api/meta-capi')) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    next();
  });

  const resolveRequestOrigin = (req: express.Request): string => {
    if (process.env.CANONICAL_SITE_URL) {
      return normalizeCanonicalOrigin(process.env.CANONICAL_SITE_URL);
    }
    const proto =
      (typeof req.headers['x-forwarded-proto'] === 'string'
        ? req.headers['x-forwarded-proto'].split(',')[0].trim()
        : req.protocol) || 'https';
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'erisbd.store';
    return normalizeCanonicalOrigin(`${proto}://${Array.isArray(host) ? host[0] : host}`);
  };

  const fetchPublicCatalogForSeo = async (fallbackOrigin: string) => {
    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '')
      .trim()
      .replace(/\/+$/, '');
    const supabaseKey = (
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      ''
    ).trim();
    let origin = fallbackOrigin;
    let dbReachable = false;
    let products: Product[] = [];
    let reviews: Review[] = [];
    let about: AboutContent | null = null;
    let settings: StoreSettings = {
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
    if (!supabaseUrl || !supabaseKey) {
      return { origin, dbReachable, products, reviews, about, settings };
    }
    try {
      const headers = { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` };
      const [prodRes, setRes, revRes, aboutRes] = await Promise.all([
        fetch(`${supabaseUrl}/rest/v1/products?select=*&order=created_at.desc`, { headers }),
        fetch(`${supabaseUrl}/rest/v1/store_settings?select=*&id=eq.1`, { headers }),
        fetch(`${supabaseUrl}/rest/v1/reviews?select=product_id,rating`, { headers }),
        fetch(`${supabaseUrl}/rest/v1/about_content?select=*&id=eq.1`, { headers }),
      ]);
      if (prodRes.ok) {
        dbReachable = true;
        const rows = (await prodRes.json()) as Array<Record<string, unknown>>;
        products = rows
          .filter((r) => r && r.id && r.title)
          .map((r) => ({
            id: String(r.id),
            sku: String(r.sku ?? ''),
            title: String(r.title),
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
            colors: Array.isArray(r.color_options) ? (r.color_options as Product['colors']) : [],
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
    return { origin, dbReachable, products, reviews, about, settings };
  };

  const renderSeoHtml = async (
    req: express.Request,
    rawHtml: string
  ): Promise<{ html: string; status: number; noStore?: boolean; noIndexHeader?: boolean }> => {
    const rawUrl = req.originalUrl || req.path || '/';
    const pathname = rawUrl.split('?')[0].split('#')[0] || '/';
    const fallbackOrigin = resolveRequestOrigin(req);

    if (pathname === '/admin' || pathname.startsWith('/admin/')) {
      return {
        status: 200,
        noStore: true,
        noIndexHeader: true,
        html: injectSeoIntoHtml(rawHtml, {
          title: 'Store Admin | Erisbd.store',
          description: 'Private store administration panel.',
          canonicalUrl: `${fallbackOrigin}/admin`,
          robots: 'noindex, nofollow',
          siteName: 'Erisbd.store',
        }),
      };
    }

    const { origin, dbReachable, products, reviews, about, settings } =
      await fetchPublicCatalogForSeo(fallbackOrigin);
    const hiddenSet = new Set(settings.hiddenCategories ?? []);
    const gscCode =
      settings.seoMeta?.gscVerificationCode?.trim() ||
      process.env.GOOGLE_SITE_VERIFICATION?.trim() ||
      undefined;

    const prodMatch = pathname.match(/^\/product\/(?:[^/?#]*--)?([^/?#]+)\/?$/i);
    const prodId = prodMatch ? decodeURIComponent(prodMatch[1]) : null;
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
          (p) =>
            p.id !== matched.id && !hiddenSet.has(p.category) && p.category === matched.category
        );
        return {
          status: 200,
          html: injectSeoIntoHtml(rawHtml, {
            title: generateDefaultProductSeoTitle(matched, settings.storeName),
            description: generateDefaultProductSeoDescription(matched, settings.storeName),
            canonicalUrl,
            robots: matched.isIndexable === false ? 'noindex, follow' : 'index, follow',
            ogType: 'product',
            ogImage,
            siteName: settings.storeName,
            gscVerificationCode: gscCode,
            jsonLdBlocks: [
              buildProductJsonLd({ product: matched, reviews, storeName: settings.storeName, origin }),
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
          }),
        };
      }
      if (dbReachable) {
        return {
          status: 404,
          noStore: true,
          html: injectSeoIntoHtml(rawHtml, {
            title: `Product Not Found | ${settings.storeName}`,
            description: `The product you are looking for is no longer available at ${settings.storeName}.`,
            canonicalUrl: `${origin}${pathname}`,
            robots: 'noindex, nofollow',
            siteName: settings.storeName,
            fallbackHtml: `<main style="max-width:720px;margin:48px auto;padding:24px;font-family:system-ui,sans-serif;"><h1>Product Not Found</h1><p>This product may have been removed or is no longer available.</p><p><a href="${origin}/">Browse all products</a></p></main>`,
          }),
        };
      }
    }

    const catSlug = extractCategorySlugFromPath(pathname);
    if (catSlug) {
      const category = slugToCategory(catSlug);
      if (category && !hiddenSet.has(category)) {
        const catMeta = settings.seoMeta?.categories?.[category];
        const catProducts = products.filter((p) => {
          if (hiddenSet.has(p.category)) return false;
          const isPre = Boolean(p.isPreOrder) || p.category === 'Pre-Order Products';
          if (category === 'Pre-Order Products') return isPre;
          if (category === 'Trending Product')
            return Boolean(p.featured) || p.category === 'Trending Product';
          return !isPre && p.category === category;
        });
        const description =
          catMeta?.seoDescription?.trim() || CATEGORY_DEFAULT_DESCRIPTIONS[category];
        const title =
          catMeta?.seoTitle?.trim() ||
          `${category} — Shop Online in Bangladesh | ${settings.storeName}`;
        const canonicalUrl = `${origin}${buildCategoryPath(category)}`;
        const allowIndex = catMeta?.isIndexable !== false && catProducts.length > 0;
        return {
          status: 200,
          html: injectSeoIntoHtml(rawHtml, {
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
          }),
        };
      }
      if (dbReachable) {
        return {
          status: 404,
          noStore: true,
          html: injectSeoIntoHtml(rawHtml, {
            title: `Category Not Found | ${settings.storeName}`,
            description: `Browse available collections at ${settings.storeName}.`,
            canonicalUrl: `${origin}${pathname}`,
            robots: 'noindex, nofollow',
            siteName: settings.storeName,
            fallbackHtml: `<main style="max-width:720px;margin:48px auto;padding:24px;font-family:system-ui,sans-serif;"><h1>Category Not Found</h1><p><a href="${origin}/">Return to storefront</a></p></main>`,
          }),
        };
      }
    }

    if (pathname === '/about' || pathname === '/about/') {
      const aboutData: AboutContent = about ?? {
        published: true,
        headline: `About ${settings.storeName}`,
        subheadline: `Curated bags, lifestyle goods, gadgets, and toys delivered across all 64 districts of Bangladesh.`,
        sections: [],
      };
      return {
        status: 200,
        html: injectSeoIntoHtml(rawHtml, {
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
        }),
      };
    }

    return {
      status: 200,
      html: injectSeoIntoHtml(rawHtml, {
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
      }),
    };
  };

  app.get('/robots.txt', (req, res) => {
    const origin = resolveRequestOrigin(req);
    res
      .status(200)
      .set('Cache-Control', 'public, max-age=3600')
      .type('text/plain')
      .send(buildRobotsTxt(origin));
  });

  app.get('/sitemap.xml', async (req, res) => {
    const { origin, products, about, settings } = await fetchPublicCatalogForSeo(
      resolveRequestOrigin(req)
    );
    const xml = buildSitemapXml({
      origin,
      products,
      hiddenCategories: settings.hiddenCategories,
      aboutPublished: about?.published !== false,
      aboutUpdatedAt: about?.updatedAt,
      categoryMeta: settings.seoMeta?.categories,
    });
    res
      .status(200)
      .set('Cache-Control', 'public, max-age=300')
      .type('application/xml')
      .send(xml);
  });

  app.get('/api/google-feed', async (req, res) => {
    const { origin, dbReachable, products, settings } = await fetchPublicCatalogForSeo(
      resolveRequestOrigin(req)
    );
    if (!dbReachable && products.length === 0) {
      res
        .status(503)
        .set('Cache-Control', 'no-store')
        .type('application/xml')
        .send(
          `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>${escapeXml(settings.storeName)} Google Product Feed</title><link>${escapeXml(origin)}</link><description>Supabase not configured</description></channel></rss>`
        );
      return;
    }
    const hiddenSet = new Set(settings.hiddenCategories ?? []);
    const itemsXml = products
      .filter(
        (p) =>
          p.id &&
          p.title &&
          p.isIndexable !== false &&
          !hiddenSet.has(p.category) &&
          Number(p.price) > 0
      )
      .map((p) => {
        const title = p.title.trim().slice(0, 150);
        const description = (p.description || p.subtitle || title).trim().slice(0, 5000);
        const id = (p.sku || p.id).trim().slice(0, 50);
        const link = resolveProductCanonicalUrl(p, origin);
        const price = Number(p.price) || 0;
        const compareAt = p.compareAtPrice ?? 0;
        const hasSale = Number.isFinite(compareAt) && compareAt > price;
        const isPreOrder = Boolean(p.isPreOrder) || p.category === 'Pre-Order Products';
        const availability = isPreOrder
          ? 'preorder'
          : Number(p.stock) > 0 || p.allowBackorders
          ? 'in stock'
          : 'out of stock';
        const validImages = (p.images ?? [])
          .filter((img) => !img.isSpecCard && img.url)
          .map((img) => toAbsoluteUrl(img.url, origin))
          .filter((u): u is string => Boolean(u));
        if (validImages.length === 0) return '';
        const colorText = (p.colors ?? [])
          .map((c) => (c.name || '').trim())
          .filter(Boolean)
          .slice(0, 3)
          .join('/');
        return [
          '    <item>',
          `      <g:id>${escapeXml(id)}</g:id>`,
          `      <g:title>${escapeXml(title)}</g:title>`,
          `      <g:description>${escapeXml(description)}</g:description>`,
          `      <g:link>${escapeXml(link)}</g:link>`,
          `      <g:image_link>${escapeXml(validImages[0])}</g:image_link>`,
          ...validImages
            .slice(1, 10)
            .map((u) => `      <g:additional_image_link>${escapeXml(u)}</g:additional_image_link>`),
          `      <g:availability>${availability}</g:availability>`,
          '      <g:condition>new</g:condition>',
          `      <g:price>${(hasSale ? compareAt : price).toFixed(2)} BDT</g:price>`,
          hasSale ? `      <g:sale_price>${price.toFixed(2)} BDT</g:sale_price>` : '',
          `      <g:brand>${escapeXml(settings.storeName)}</g:brand>`,
          `      <g:product_type>${escapeXml(p.category)}</g:product_type>`,
          colorText ? `      <g:color>${escapeXml(colorText)}</g:color>` : '',
          '    </item>',
        ]
          .filter(Boolean)
          .join('\n');
      })
      .filter(Boolean)
      .join('\n');

    res
      .status(200)
      .set('Cache-Control', 'public, max-age=300')
      .type('application/xml')
      .send(
        [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
          '  <channel>',
          `    <title>${escapeXml(settings.storeName)} Google Merchant Center Feed</title>`,
          `    <link>${escapeXml(origin)}</link>`,
          '    <description>Live BDT product feed for Google Merchant Center and Shopping</description>',
          itemsXml,
          '  </channel>',
          '</rss>',
        ].join('\n')
      );
  });

  app.get('/api/orders/notify-status', (_req, res) => {
    const emailProvider = isGmailSmtpConfigured()
      ? 'gmail-smtp'
      : isSmtpConfigured()
      ? 'smtp'
      : isResendConfigured()
      ? 'resend'
      : null;
    const whatsappProvider = isWhatsAppCloudConfigured()
      ? 'whatsapp-cloud'
      : isCallMeBotConfigured()
      ? 'callmebot'
      : null;

    res.json({
      emailConfigured: Boolean(emailProvider),
      emailProvider,
      whatsappConfigured: Boolean(whatsappProvider),
      whatsappProvider,
    });
  });

  app.post('/api/orders/notify', async (req, res) => {
    const { order, storeName, adminEmail, adminWhatsApp } = req.body ?? {};
    if (
      !order ||
      typeof order.id !== 'string' ||
      !order.customerName ||
      !Array.isArray(order.items) ||
      order.items.length === 0
    ) {
      res.status(400).json({ error: 'Invalid order payload' });
      return;
    }

    const safeStoreName = typeof storeName === 'string' && storeName.trim() ? storeName.trim() : 'Erisbd.store';

    const [emailResult, whatsappResult] = await Promise.all([
      sendEmailNotification(order as NotifyOrderPayload, safeStoreName, adminEmail).catch(
        (err: unknown) => ({
          sent: false,
          provider: 'error',
          error: err instanceof Error ? err.message : 'Email send failed',
        })
      ),
      sendWhatsAppNotification(order as NotifyOrderPayload, safeStoreName, adminWhatsApp).catch(
        (err: unknown) => ({
          sent: false,
          provider: 'error',
          error: err instanceof Error ? err.message : 'WhatsApp send failed',
        })
      ),
    ]);

    res.json({ email: emailResult, whatsapp: whatsappResult });
  });

  app.get('/api/meta-catalog', async (req, res) => {
    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '')
      .trim()
      .replace(/\/+$/, '');
    const supabaseKey = (
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      ''
    ).trim();
    const proto =
      (typeof req.headers['x-forwarded-proto'] === 'string'
        ? req.headers['x-forwarded-proto'].split(',')[0].trim()
        : req.protocol) || 'https';
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'erisbd.store';
    const origin = `${proto}://${Array.isArray(host) ? host[0] : host}`;

    if (!supabaseUrl || !supabaseKey) {
      res
        .status(503)
        .type('application/xml')
        .send(
          `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>Erisbd.store Catalog</title><link>${escapeHtml(origin)}</link><description>Supabase not configured</description></channel></rss>`
        );
      return;
    }

    try {
      const headers = { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` };
      const [prodRes, setRes] = await Promise.all([
        fetch(
          `${supabaseUrl}/rest/v1/products?select=id,sku,title,subtitle,description,category,price,compare_at_price,stock,images,color_options&order=created_at.desc`,
          { headers }
        ),
        fetch(
          `${supabaseUrl}/rest/v1/store_settings?select=store_name,hidden_categories&id=eq.1`,
          { headers }
        ),
      ]);
      if (!prodRes.ok) {
        res.status(502).send('Unable to fetch catalog');
        return;
      }
      const products = (await prodRes.json()) as Array<{
        id: string;
        sku?: string;
        title?: string;
        subtitle?: string;
        description?: string;
        category?: string;
        price?: number | string;
        compare_at_price?: number | string | null;
        stock?: number;
        images?: Array<{ url?: string; isSpecCard?: boolean }> | null;
        color_options?: Array<{ name?: string }> | null;
      }>;
      let storeName = 'Erisbd.store';
      let hiddenSet = new Set<string>();
      if (setRes.ok) {
        const rows = (await setRes.json()) as Array<{
          store_name?: string;
          hidden_categories?: string[] | null;
        }>;
        if (rows[0]?.store_name) storeName = rows[0].store_name;
        if (Array.isArray(rows[0]?.hidden_categories)) {
          hiddenSet = new Set(rows[0].hidden_categories);
        }
      }
      const xmlEsc = (v: string) =>
        String(v ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&apos;');
      const slugTitle = (t: string) =>
        t
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 60) || 'item';
      const itemsXml = products
        .filter((p) => p?.id && p?.title && (!p.category || !hiddenSet.has(p.category)) && Number(p.price) > 0)
        .map((p) => {
          const title = String(p.title || '').trim().slice(0, 200);
          const desc = String(p.description || p.subtitle || title).trim().slice(0, 5000);
          const contentId = String(p.sku || p.id).trim().slice(0, 100);
          const link = `${origin}/product/${slugTitle(title)}--${encodeURIComponent(p.id)}`;
          const price = Number(p.price) || 0;
          const compareAt = p.compare_at_price != null ? Number(p.compare_at_price) : 0;
          const hasSale = Number.isFinite(compareAt) && compareAt > price;
          const validImgs = (Array.isArray(p.images) ? p.images : [])
            .filter((img) => !img?.isSpecCard)
            .map((img) => normalizeHttpUrl(img?.url))
            .filter((u): u is string => Boolean(u));
          if (validImgs.length === 0) return '';
          const colorText = (Array.isArray(p.color_options) ? p.color_options : [])
            .map((c) => (c?.name || '').trim())
            .filter(Boolean)
            .slice(0, 5)
            .join(', ');
          return [
            '    <item>',
            `      <g:id>${xmlEsc(contentId)}</g:id>`,
            `      <g:title>${xmlEsc(title)}</g:title>`,
            `      <g:description>${xmlEsc(desc)}</g:description>`,
            `      <g:link>${xmlEsc(link)}</g:link>`,
            `      <g:image_link>${xmlEsc(validImgs[0])}</g:image_link>`,
            ...validImgs
              .slice(1, 5)
              .map((img) => `      <g:additional_image_link>${xmlEsc(img)}</g:additional_image_link>`),
            `      <g:availability>${Number(p.stock) > 0 ? 'in stock' : 'out of stock'}</g:availability>`,
            '      <g:condition>new</g:condition>',
            `      <g:price>${(hasSale ? compareAt : price).toFixed(2)} BDT</g:price>`,
            hasSale ? `      <g:sale_price>${price.toFixed(2)} BDT</g:sale_price>` : '',
            `      <g:brand>${xmlEsc(storeName)}</g:brand>`,
            p.category ? `      <g:product_type>${xmlEsc(p.category)}</g:product_type>` : '',
            colorText ? `      <g:color>${xmlEsc(colorText)}</g:color>` : '',
            '    </item>',
          ]
            .filter(Boolean)
            .join('\n');
        })
        .filter(Boolean)
        .join('\n');

      res
        .status(200)
        .set('Cache-Control', 'public, max-age=300')
        .type('application/xml')
        .send(
          [
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
            '  <channel>',
            `    <title>${xmlEsc(storeName)} Product Catalog</title>`,
            `    <link>${xmlEsc(origin)}</link>`,
            '    <description>Live product feed for Meta Commerce Manager and Dynamic Retargeting Ads</description>',
            itemsXml,
            '  </channel>',
            '</rss>',
          ].join('\n')
        );
    } catch {
      res.status(500).send('Failed to build product catalog feed');
    }
  });

  app.get('/api/meta-capi/status', (_req, res) => {
    const cfg = getMetaCapiConfig();
    res.json({
      configured: Boolean(cfg.pixelId && cfg.accessToken),
      pixelIdSet: Boolean(cfg.pixelId),
      testMode: Boolean(cfg.testEventCode),
    });
  });

  app.post('/api/meta-capi', async (req, res) => {
    const cfg = getMetaCapiConfig();
    if (!cfg.pixelId || !cfg.accessToken) {
      res.json({ sent: false, configured: false });
      return;
    }

    const { eventName, eventId, eventSourceUrl, customData, userData } = req.body ?? {};
    if (typeof eventName !== 'string' || !ALLOWED_META_EVENTS.has(eventName)) {
      res.status(400).json({ sent: false, error: 'Unsupported event name' });
      return;
    }

    const safeEventId =
      typeof eventId === 'string' && eventId.trim()
        ? eventId.trim().slice(0, 128)
        : `${eventName.toLowerCase()}_${Date.now()}`;

    const hashedUserData: Record<string, unknown> = {};
    const clientIp = sanitizeClientIp(req);
    const userAgent = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
    if (clientIp) hashedUserData.client_ip_address = clientIp;
    if (userAgent) hashedUserData.client_user_agent = userAgent.slice(0, 400);

    if (userData && typeof userData === 'object') {
      const u = userData as Record<string, unknown>;
      if (typeof u.fbp === 'string' && /^fb\.\d+\.\d+\.[\w-]+$/.test(u.fbp.trim())) {
        hashedUserData.fbp = u.fbp.trim();
      }
      if (typeof u.fbc === 'string' && /^fb\.\d+\.\d+\.[\w-]+$/.test(u.fbc.trim())) {
        hashedUserData.fbc = u.fbc.trim();
      }
      if (typeof u.phone === 'string') {
        const phoneDigits = sanitizePhoneDigits(u.phone);
        if (phoneDigits.length >= 10 && phoneDigits.length <= 15) {
          hashedUserData.ph = [sha256Lower(phoneDigits)];
        }
      }
      if (typeof u.name === 'string' && u.name.trim()) {
        const parts = u.name.trim().split(/\s+/).filter(Boolean);
        if (parts[0]) hashedUserData.fn = [sha256Lower(parts[0])];
        if (parts.length > 1) hashedUserData.ln = [sha256Lower(parts[parts.length - 1])];
      }
      if (typeof u.city === 'string' && u.city.trim()) {
        hashedUserData.ct = [sha256Lower(u.city.replace(/[^a-zA-Z0-9\s]/g, ''))];
      }
      if (typeof u.state === 'string' && u.state.trim()) {
        hashedUserData.st = [sha256Lower(u.state.replace(/[^a-zA-Z0-9\s]/g, ''))];
      }
      if (typeof u.country === 'string' && /^[a-zA-Z]{2}$/.test(u.country.trim())) {
        hashedUserData.country = [sha256Lower(u.country.trim())];
      }
    }

    const safeCustomData: Record<string, unknown> = {};
    if (customData && typeof customData === 'object') {
      const c = customData as Record<string, unknown>;
      if (typeof c.currency === 'string' && /^[A-Z]{3}$/.test(c.currency.trim())) {
        safeCustomData.currency = c.currency.trim();
      }
      if (typeof c.value === 'number' && Number.isFinite(c.value) && c.value >= 0) {
        safeCustomData.value = Number(c.value.toFixed(2));
      }
      if (typeof c.content_type === 'string' && c.content_type.trim()) {
        safeCustomData.content_type = c.content_type.trim().slice(0, 40);
      }
      if (typeof c.content_name === 'string' && c.content_name.trim()) {
        safeCustomData.content_name = c.content_name.trim().slice(0, 120);
      }
      if (typeof c.content_category === 'string' && c.content_category.trim()) {
        safeCustomData.content_category = c.content_category.trim().slice(0, 80);
      }
      if (typeof c.search_string === 'string' && c.search_string.trim()) {
        safeCustomData.search_string = c.search_string.trim().slice(0, 120);
      }
      if (typeof c.order_id === 'string' && c.order_id.trim()) {
        safeCustomData.order_id = c.order_id.trim().slice(0, 64);
      }
      if (typeof c.num_items === 'number' && Number.isFinite(c.num_items) && c.num_items >= 0) {
        safeCustomData.num_items = Math.round(c.num_items);
      }
      if (Array.isArray(c.content_ids)) {
        safeCustomData.content_ids = c.content_ids
          .filter((x): x is string => typeof x === 'string' && Boolean(x.trim()))
          .slice(0, 50)
          .map((x) => x.trim().slice(0, 64));
      }
      if (Array.isArray(c.contents)) {
        safeCustomData.contents = c.contents
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .slice(0, 50)
          .map((item) => ({
            id: typeof item.id === 'string' ? item.id.trim().slice(0, 64) : '',
            quantity: Math.max(1, Math.round(Number(item.quantity) || 1)),
            ...(typeof item.item_price === 'number' && Number.isFinite(item.item_price) && item.item_price >= 0
              ? { item_price: Number(item.item_price.toFixed(2)) }
              : {}),
          }))
          .filter((item) => Boolean(item.id));
      }
    }

    const payload: Record<string, unknown> = {
      data: [
        {
          event_name: eventName,
          event_time: Math.floor(Date.now() / 1000),
          event_id: safeEventId,
          action_source: 'website',
          event_source_url: normalizeHttpUrl(eventSourceUrl),
          user_data: hashedUserData,
          ...(Object.keys(safeCustomData).length > 0 ? { custom_data: safeCustomData } : {}),
        },
      ],
    };
    if (cfg.testEventCode) {
      payload.test_event_code = cfg.testEventCode;
    }

    try {
      const endpoint = `https://graph.facebook.com/v21.0/${cfg.pixelId}/events`;
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      if (!resp.ok) {
        res.status(502).json({ sent: false, configured: true, status: resp.status });
        return;
      }
      const data = (await resp.json()) as { events_received?: number };
      res.json({ sent: true, configured: true, eventsReceived: data.events_received ?? 1 });
    } catch {
      res.status(502).json({ sent: false, configured: true, error: 'Meta CAPI request failed' });
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', async (req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexFile)) {
        res.status(404).send('Build output missing. Run npm run build.');
        return;
      }
      const rawHtml = fs.readFileSync(indexFile, 'utf8');
      const rendered = await renderSeoHtml(req, rawHtml);
      if (rendered.noStore) res.setHeader('Cache-Control', 'no-store');
      else res.setHeader('Cache-Control', 'public, max-age=120');
      if (rendered.noIndexHeader) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.status(rendered.status).type('text/html').send(rendered.html);
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);
    app.use('*', async (req, res, next) => {
      if (req.method !== 'GET' || req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const template = fs.readFileSync(indexPath, 'utf8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        const rendered = await renderSeoHtml(req, transformed);
        if (rendered.noStore) res.setHeader('Cache-Control', 'no-store');
        if (rendered.noIndexHeader) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.status(rendered.status).type('text/html').send(rendered.html);
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Erisbd.store server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
