import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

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
      <p style="margin:0;color:#16423C;font-size:12px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;">${escapeHtml(storeName)} · New Order</p>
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
        ${order.discount > 0 ? `<p style="margin:4px 0;color:#16423C;">Discount: -${formatBDT(order.discount)}</p>` : ''}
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
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output missing. Run npm run build.');
      }
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Erisbd.store server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
