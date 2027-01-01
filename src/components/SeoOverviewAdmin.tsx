import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Globe,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AboutContent, Product, ProductCategory, StoreSettings } from '../types';
import {
  ALL_PUBLIC_CATEGORIES,
  CATEGORY_DEFAULT_DESCRIPTIONS,
  auditProductSeo,
  buildCategoryPath,
  buildSitemapXml,
  normalizeCanonicalOrigin,
  slugifySeo,
  type CategorySeoMeta,
} from '../lib/seo';

interface SeoOverviewAdminProps {
  products: Product[];
  settings: StoreSettings;
  aboutContent: AboutContent;
  onSaveSettings: (settings: StoreSettings) => void;
  onEditProduct: (product: Product) => void;
}

export function SeoOverviewAdmin({
  products,
  settings,
  aboutContent,
  onSaveSettings,
  onEditProduct,
}: SeoOverviewAdminProps) {
  const hiddenCategories = settings.hiddenCategories ?? [];
  const currentSeo = settings.seoMeta ?? {};

  const [canonicalOrigin, setCanonicalOrigin] = useState(
    currentSeo.canonicalOrigin || 'https://erisbd.store'
  );
  const [ga4MeasurementId, setGa4MeasurementId] = useState(
    currentSeo.ga4MeasurementId || ''
  );
  const [gscVerificationCode, setGscVerificationCode] = useState(
    currentSeo.gscVerificationCode || ''
  );
  const [categoryDrafts, setCategoryDrafts] = useState<Record<string, CategorySeoMeta>>(
    () => ({ ...(currentSeo.categories ?? {}) })
  );
  const [savedFlag, setSavedFlag] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [issueFilter, setIssueFilter] = useState<'all' | 'errors' | 'missing_meta' | 'missing_alt'>('all');

  const resolvedOrigin = normalizeCanonicalOrigin(canonicalOrigin);

  const auditSummary = useMemo(() => {
    const published = products.filter(
      (p) => p.isIndexable !== false && !hiddenCategories.includes(p.category)
    );
    const missingTitle = products.filter((p) => !p.seoTitle?.trim());
    const missingDesc = products.filter((p) => !p.seoDescription?.trim());
    const missingAlt = products.filter(
      (p) =>
        !p.imageAlt?.trim() &&
        !(p.images ?? []).some((img) => !img.isSpecCard && img.alt?.trim())
    );
    const missingImage = products.filter(
      (p) => !(p.images ?? []).some((img) => !img.isSpecCard && img.url?.trim())
    );

    // Detect duplicate slugs
    const slugCounts = new Map<string, number>();
    for (const p of products) {
      const slug = slugifySeo(p.seoSlug?.trim() || p.title || '');
      if (slug) slugCounts.set(slug, (slugCounts.get(slug) ?? 0) + 1);
    }
    const duplicateSlugProducts = products.filter((p) => {
      const slug = slugifySeo(p.seoSlug?.trim() || p.title || '');
      return slug && (slugCounts.get(slug) ?? 0) > 1;
    });

    const categoriesMissingMeta = ALL_PUBLIC_CATEGORIES.filter(
      (cat) =>
        !hiddenCategories.includes(cat) &&
        (!categoryDrafts[cat]?.seoTitle?.trim() || !categoryDrafts[cat]?.seoDescription?.trim())
    );

    const productIssues = products
      .map((product) => ({
        product,
        issues: auditProductSeo(product, products, hiddenCategories),
      }))
      .filter((entry) => entry.issues.length > 0);

    const sitemapXml = buildSitemapXml({
      origin: resolvedOrigin,
      products,
      hiddenCategories,
      aboutPublished: aboutContent.published,
      aboutUpdatedAt: aboutContent.updatedAt,
      categoryMeta: categoryDrafts,
    });
    const sitemapUrlCount = (sitemapXml.match(/<url>/g) ?? []).length;

    return {
      publishedCount: published.length,
      missingTitleCount: missingTitle.length,
      missingDescCount: missingDesc.length,
      missingAltCount: missingAlt.length,
      missingImageCount: missingImage.length,
      duplicateSlugCount: duplicateSlugProducts.length,
      categoriesMissingMetaCount: categoriesMissingMeta.length,
      sitemapUrlCount,
      productIssues,
    };
  }, [products, hiddenCategories, categoryDrafts, resolvedOrigin, aboutContent]);

  const filteredIssues = useMemo(() => {
    return auditSummary.productIssues.filter(({ issues }) => {
      if (issueFilter === 'errors') return issues.some((i) => i.severity === 'error');
      if (issueFilter === 'missing_meta')
        return issues.some((i) => i.code === 'missing_title' || i.code === 'missing_description');
      if (issueFilter === 'missing_alt') return issues.some((i) => i.code === 'missing_alt');
      return true;
    });
  }, [auditSummary.productIssues, issueFilter]);

  const handleSaveSeoSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedGa4 = ga4MeasurementId.trim().toUpperCase();
    const nextSettings: StoreSettings = {
      ...settings,
      seoMeta: {
        canonicalOrigin: normalizeCanonicalOrigin(canonicalOrigin),
        ga4MeasurementId: cleanedGa4 || undefined,
        gscVerificationCode: gscVerificationCode.trim() || undefined,
        categories: categoryDrafts,
      },
    };
    onSaveSettings(nextSettings);
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 2500);
  };

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedUrl(label);
      window.setTimeout(() => setCopiedUrl(null), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const updateCategoryField = (
    cat: ProductCategory,
    field: keyof CategorySeoMeta,
    value: string | boolean
  ) => {
    setCategoryDrafts((prev) => ({
      ...prev,
      [cat]: {
        ...(prev[cat] ?? {}),
        [field]: value,
      },
    }));
  };

  const liveEndpoints = [
    { label: 'Sitemap XML', url: `${resolvedOrigin}/sitemap.xml` },
    { label: 'Robots.txt', url: `${resolvedOrigin}/robots.txt` },
    { label: 'Google Merchant Feed', url: `${resolvedOrigin}/api/google-feed` },
    { label: 'Meta Catalog Feed', url: `${resolvedOrigin}/api/meta-catalog` },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-neutral-500">Search &amp; Organic Growth</p>
          <h1 className="mt-1 font-display text-3xl font-medium text-neutral-950">
            SEO Overview
          </h1>
          <p className="mt-1 text-xs text-neutral-500">
            Metrics below reflect live catalog data. Actual Google impressions, clicks, and indexing status are available inside Google Search Console.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIssueFilter('all')}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Re-scan Catalog ({products.length})
        </button>
      </div>

      {/* Live DB-Derived KPI Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-lg border border-neutral-200 bg-white p-4">
          <p className="text-[11px] font-medium text-neutral-500">Indexable Products</p>
          <p className="mt-1.5 font-display text-2xl font-medium tabular-nums text-[#16423C]">
            {auditSummary.publishedCount}
          </p>
          <p className="mt-0.5 text-[11px] text-neutral-400">of {products.length} total</p>
        </div>
        <div className="rounded-lg border border-neutral-200 bg-white p-4">
          <p className="text-[11px] font-medium text-neutral-500">Sitemap URLs</p>
          <p className="mt-1.5 font-display text-2xl font-medium tabular-nums text-neutral-950">
            {auditSummary.sitemapUrlCount}
          </p>
          <p className="mt-0.5 text-[11px] text-neutral-400">Home, About, cats &amp; items</p>
        </div>
        <div className="rounded-lg border border-neutral-200 bg-white p-4">
          <p className="text-[11px] font-medium text-neutral-500">Missing Custom Title</p>
          <p className="mt-1.5 font-display text-2xl font-medium tabular-nums text-neutral-950">
            {auditSummary.missingTitleCount}
          </p>
          <p className="mt-0.5 text-[11px] text-neutral-400">Auto-default active</p>
        </div>
        <div className="rounded-lg border border-neutral-200 bg-white p-4">
          <p className="text-[11px] font-medium text-neutral-500">Missing Description</p>
          <p className="mt-1.5 font-display text-2xl font-medium tabular-nums text-neutral-950">
            {auditSummary.missingDescCount}
          </p>
          <p className="mt-0.5 text-[11px] text-neutral-400">Auto-default active</p>
        </div>
        <div className="rounded-lg border border-neutral-200 bg-white p-4">
          <p className="text-[11px] font-medium text-neutral-500">Missing Image / ALT</p>
          <p
            className={`mt-1.5 font-display text-2xl font-medium tabular-nums ${
              auditSummary.missingImageCount > 0 ? 'text-red-700' : 'text-neutral-950'
            }`}
          >
            {auditSummary.missingImageCount} / {auditSummary.missingAltCount}
          </p>
          <p className="mt-0.5 text-[11px] text-neutral-400">No photo / no ALT</p>
        </div>
        <div className="rounded-lg border border-neutral-200 bg-white p-4">
          <p className="text-[11px] font-medium text-neutral-500">Duplicate Slugs</p>
          <p
            className={`mt-1.5 font-display text-2xl font-medium tabular-nums ${
              auditSummary.duplicateSlugCount > 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {auditSummary.duplicateSlugCount}
          </p>
          <p className="mt-0.5 text-[11px] text-neutral-400">
            {auditSummary.categoriesMissingMetaCount} cats w/ default meta
          </p>
        </div>
      </div>

      {/* Site SEO & Google Integrations */}
      <form onSubmit={handleSaveSeoSettings} className="space-y-6">
        <div className="rounded-lg border border-neutral-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-[#16423C]" />
              <h2 className="font-sans text-sm font-semibold text-neutral-950">
                Canonical Domain &amp; Google Integrations
              </h2>
            </div>
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#16423C] px-4 text-xs font-medium text-white hover:bg-[#0F2F2B]"
            >
              {savedFlag ? <Check className="h-3.5 w-3.5" /> : null}
              {savedFlag ? 'Saved SEO Settings' : 'Save SEO Settings'}
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-neutral-700">
                Canonical Site Origin
              </label>
              <input
                type="url"
                value={canonicalOrigin}
                onChange={(e) => setCanonicalOrigin(e.target.value)}
                placeholder="https://erisbd.store"
                className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 text-sm"
              />
              <p className="mt-1 text-[11px] text-neutral-400">
                Used for canonical tags, sitemaps, and product feeds.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700">
                GA4 Measurement ID (Optional)
              </label>
              <input
                type="text"
                value={ga4MeasurementId}
                onChange={(e) => setGa4MeasurementId(e.target.value)}
                placeholder="G-XXXXXXXXXX"
                className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 font-mono text-sm uppercase"
              />
              <p className="mt-1 text-[11px] text-neutral-400">
                Tracks views, cart, checkout, and purchases without affecting speed when blank.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700">
                Google Search Console Verification Code
              </label>
              <input
                type="text"
                value={gscVerificationCode}
                onChange={(e) => setGscVerificationCode(e.target.value)}
                placeholder="Paste content token only"
                className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 font-mono text-sm"
              />
              <p className="mt-1 text-[11px] text-neutral-400">
                Injected automatically into homepage &amp; public HTML meta tag.
              </p>
            </div>
          </div>

          {/* Live Feed & Crawl Endpoints */}
          <div className="mt-6 border-t border-neutral-100 pt-5">
            <p className="text-xs font-semibold text-neutral-800">
              Live Crawling &amp; Merchant Feed Endpoints
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {liveEndpoints.map((ep) => (
                <div
                  key={ep.label}
                  className="flex items-center justify-between gap-2 rounded-md border border-neutral-200 bg-[#FAFAFA] px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-neutral-700">{ep.label}</p>
                    <p className="truncate font-mono text-[11px] text-neutral-500">{ep.url}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopy(ep.label, ep.url)}
                      className="inline-flex h-7 items-center gap-1 rounded border border-neutral-300 bg-white px-2 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50"
                    >
                      {copiedUrl === ep.label ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      {copiedUrl === ep.label ? 'Copied' : 'Copy'}
                    </button>
                    <a
                      href={ep.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-7 w-7 items-center justify-center rounded border border-neutral-300 bg-white text-neutral-600 hover:text-[#16423C]"
                      aria-label={`Open ${ep.label}`}
                    >
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Category SEO Editor */}
        <div className="rounded-lg border border-neutral-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4">
            <div className="flex items-center gap-2">
              <Search className="h-4 w-4 text-[#16423C]" />
              <h2 className="font-sans text-sm font-semibold text-neutral-950">
                Category Page SEO Metadata
              </h2>
            </div>
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#16423C] bg-white px-4 text-xs font-medium text-[#16423C] hover:bg-[#EEF4F2]"
            >
              Save Category SEO
            </button>
          </div>
          <p className="mt-2 text-xs text-neutral-500">
            Leave blank to use clean auto-generated descriptions. Category URLs automatically follow <span className="font-mono">/categories/&lt;slug&gt;</span>.
          </p>

          <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {ALL_PUBLIC_CATEGORIES.map((cat) => {
              const draft = categoryDrafts[cat] ?? {};
              const isHidden = hiddenCategories.includes(cat);
              const isIndexable = draft.isIndexable !== false && !isHidden;
              return (
                <div
                  key={cat}
                  className="rounded-lg border border-neutral-200 bg-[#FAFAFA] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-neutral-900">{cat}</p>
                      <p className="font-mono text-[11px] text-neutral-500">
                        {buildCategoryPath(cat)}
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-1.5 text-xs text-neutral-700">
                      <input
                        type="checkbox"
                        checked={isIndexable}
                        disabled={isHidden}
                        onChange={(e) =>
                          updateCategoryField(cat, 'isIndexable', e.target.checked)
                        }
                        className="rounded border-neutral-300 text-[#16423C]"
                      />
                      {isHidden ? 'Hidden' : 'Indexable'}
                    </label>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-neutral-600">
                      SEO Title
                    </label>
                    <input
                      type="text"
                      value={draft.seoTitle ?? ''}
                      onChange={(e) => updateCategoryField(cat, 'seoTitle', e.target.value)}
                      placeholder={`${cat} | ${settings.storeName}`}
                      className="mt-1 h-9 w-full rounded-md border border-neutral-300 bg-white px-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-600">
                      Meta Description
                    </label>
                    <textarea
                      rows={2}
                      value={draft.seoDescription ?? ''}
                      onChange={(e) =>
                        updateCategoryField(cat, 'seoDescription', e.target.value)
                      }
                      placeholder={CATEGORY_DEFAULT_DESCRIPTIONS[cat]}
                      className="mt-1 w-full rounded-md border border-neutral-300 bg-white p-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-neutral-600">
                      Optional Intro Copy (shown under category heading)
                    </label>
                    <input
                      type="text"
                      value={draft.intro ?? ''}
                      onChange={(e) => updateCategoryField(cat, 'intro', e.target.value)}
                      placeholder="Short helpful line for shoppers & search engines"
                      className="mt-1 h-9 w-full rounded-md border border-neutral-300 bg-white px-2.5 text-xs"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </form>

      {/* Product SEO Issues Table */}
      <div className="rounded-lg border border-neutral-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#16423C]" />
            <h2 className="font-sans text-sm font-semibold text-neutral-950">
              Product SEO Health ({filteredIssues.length})
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'All Issues'],
                ['errors', 'Critical Errors'],
                ['missing_meta', 'Missing Custom Meta'],
                ['missing_alt', 'Missing ALT'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setIssueFilter(key)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  issueFilter === key
                    ? 'bg-[#16423C] text-white'
                    : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filteredIssues.length === 0 ? (
          <div className="flex items-center gap-2 py-8 text-sm text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            No issues found in this filter.
          </div>
        ) : (
          <div className="mt-4 divide-y divide-neutral-100">
            {filteredIssues.map(({ product, issues }) => {
              const hasError = issues.some((i) => i.severity === 'error');
              return (
                <div
                  key={product.id}
                  className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-neutral-900">{product.title}</p>
                      <span className="font-mono text-[11px] text-neutral-500">
                        {product.sku}
                      </span>
                      <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium text-neutral-600">
                        {product.category}
                      </span>
                    </div>
                    <ul className="mt-1.5 space-y-1">
                      {issues.map((issue) => (
                        <li
                          key={issue.code}
                          className={`flex items-start gap-1.5 text-xs ${
                            issue.severity === 'error' ? 'text-red-700' : 'text-amber-800'
                          }`}
                        >
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>{issue.message}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => onEditProduct(product)}
                    className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-3 text-xs font-medium ${
                      hasError
                        ? 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100'
                        : 'border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-50'
                    }`}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit SEO
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
