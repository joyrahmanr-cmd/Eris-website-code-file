import {
  escapeXml,
  normalizeCanonicalOrigin,
  resolveProductCanonicalUrl,
  toAbsoluteUrl,
} from '../../src/lib/seo';

interface CloudflareEnv {
  CANONICAL_SITE_URL?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
}

interface PagesFunctionContext {
  request: Request;
  env: CloudflareEnv;
}

interface RawFeedProduct {
  id: string;
  sku?: string;
  title?: string;
  subtitle?: string;
  description?: string;
  category?: string;
  price?: number | string;
  compare_at_price?: number | string | null;
  stock?: number;
  is_preorder?: boolean | null;
  allow_backorders?: boolean | null;
  seo_slug?: string | null;
  canonical_url?: string | null;
  is_indexable?: boolean | null;
  images?: Array<{ url?: string; isSpecCard?: boolean }> | null;
  color_options?: Array<{ name?: string }> | null;
}

export async function onRequestGet({ request, env }: PagesFunctionContext): Promise<Response> {
  const supabaseUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseKey = (env.SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();
  let origin = normalizeCanonicalOrigin(env.CANONICAL_SITE_URL || new URL(request.url).origin);

  if (!supabaseUrl || !supabaseKey) {
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>Erisbd.store Google Product Feed</title><link>${escapeXml(origin)}</link><description>Supabase not configured</description></channel></rss>`,
      {
        status: 503,
        headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-store' },
      }
    );
  }

  try {
    const headers = { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` };
    const [prodRes, setRes] = await Promise.all([
      fetch(`${supabaseUrl}/rest/v1/products?select=*&order=created_at.desc`, { headers }),
      fetch(`${supabaseUrl}/rest/v1/store_settings?select=*&id=eq.1`, { headers }),
    ]);

    if (!prodRes.ok) {
      return new Response('Unable to fetch product feed', { status: 502 });
    }

    const products = (await prodRes.json()) as RawFeedProduct[];
    let storeName = 'Erisbd.store';
    let hiddenSet = new Set<string>();

    if (setRes.ok) {
      const rows = (await setRes.json()) as Array<{
        store_name?: string;
        hidden_categories?: string[] | null;
        seo_meta?: { canonicalOrigin?: string } | null;
      }>;
      if (rows[0]?.store_name) storeName = rows[0].store_name;
      if (Array.isArray(rows[0]?.hidden_categories)) {
        hiddenSet = new Set(rows[0].hidden_categories);
      }
      if (rows[0]?.seo_meta?.canonicalOrigin) {
        origin = normalizeCanonicalOrigin(rows[0].seo_meta.canonicalOrigin);
      }
    }

    const itemsXml = products
      .filter((p) => {
        if (!p?.id || !p?.title) return false;
        if (p.is_indexable === false) return false;
        if (p.category && hiddenSet.has(p.category)) return false;
        return Number.isFinite(Number(p.price)) && Number(p.price) > 0;
      })
      .map((p) => {
        const title = String(p.title || '').trim().slice(0, 150);
        const description = String(p.description || p.subtitle || title).trim().slice(0, 5000);
        const id = String(p.sku || p.id).trim().slice(0, 50);
        const link = resolveProductCanonicalUrl(
          {
            id: p.id,
            title,
            seoSlug: p.seo_slug ?? undefined,
            canonicalUrl: p.canonical_url ?? undefined,
          },
          origin
        );
        const price = Number(p.price) || 0;
        const compareAt = p.compare_at_price != null ? Number(p.compare_at_price) : 0;
        const hasSale = Number.isFinite(compareAt) && compareAt > price;
        const isPreOrder = Boolean(p.is_preorder) || p.category === 'Pre-Order Products';
        const availability = isPreOrder
          ? 'preorder'
          : Number(p.stock) > 0 || p.allow_backorders
          ? 'in stock'
          : 'out of stock';
        const validImages = (Array.isArray(p.images) ? p.images : [])
          .filter((img) => !img?.isSpecCard && img?.url)
          .map((img) => toAbsoluteUrl(img.url, origin))
          .filter((u): u is string => Boolean(u));
        if (validImages.length === 0) return '';
        const colorText = (Array.isArray(p.color_options) ? p.color_options : [])
          .map((c) => (c?.name || '').trim())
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
          `      <g:brand>${escapeXml(storeName)}</g:brand>`,
          p.category ? `      <g:product_type>${escapeXml(p.category)}</g:product_type>` : '',
          colorText ? `      <g:color>${escapeXml(colorText)}</g:color>` : '',
          '    </item>',
        ]
          .filter(Boolean)
          .join('\n');
      })
      .filter(Boolean)
      .join('\n');

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
      '  <channel>',
      `    <title>${escapeXml(storeName)} Google Merchant Center Feed</title>`,
      `    <link>${escapeXml(origin)}</link>`,
      '    <description>Live BDT product feed for Google Merchant Center and Shopping</description>',
      itemsXml,
      '  </channel>',
      '</rss>',
    ].join('\n');

    return new Response(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300, s-maxage=300',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response('Failed to generate Google product feed', { status: 500 });
  }
}
