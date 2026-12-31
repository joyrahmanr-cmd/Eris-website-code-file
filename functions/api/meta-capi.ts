interface CloudflareEnv {
  META_PIXEL_ID?: string;
  VITE_META_PIXEL_ID?: string;
  META_CAPI_ACCESS_TOKEN?: string;
  META_TEST_EVENT_CODE?: string;
}

interface PagesFunctionContext {
  request: Request;
  env: CloudflareEnv;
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

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function getConfig(env: CloudflareEnv) {
  const rawPixelId = (env.META_PIXEL_ID || env.VITE_META_PIXEL_ID || '').trim();
  const pixelId = /^\d{6,24}$/.test(rawPixelId) ? rawPixelId : '';
  const accessToken = (env.META_CAPI_ACCESS_TOKEN || '').trim();
  const testEventCode = (env.META_TEST_EVENT_CODE || '').trim();
  return { pixelId, accessToken, testEventCode };
}

function sanitizePhoneDigits(raw: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.startsWith('01') && digits.length === 11) return `88${digits}`;
  return digits;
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

async function sha256Lower(value: string): Promise<string> {
  const data = new TextEncoder().encode(value.trim().toLowerCase());
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function onRequestGet({ env }: PagesFunctionContext): Promise<Response> {
  const cfg = getConfig(env);
  return jsonResponse({
    configured: Boolean(cfg.pixelId && cfg.accessToken),
    pixelIdSet: Boolean(cfg.pixelId),
    testMode: Boolean(cfg.testEventCode),
  });
}

export async function onRequestPost({ request, env }: PagesFunctionContext): Promise<Response> {
  const cfg = getConfig(env);
  if (!cfg.pixelId || !cfg.accessToken) {
    return jsonResponse({ sent: false, configured: false });
  }

  let body: Record<string, unknown>;
  try {
    const rawText = await request.text();
    if (rawText.length > 65536) {
      return jsonResponse({ sent: false, error: 'Payload too large' }, 413);
    }
    const parsed = JSON.parse(rawText) as unknown;
    if (!parsed || typeof parsed !== 'object') {
      return jsonResponse({ sent: false, error: 'Invalid JSON payload' }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonResponse({ sent: false, error: 'Invalid JSON payload' }, 400);
  }

  const { eventName, eventId, eventSourceUrl, customData, userData } = body;
  if (typeof eventName !== 'string' || !ALLOWED_META_EVENTS.has(eventName)) {
    return jsonResponse({ sent: false, error: 'Unsupported event name' }, 400);
  }

  const safeEventId =
    typeof eventId === 'string' && eventId.trim()
      ? eventId.trim().slice(0, 128)
      : `${eventName.toLowerCase()}_${Date.now()}`;

  const hashedUserData: Record<string, unknown> = {};
  const cfIp = request.headers.get('cf-connecting-ip')?.trim();
  const forwardedIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const clientIp = cfIp || forwardedIp;
  const userAgent = request.headers.get('user-agent')?.trim();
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
        hashedUserData.ph = [await sha256Lower(phoneDigits)];
      }
    }
    if (typeof u.name === 'string' && u.name.trim()) {
      const parts = u.name.trim().split(/\s+/).filter(Boolean);
      if (parts[0]) hashedUserData.fn = [await sha256Lower(parts[0])];
      if (parts.length > 1) hashedUserData.ln = [await sha256Lower(parts[parts.length - 1])];
    }
    if (typeof u.city === 'string' && u.city.trim()) {
      const cleaned = u.city.replace(/[^a-zA-Z0-9\s]/g, '').trim();
      if (cleaned) hashedUserData.ct = [await sha256Lower(cleaned)];
    }
    if (typeof u.state === 'string' && u.state.trim()) {
      const cleaned = u.state.replace(/[^a-zA-Z0-9\s]/g, '').trim();
      if (cleaned) hashedUserData.st = [await sha256Lower(cleaned)];
    }
    if (typeof u.country === 'string' && /^[a-zA-Z]{2}$/.test(u.country.trim())) {
      hashedUserData.country = [await sha256Lower(u.country.trim())];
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
      return jsonResponse({ sent: false, configured: true, status: resp.status }, 502);
    }
    const data = (await resp.json()) as { events_received?: number };
    return jsonResponse({
      sent: true,
      configured: true,
      eventsReceived: data.events_received ?? 1,
    });
  } catch {
    return jsonResponse({ sent: false, configured: true, error: 'Meta CAPI request failed' }, 502);
  }
}
