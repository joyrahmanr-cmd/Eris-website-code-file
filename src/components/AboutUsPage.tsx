import { ArrowLeft, Mail, MapPin, MessageCircle, Phone, ShieldCheck } from 'lucide-react';
import type { AboutContent, AboutSection, StoreSettings } from '../types';
import { buildWhatsAppUrl, isSafeDestinationUrl } from '../utils/store';

interface AboutUsPageProps {
  content: AboutContent;
  settings: StoreSettings;
  onBack: () => void;
  onExploreCatalog: () => void;
}

function SectionBlock({
  section,
  settings,
}: {
  section: AboutSection;
  settings: StoreSettings;
}) {
  const safeImage =
    section.imageUrl && isSafeDestinationUrl(section.imageUrl) ? section.imageUrl : '';
  const bullets = (section.bullets ?? []).filter((b) => b.trim().length > 0);
  const imageFirst = section.imagePosition === 'left';

  if (section.type === 'contact') {
    return (
      <section className="rounded-xl border border-neutral-200 bg-[#FAFAFA] p-6 sm:p-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-3">
            <h2 className="font-display text-2xl font-medium text-neutral-950 sm:text-3xl">
              {section.title}
            </h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-neutral-600 sm:text-base">
              {section.body}
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <a
                href={buildWhatsAppUrl(
                  settings.whatsappNumber,
                  `Hello ${settings.storeName}, I would like to learn more about your products.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-2 rounded-md bg-[#15803D] px-4 text-sm font-medium text-white hover:bg-[#166534] transition-colors"
              >
                <MessageCircle className="h-4 w-4" />
                Chat on WhatsApp
              </a>
              <a
                href={`mailto:${settings.supportEmail}`}
                className="inline-flex h-10 items-center gap-2 rounded-md border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 hover:bg-neutral-50 transition-colors"
              >
                <Mail className="h-4 w-4" />
                Email Us
              </a>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-3 rounded-lg border border-neutral-200 bg-white p-5 text-sm text-neutral-700">
            <div className="flex items-start gap-3">
              <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[#C84C18]" />
              <div>
                <p className="text-xs font-medium text-neutral-500">Phone / Support</p>
                <p className="font-medium tabular-nums text-neutral-950">{settings.supportPhone}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#C84C18]" />
              <div>
                <p className="text-xs font-medium text-neutral-500">Email</p>
                <p className="font-medium text-neutral-950">{settings.supportEmail}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#C84C18]" />
              <div>
                <p className="text-xs font-medium text-neutral-500">Location</p>
                <p className="font-medium text-neutral-950">{settings.showroomAddress}</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (section.type === 'why_us') {
    return (
      <section className="rounded-xl border border-neutral-200 bg-white p-6 sm:p-8 space-y-5">
        <div className="max-w-2xl space-y-2">
          <h2 className="font-display text-2xl font-medium text-neutral-950 sm:text-3xl">
            {section.title}
          </h2>
          {section.body && (
            <p className="whitespace-pre-line text-sm leading-relaxed text-neutral-600 sm:text-base">
              {section.body}
            </p>
          )}
        </div>
        {bullets.length > 0 && (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {bullets.map((point, idx) => (
              <li
                key={`${section.id}-bullet-${idx}`}
                className="flex items-start gap-3 rounded-lg border border-neutral-200 bg-[#FAFAFA] p-4 text-sm text-neutral-800"
              >
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#C84C18]" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  if (safeImage) {
    return (
      <section className="grid grid-cols-1 gap-8 items-center lg:grid-cols-12">
        <div
          className={`overflow-hidden rounded-xl border border-neutral-200 bg-[#F5F5F3] lg:col-span-5 ${
            imageFirst ? 'lg:order-1' : 'lg:order-2'
          }`}
        >
          <img
            src={safeImage}
            alt={section.imageAlt || section.title}
            referrerPolicy="no-referrer"
            className="aspect-[4/3] w-full object-cover"
          />
        </div>
        <div
          className={`space-y-4 lg:col-span-7 ${imageFirst ? 'lg:order-2' : 'lg:order-1'}`}
        >
          <h2 className="font-display text-2xl font-medium text-neutral-950 sm:text-3xl">
            {section.title}
          </h2>
          <p className="whitespace-pre-line text-sm leading-relaxed text-neutral-600 sm:text-base">
            {section.body}
          </p>
          {bullets.length > 0 && (
            <ul className="space-y-2 pt-1">
              {bullets.map((point, idx) => (
                <li
                  key={`${section.id}-b-${idx}`}
                  className="flex items-start gap-2.5 text-sm text-neutral-700"
                >
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C84C18]" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    );
  }

  return (
    <section
      className={`rounded-xl border p-6 sm:p-8 space-y-3 ${
        section.type === 'mission' || section.type === 'vision'
          ? 'border-[#C84C18]/15 bg-[#FDF0EA]/50'
          : 'border-neutral-200 bg-white'
      }`}
    >
      <h2 className="font-display text-2xl font-medium text-neutral-950">
        {section.title}
      </h2>
      <p className="max-w-3xl whitespace-pre-line text-sm leading-relaxed text-neutral-700 sm:text-base">
        {section.body}
      </p>
      {bullets.length > 0 && (
        <ul className="space-y-2 pt-2">
          {bullets.map((point, idx) => (
            <li
              key={`${section.id}-b-${idx}`}
              className="flex items-start gap-2.5 text-sm text-neutral-700"
            >
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C84C18]" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function AboutUsPage({
  content,
  settings,
  onBack,
  onExploreCatalog,
}: AboutUsPageProps) {
  if (!content.published) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#C84C18]">
          About {settings.storeName}
        </p>
        <h1 className="mt-2 font-display text-3xl font-medium text-neutral-950">
          This page is currently being updated
        </h1>
        <p className="mt-3 text-sm text-neutral-600">
          Check back soon to read our story, or explore our latest catalog items.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onExploreCatalog}
            className="inline-flex h-10 items-center rounded-md bg-[#C84C18] px-5 text-sm font-medium text-white hover:bg-[#AE4012]"
          >
            Browse Catalog
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#FAF9F6]">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-14 space-y-12">
        <div className="space-y-5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-600 hover:text-[#C84C18] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Storefront
          </button>

          <div className="border-b border-neutral-200 pb-8">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#C84C18]">
              About {settings.storeName}
            </p>
            <h1 className="mt-2 max-w-3xl font-display text-3xl font-medium leading-tight text-neutral-950 sm:text-5xl">
              {content.headline}
            </h1>
            {content.subheadline && (
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-neutral-600 sm:text-lg">
                {content.subheadline}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-10">
          {content.sections.map((section) => (
            <SectionBlock key={section.id} section={section} settings={settings} />
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-neutral-200 pt-8">
          <div>
            <p className="font-display text-xl font-medium text-neutral-950">
              Ready to explore our collection?
            </p>
            <p className="text-sm text-neutral-500">
              Nationwide Cash on Delivery and fast courier dispatch across Bangladesh.
            </p>
          </div>
          <button
            type="button"
            onClick={onExploreCatalog}
            className="inline-flex h-11 items-center rounded-md bg-[#C84C18] px-6 text-sm font-semibold text-white hover:bg-[#AE4012] transition-colors"
          >
            Shop All Products
          </button>
        </div>
      </div>
    </div>
  );
}
