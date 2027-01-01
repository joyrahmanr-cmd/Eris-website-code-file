import { buildSitemapXml, normalizeCanonicalOrigin } from '../src/lib/seo';
import type { Product, ProductCategory } from '../src/types';

interface CloudflareEnv {
  CANONICAL_SITE_URL?: string;
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

interface PagesFunctionContext {
  request: Request;
  env: CloudflareEnv;
}

interface RawProductRow {
  id: string;
  sku?: string;
  title?: string;
  category?: string;
  is_preorder?: boolean | null;
  featured?: boolean | null;
  seo_slug?: string | null;
  canonical_url?: string | null;
  is_indexable?: boolean | null;
  updated_at?: string | null;
  created_at?: string | null;
}

export async function onRequestGet({ request, env }: PagesFunctionContext): Promise<Response> {
  const supabaseUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseKey = (env.SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();
  const reqOrigin = new URL(request.url).origin;
  let origin = normalizeCanonicalOrigin(env.CANONICAL_SITE_URL || reqOrigin);

  let products: Product[] = [];
  let hiddenCategories: string[] = [];
  let categoryMeta: Record<string, { isIndexable?: boolean }> | undefined;
  let aboutPublished = true;
  let aboutUpdatedAt: string | undefined;

  if (supabaseUrl && supabaseKey) {
    try {
      const headers = { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` };
      const [prodRes, setRes, aboutRes] = await Promise.all([
        fetch(
          `${supabaseUrl}/rest/v1/products?select=*&order=created_at.desc`,
          { headers }
        ),
        fetch(
          `${supabaseUrl}/rest/v1/store_settings?select=*&id=eq.1`,
          { headers }
        ),
        fetch(
          `${supabaseUrl}/rest/v1/about_content?select=published,updated_at&id=eq.1`,
          { headers }
        ),
      ]);

      if (prodRes.ok) {
        const rows = (await prodRes.json()) as RawProductRow[];
        products = rows
          .filter((r) => r && r.id && r.title)
          .map((r) => ({
            id: r.id,
            sku: r.sku || '',
            title: r.title || '',
            subtitle: '',
            category: (r.category || 'Lifestyle Product') as ProductCategory,
            price: 0,
            stock: 1,
            isPreOrder: Boolean(r.is_preorder) || r.category === 'Pre-Order Products',
            origin: '',
            fabric: '',
            description: '',
            careInstructions: [],
            highlights: [],
            specs: [],
            variants: [],
            images: [],
            featured: Boolean(r.featured),
            seoSlug: r.seo_slug ?? undefined,
            canonicalUrl: r.canonical_url ?? undefined,
            isIndexable: r.is_indexable === false ? false : true,
            updatedAt: r.updated_at ?? r.created_at ?? undefined,
            createdAt: r.created_at ?? '',
          }));
      }

      if (setRes.ok) {
        const rows = (await setRes.json()) as Array<{
          hidden_categories?: string[] | null;
          seo_meta?: {
            canonicalOrigin?: string;
            categories?: Record<string, { isIndexable?: boolean }>;
          } | null;
        }>;
        const row = rows[0];
        if (row?.hidden_categories && Array.isArray(row.hidden_categories)) {
          hiddenCategories = row.hidden_categories;
        }
        if (row?.seo_meta?.canonicalOrigin) {
          origin = normalizeCanonicalOrigin(row.seo_meta.canonicalOrigin);
        }
        if (row?.seo_meta?.categories) {
          categoryMeta = row.seo_meta.categories;
        }
      }

      if (aboutRes.ok) {
        const rows = (await aboutRes.json()) as Array<{
          published?: boolean;
          updated_at?: string;
        }>;
        if (rows[0]) {
          aboutPublished = rows[0].published !== false;
          aboutUpdatedAt = rows[0].updated_at;
        }
      }
    } catch {
      // Return homepage-only minimal valid sitemap if Supabase is momentarily unreachable
    }
  }

  const xml = buildSitemapXml({
    origin,
    products,
    hiddenCategories,
    aboutPublished,
    aboutUpdatedAt,
    categoryMeta,
  });

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=300',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
