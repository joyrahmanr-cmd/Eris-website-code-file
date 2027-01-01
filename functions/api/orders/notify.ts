interface CloudflareEnv {
  ORDER_NOTIFY_EMAIL?: string;
  ORDER_NOTIFY_FROM?: string;
  RESEND_API_KEY?: string;
  ADMIN_WHATSAPP_NUMBER?: string;
  WHATSAPP_CLOUD_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  CALLMEBOT_API_KEY?: string;
}

interface PagesFunctionContext {
  request: Request;
  env: CloudflareEnv;
}

interface NotifyOrderItem {
  title?: string;
  variantLabel?: string;
  sku?: string;
  price?: number;
  quantity?: number;
}

interface NotifyOrderPayload {
  id: string;
  customerName: string;
  phone?: string;
  division?: string;
  district?: string;
  address?: string;
  deliveryZone?: string;
  paymentMethod?: string;
  trxId?: string;
  note?: string;
  items: NotifyOrderItem[];
  subtotal?: number;
  discount?: number;
  couponCode?: string;
  deliveryFee?: number;
  total?: number;
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatBDT(amount: number | undefined): string {
  const safe = Number.isFinite(Number(amount)) ? Math.round(Number(amount)) : 0;
  return `৳${safe.toLocaleString('en-US')}`;
}

function sanitizePhoneDigits(raw: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.startsWith('01') && digits.length === 11) return `88${digits}`;
  return digits;
}

