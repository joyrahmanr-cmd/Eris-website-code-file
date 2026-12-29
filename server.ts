import 'dotenv/config';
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
