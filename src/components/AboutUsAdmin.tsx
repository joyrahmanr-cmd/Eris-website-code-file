import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  AboutContent,
  AboutSection,
  AboutSectionType,
  StoreSettings,
} from '../types';
import type { SupabaseStatus } from '../lib/supabase';
import { isSafeDestinationUrl } from '../utils/store';
import { AboutUsPage } from './AboutUsPage';

interface AboutUsAdminProps {
  content: AboutContent;
  settings: StoreSettings;
  supabaseStatus: SupabaseStatus;
  supabaseAdminEmail: string | null;
  onSave: (next: AboutContent) => Promise<{ ok: boolean; error?: string }> | void;
  onUploadImage: (
    file: File,
    folderPath: string
  ) => Promise<{ url: string | null; error: string | null }>;
}

const SECTION_TYPE_LABELS: Record<AboutSectionType, string> = {
  story: 'Brand Story',
  mission: 'Mission',
  vision: 'Vision',
  why_us: 'Why Choose Us (Highlights)',
  text_image: 'Text & Image Block',
  contact: 'Contact & Location Block',
};

export function AboutUsAdmin({
  content,
  settings,
  supabaseStatus,
  supabaseAdminEmail,
  onSave,
  onUploadImage,
}: AboutUsAdminProps) {
  const [draft, setDraft] = useState<AboutContent>(content);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    setDraft(content);
  }, [content]);

  const updateSection = (id: string, patch: Partial<AboutSection>) => {
    setDraft((curr) => ({
      ...curr,
      sections: curr.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const moveSection = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draft.sections.length) return;
    setDraft((curr) => {
      const next = [...curr.sections];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return { ...curr, sections: next };
    });
  };

  const addSection = (type: AboutSectionType) => {
    const newSec: AboutSection = {
      id: `about-${Date.now()}`,
      type,
      title: SECTION_TYPE_LABELS[type],
      body:
        type === 'contact'
          ? 'Reach out anytime for sizing help, order updates, or bulk inquiries.'
          : '',
      bullets: type === 'why_us' ? ['Quality checked before dispatch', 'Cash on Delivery nationwide'] : undefined,
      imagePosition: 'right',
    };
    setDraft((curr) => ({ ...curr, sections: [...curr.sections, newSec] }));
  };

  const removeSection = (id: string) => {
    setDraft((curr) => ({
      ...curr,
      sections: curr.sections.filter((s) => s.id !== id),
    }));
  };

  const handleImageUpload = async (sectionId: string, file: File) => {
    setSaveError(null);
    if (supabaseStatus === 'connected' && supabaseAdminEmail) {
      setUploadingId(sectionId);
      const res = await onUploadImage(file, 'about');
      setUploadingId(null);
      if (res.error || !res.url) {
        setSaveError(res.error || 'Could not upload image. Please try again.');
        return;
      }
      updateSection(sectionId, { imageUrl: res.url });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateSection(sectionId, { imageUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSavedBanner(null);

    if (!draft.headline.trim()) {
      setSaveError('Please enter a page headline.');
      return;
    }

    for (const sec of draft.sections) {
      if (sec.imageUrl && sec.imageUrl.trim() && !isSafeDestinationUrl(sec.imageUrl.trim())) {
        setSaveError(`Invalid image URL in "${sec.title}". Use https://, http://, or a /path.`);
        return;
      }
    }

    const cleaned: AboutContent = {
      ...draft,
      headline: draft.headline.trim(),
      subheadline: draft.subheadline.trim(),
      sections: draft.sections.map((s) => ({
        ...s,
        title: s.title.trim() || SECTION_TYPE_LABELS[s.type],
        body: s.body.trim(),
        imageUrl: s.imageUrl?.trim() || undefined,
        imageAlt: s.imageAlt?.trim() || undefined,
        bullets: s.bullets
          ? s.bullets.map((b) => b.trim()).filter(Boolean)
          : undefined,
      })),
      updatedAt: new Date().toISOString(),
    };

    setSaving(true);
    try {
      const res = await onSave(cleaned);
      if (res && !res.ok) {
        setSaveError(res.error || 'Failed to save About Us content.');
      } else {
        setSavedBanner('About Us page saved and updated live.');
        window.setTimeout(() => setSavedBanner(null), 3500);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-neutral-500">Page Content CMS</p>
          <h1 className="mt-1 font-display text-3xl font-medium text-neutral-950">
            About Us Page
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 hover:bg-neutral-50"
          >
            <Eye className="h-4 w-4" />
            Preview
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#16423C] px-5 text-sm font-semibold text-white hover:bg-[#0F2F2B] disabled:opacity-60"
          >
            <Check className="h-4 w-4" />
            {saving ? 'Saving…' : 'Save Page'}
          </button>
        </div>
      </div>

      {saveError && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {saveError}
        </div>
      )}
      {savedBanner && (
        <div className="rounded-md border border-[#16423C]/20 bg-[#EEF4F2] px-4 py-3 text-xs font-medium text-[#16423C]">
          {savedBanner}
        </div>
      )}

      {/* Header & Publish Toggle */}
      <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-sans text-sm font-semibold text-neutral-950">
              Page Visibility &amp; Hero Intro
            </h2>
            <p className="mt-0.5 text-xs text-neutral-500">
              Public route: <span className="font-mono text-neutral-700">/about</span>
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium text-neutral-800">
            <span>{draft.published ? 'Published' : 'Unpublished (Draft)'}</span>
            <button
              type="button"
              role="switch"
              aria-checked={draft.published}
              onClick={() => setDraft((curr) => ({ ...curr, published: !curr.published }))}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                draft.published ? 'bg-[#16423C]' : 'bg-neutral-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                  draft.published ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </label>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-neutral-700">Headline *</label>
            <input
              type="text"
              required
              value={draft.headline}
              onChange={(e) => setDraft({ ...draft, headline: e.target.value })}
              className="mt-1 h-10 w-full rounded-md border border-neutral-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700">Subheadline</label>
            <textarea
              rows={2}
              value={draft.subheadline}
              onChange={(e) => setDraft({ ...draft, subheadline: e.target.value })}
              className="mt-1 w-full rounded-md border border-neutral-300 p-3 text-sm"
            />
          </div>
        </div>
      </div>

      {/* Sections Builder */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-sans text-sm font-semibold text-neutral-950">
            Content Sections ({draft.sections.length})
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              ['story', 'mission', 'vision', 'why_us', 'text_image', 'contact'] as AboutSectionType[]
            ).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => addSection(t)}
                className="inline-flex h-8 items-center gap-1 rounded border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
              >
                <Plus className="h-3 w-3" />
                {t === 'text_image'
                  ? 'Text + Image'
                  : t === 'why_us'
                  ? 'Why Us'
                  : t.charAt(0).toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {draft.sections.length === 0 ? (
          <div className="rounded-lg border border-dashed border-neutral-300 bg-white p-8 text-center text-xs text-neutral-500">
            No sections yet. Use the buttons above to add your brand story, mission, highlights, or contact details.
          </div>
        ) : (
          <div className="space-y-4">
            {draft.sections.map((sec, idx) => (
              <div
                key={sec.id}
                className="space-y-4 rounded-lg border border-neutral-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#EEF4F2] px-2 py-0.5 text-[11px] font-semibold text-[#16423C]">
                      {SECTION_TYPE_LABELS[sec.type]}
                    </span>
                    <span className="text-xs text-neutral-400">Section {idx + 1}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSection(idx, -1)}
                      aria-label="Move section up"
                      className="rounded p-1.5 text-neutral-500 hover:bg-neutral-100 disabled:opacity-30"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === draft.sections.length - 1}
                      onClick={() => moveSection(idx, 1)}
                      aria-label="Move section down"
                      className="rounded p-1.5 text-neutral-500 hover:bg-neutral-100 disabled:opacity-30"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSection(sec.id)}
                      aria-label={`Delete section ${sec.title}`}
                      className="rounded p-1.5 text-neutral-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700">Section Title</label>
                    <input
                      type="text"
                      value={sec.title}
                      onChange={(e) => updateSection(sec.id, { title: e.target.value })}
                      className="mt-1 h-9 w-full rounded border border-neutral-300 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700">Section Type</label>
                    <select
                      value={sec.type}
                      onChange={(e) =>
                        updateSection(sec.id, { type: e.target.value as AboutSectionType })
                      }
                      className="mt-1 h-9 w-full rounded border border-neutral-300 bg-white px-2.5 text-sm"
                    >
                      {(Object.keys(SECTION_TYPE_LABELS) as AboutSectionType[]).map((k) => (
                        <option key={k} value={k}>
                          {SECTION_TYPE_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-neutral-700">Body Text</label>
                    <textarea
                      rows={3}
                      value={sec.body}
                      onChange={(e) => updateSection(sec.id, { body: e.target.value })}
                      placeholder="Write clear, honest details about your brand..."
                      className="mt-1 w-full rounded border border-neutral-300 p-2.5 text-sm"
                    />
                  </div>

                  {(sec.type === 'why_us' || (sec.bullets && sec.bullets.length > 0)) && (
                    <div className="sm:col-span-2 space-y-2">
                      <label className="block text-xs font-medium text-neutral-700">
                        Bullet Points (one per line)
                      </label>
                      <textarea
                        rows={3}
                        value={(sec.bullets ?? []).join('\n')}
                        onChange={(e) =>
                          updateSection(sec.id, {
                            bullets: e.target.value.split('\n'),
                          })
                        }
                        placeholder="Curated quality checks&#10;Cash on Delivery nationwide"
                        className="w-full rounded border border-neutral-300 p-2.5 text-sm"
                      />
                    </div>
                  )}

                  {sec.type !== 'contact' && (
                    <div className="sm:col-span-2 space-y-2 rounded-md border border-neutral-200 bg-[#FAFAFA] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-neutral-700">
                          Section Image (optional)
                        </span>
                        <div className="flex items-center gap-2">
                          <select
                            value={sec.imagePosition ?? 'right'}
                            onChange={(e) =>
                              updateSection(sec.id, {
                                imagePosition: e.target.value as 'left' | 'right',
                              })
                            }
                            aria-label="Image position"
                            className="h-8 rounded border border-neutral-300 bg-white px-2 text-xs"
                          >
                            <option value="right">Image Right</option>
                            <option value="left">Image Left</option>
                          </select>
                          <label className="inline-flex h-8 cursor-pointer items-center gap-1 rounded border border-neutral-300 bg-white px-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100">
                            <Upload className="h-3.5 w-3.5" />
                            {uploadingId === sec.id ? 'Uploading…' : 'Upload'}
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/gif"
                              disabled={uploadingId === sec.id}
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) void handleImageUpload(sec.id, file);
                              }}
                            />
                          </label>
                          {sec.imageUrl && (
                            <button
                              type="button"
                              onClick={() => updateSection(sec.id, { imageUrl: undefined })}
                              className="inline-flex h-8 items-center gap-1 rounded border border-red-200 bg-white px-2.5 text-xs font-medium text-red-600 hover:bg-red-50"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        {sec.imageUrl && isSafeDestinationUrl(sec.imageUrl) && (
                          <img
                            src={sec.imageUrl}
                            alt={sec.imageAlt || sec.title}
                            referrerPolicy="no-referrer"
                            className="h-16 w-24 shrink-0 rounded border border-neutral-200 object-cover"
                          />
                        )}
                        <input
                          type="text"
                          value={sec.imageUrl ?? ''}
                          onChange={(e) =>
                            updateSection(sec.id, { imageUrl: e.target.value })
                          }
                          placeholder="Paste image URL (https://...) or upload a photo"
                          className="h-9 flex-1 rounded border border-neutral-300 bg-white px-2.5 text-xs"
                        />
                        <input
                          type="text"
                          value={sec.imageAlt ?? ''}
                          onChange={(e) =>
                            updateSection(sec.id, { imageAlt: e.target.value })
                          }
                          placeholder="Image alt text"
                          className="h-9 sm:w-44 rounded border border-neutral-300 bg-white px-2.5 text-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-[2px]">
          <div className="relative my-6 w-full max-w-5xl overflow-hidden rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-neutral-200 bg-[#FAFAFA] px-5 py-3">
              <p className="text-xs font-semibold text-neutral-800">
                About Us Preview ({draft.published ? 'Published' : 'Draft — hidden publicly'})
              </p>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                aria-label="Close preview"
                className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[82vh] overflow-y-auto">
              <AboutUsPage
                content={{ ...draft, published: true }}
                settings={settings}
                onBack={() => setPreviewOpen(false)}
                onExploreCatalog={() => setPreviewOpen(false)}
              />
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
