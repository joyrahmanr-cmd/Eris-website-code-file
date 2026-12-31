interface CloudflareEnv {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
}

interface PagesFunctionContext {
  request: Request;
  env: CloudflareEnv;
}

interface RawCatalogImage {
  url?: string;
  isSpecCard?: boolean;
}

interface RawCatalogColor {
  name?: string;
}

interface RawCatalogProduct {
  id: string;
  sku?: string;
  title?: string;
  subtitle?: string;
  description?: string;
  category?: string;
  price?: number | string;
  compare_at_price?: number | string | null;
  stock?: number;
  images?: RawCatalogImage[] | null;
  color_options?: RawCatalogColor[] | null;
}

function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeHttpUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function slugifyTitle(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'item'
  );
}

function formatMetaPrice(amount: number): string {
  const safe = Number.isFinite(amount) && amount > 0 ? amount : 0;
  return `${safe.toFixed(2)} BDT`;
}

export async function onRequestGet({ request, env }: PagesFunctionContext): Promise<Response> {
  const supabaseUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseKey = (env.SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();
  const origin = new URL(request.url).origin;

  if (!supabaseUrl || !supabaseKey) {
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>Erisbd.store Catalog</title><link>${escapeXml(origin)}</link><description>Supabase not configured</description></channel></rss>`,
      {
        status: 503,
        headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-store' },
      }
    );
  }

  try {
    const headers = {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
    };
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
      return new Response('Unable to fetch catalog', { status: 502 });
    }

    const products = (await prodRes.json()) as RawCatalogProduct[];
    let storeName = 'Erisbd.store';
    let hiddenSet = new Set<string>();

    if (setRes.ok) {
      const settingsRows = (await setRes.json()) as Array<{
        store_name?: string;
        hidden_categories?: string[] | null;
      }>;
      const row = settingsRows[0];
      if (row?.store_name) storeName = row.store_name;
      if (Array.isArray(row?.hidden_categories)) {
        hiddenSet = new Set(row.hidden_categories);
      }
    }

    const itemsXml = products
      .filter((p) => {
        if (!p || !p.id || !p.title) return false;
        if (p.category && hiddenSet.has(p.category)) return false;
        const price = Number(p.price);
        return Number.isFinite(price) && price > 0;
      })
      .map((p) => {
        const title = String(p.title || '').trim().slice(0, 200);
        const description = (String(p.description || p.subtitle || title)).trim().slice(0, 5000);
        const contentId = String(p.sku || p.id).trim().slice(0, 100);
        const productUrl = `${origin}/product/${slugifyTitle(title)}--${encodeURIComponent(p.id)}`;
        const price = Number(p.price) || 0;
        const compareAt = p.compare_at_price != null ? Number(p.compare_at_price) : 0;
        const hasSale = Number.isFinite(compareAt) && compareAt > price;
        const availability = Number(p.stock) > 0 ? 'in stock' : 'out of stock';
        const validImages = (Array.isArray(p.images) ? p.images : [])
          .filter((img) => !img?.isSpecCard)
          .map((img) => safeHttpUrl(img?.url))
          .filter((u): u is string => Boolean(u));
        if (validImages.length === 0) return '';
        const primaryImage = validImages[0];
        const additionalImages = validImages.slice(1, 5);
        const colorText = (Array.isArray(p.color_options) ? p.color_options : [])
          .map((c) => (c?.name || '').trim())
          .filter(Boolean)
          .slice(0, 5)
          .join(', ');

        return [
          '    <item>',
          `      <g:id>${escapeXml(contentId)}</g:id>`,
          `      <g:title>${escapeXml(title)}</g:title>`,
          `      <g:description>${escapeXml(description)}</g:description>`,
          `      <g:link>${escapeXml(productUrl)}</g:link>`,
          `      <g:image_link>${escapeXml(primaryImage)}</g:image_link>`,
          ...additionalImages.map(
            (img) => `      <g:additional_image_link>${escapeXml(img)}</g:additional_image_link>`
          ),
          `      <g:availability>${availability}</g:availability>`,
          `      <g:condition>new</g:condition>`,
          `      <g:price>${escapeXml(formatMetaPrice(hasSale ? compareAt : price))}</g:price>`,
          hasSale
            ? `      <g:sale_price>${escapeXml(formatMetaPrice(price))}</g:sale_price>`
            : '',
          `      <g:brand>${escapeXml(storeName)}</g:brand>`,
          p.category
            ? `      <g:product_type>${escapeXml(p.category)}</g:product_type>`
            : '',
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
      `    <title>${escapeXml(storeName)} Product Catalog</title>`,
      `    <link>${escapeXml(origin)}</link>`,
      `    <description>Live product feed for Meta Commerce Manager and Dynamic Retargeting Ads</description>`,
      itemsXml,
      '  </channel>',
      '</rss>',
    ].join('\n');

    return new Response(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    });
  } catch {
    return new Response('Failed to build product catalog feed', { status: 500 });
  }
}