function buildTextSummary(order: NotifyOrderPayload, storeName: string): string {
  const itemLines = order.items.map(
    (item, i) =>
      `${i + 1}. ${item.title || 'Item'} (${item.variantLabel || 'Standard'}) x${
        Number(item.quantity) || 1
      } - ${formatBDT((Number(item.price) || 0) * (Number(item.quantity) || 1))}`
  );
  return [
    `New Order on ${storeName} — #${order.id}`,
    `Customer: ${order.customerName}`,
    `Phone: ${order.phone || ''}`,
    `Address: ${order.address || ''}, ${order.district || ''}, ${order.division || ''} (${order.deliveryZone || ''})`,
    `Payment: ${order.paymentMethod || ''}${order.trxId ? ` | TrxID: ${order.trxId}` : ''}`,
    '',
    'Items:',
    ...itemLines,
    '',
    `Subtotal: ${formatBDT(order.subtotal)}`,
    Number(order.discount) > 0
      ? `Discount${order.couponCode ? ` (${order.couponCode})` : ''}: -${formatBDT(order.discount)}`
      : null,
    `Delivery: ${Number(order.deliveryFee) === 0 ? 'Free' : formatBDT(order.deliveryFee)}`,
    `Total: ${formatBDT(order.total)}`,
    order.note ? `Note: ${order.note}` : null,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}

function buildHtmlEmail(order: NotifyOrderPayload, storeName: string): string {
  const rows = order.items
    .map(
      (item) => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5e5e5;">
          <strong>${escapeHtml(item.title || 'Item')}</strong><br/>
          <span style="color:#666;font-size:12px;">${escapeHtml(item.variantLabel || 'Standard')} · ${escapeHtml(item.sku || '')}</span>
        </td>
        <td style="padding:8px 12px;border-bottom:1px solid #e5e5e5;text-align:center;">${Number(item.quantity) || 1}</td>
        <td style="padding:8px 0;border-bottom:1px solid #e5e5e5;text-align:right;white-space:nowrap;">${formatBDT((Number(item.price) || 0) * (Number(item.quantity) || 1))}</td>
      </tr>`
    )
    .join('');

  return `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:580px;margin:0 auto;color:#111;padding:24px;border:1px solid #e5e5e5;border-radius:8px;">
      <p style="margin:0;color:#C84C18;font-size:12px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;">${escapeHtml(storeName)} · New Order</p>
      <h1 style="margin:6px 0 18px;font-size:24px;">Order #${escapeHtml(order.id)}</h1>
      <table style="width:100%;font-size:13px;background:#fafafa;padding:12px;border-radius:6px;margin-bottom:18px;">
        <tr><td style="color:#666;padding:3px 0;width:110px;">Customer</td><td><strong>${escapeHtml(order.customerName)}</strong></td></tr>
        <tr><td style="color:#666;padding:3px 0;">Phone</td><td>${escapeHtml(order.phone || '')}</td></tr>
        <tr><td style="color:#666;padding:3px 0;">Address</td><td>${escapeHtml(order.address || '')}, ${escapeHtml(order.district || '')}, ${escapeHtml(order.division || '')} (${escapeHtml(order.deliveryZone || '')})</td></tr>
        <tr><td style="color:#666;padding:3px 0;">Payment</td><td>${escapeHtml(order.paymentMethod || '')}${order.trxId ? ` · TrxID: <code>${escapeHtml(order.trxId)}</code>` : ''}</td></tr>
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
        ${Number(order.discount) > 0 ? `<p style="margin:4px 0;color:#C84C18;">Discount: -${formatBDT(order.discount)}</p>` : ''}
        <p style="margin:4px 0;color:#555;">Delivery: ${Number(order.deliveryFee) === 0 ? 'Free' : formatBDT(order.deliveryFee)}</p>
        <p style="margin:10px 0 0;font-size:16px;font-weight:700;">Total: ${formatBDT(order.total)}</p>
      </div>
    </div>
  `;
}

export async function onRequestPost({ request, env }: PagesFunctionContext): Promise<Response> {
  let body: {
    order?: NotifyOrderPayload;
    storeName?: string;
    adminEmail?: string;
    adminWhatsApp?: string;
  };
  try {
    const raw = await request.text();
    if (raw.length > 65536) {
      return jsonResponse({ error: 'Payload too large' }, 413);
    }
    body = JSON.parse(raw);
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload' }, 400);
  }

  const { order, storeName, adminEmail, adminWhatsApp } = body ?? {};
  if (
    !order ||
    typeof order.id !== 'string' ||
    !order.customerName ||
    !Array.isArray(order.items) ||
    order.items.length === 0
  ) {
    return jsonResponse({ error: 'Invalid order payload' }, 400);
  }

  const safeStoreName =
    typeof storeName === 'string' && storeName.trim() ? storeName.trim() : 'Erisbd.store';
  const text = buildTextSummary(order, safeStoreName);
  const html = buildHtmlEmail(order, safeStoreName);
  const recipient = (env.ORDER_NOTIFY_EMAIL || adminEmail || 'joyrahmanr@gmail.com').trim();
  const targetWa = sanitizePhoneDigits(
    env.ADMIN_WHATSAPP_NUMBER || adminWhatsApp || '8801540663054'
  );

  const sendEmail = async () => {
    const apiKey = env.RESEND_API_KEY?.trim();
    if (!apiKey) {
      return { sent: false, provider: 'unconfigured', error: 'RESEND_API_KEY not set' };
    }
    const from = (env.ORDER_NOTIFY_FROM || 'orders@erisbd.store').trim();
    const subject = `[${safeStoreName}] New Order #${order.id} — ${formatBDT(order.total)} (${order.paymentMethod || ''})`;
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [recipient], subject, text, html }),
    });
    if (!resp.ok) {
      return { sent: false, provider: 'resend', error: `Resend HTTP ${resp.status}` };
    }
    return { sent: true, provider: 'resend' };
  };

  const sendWhatsApp = async () => {
    const waToken = env.WHATSAPP_CLOUD_TOKEN?.trim();
    const waPhoneId = env.WHATSAPP_PHONE_NUMBER_ID?.trim();
    if (waToken && waPhoneId) {
      const resp = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${waToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: targetWa,
          type: 'text',
          text: { body: text },
        }),
      });
      if (!resp.ok) {
        return { sent: false, provider: 'whatsapp-cloud', error: `WhatsApp Cloud HTTP ${resp.status}` };
      }
      return { sent: true, provider: 'whatsapp-cloud' };
    }

    const callMeBotKey = env.CALLMEBOT_API_KEY?.trim();
    if (callMeBotKey) {
      const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(
        targetWa
      )}&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(callMeBotKey)}`;
      const resp = await fetch(url);
      if (!resp.ok) {
        return { sent: false, provider: 'callmebot', error: `CallMeBot HTTP ${resp.status}` };
      }
      return { sent: true, provider: 'callmebot' };
    }

    return {
      sent: false,
      provider: 'unconfigured',
      error: 'WHATSAPP_CLOUD_TOKEN or CALLMEBOT_API_KEY not set',
    };
  };

  const [email, whatsapp] = await Promise.all([
    sendEmail().catch(() => ({ sent: false, provider: 'error', error: 'Email send failed' })),
    sendWhatsApp().catch(() => ({ sent: false, provider: 'error', error: 'WhatsApp send failed' })),
  ]);

  return jsonResponse({ email, whatsapp });
}
