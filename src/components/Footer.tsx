import { Mail, MapPin, MessageCircle, PhoneCall } from 'lucide-react';
import type { ProductCategory, StoreSettings } from '../types';
import { buildWhatsAppUrl } from '../utils/store';

import type { PolicyType } from './PolicyModal';

interface FooterProps {
  settings: StoreSettings;
  onSelectCategory: (cat: ProductCategory | 'All') => void;
  onOpenAbout?: () => void;
  onOpenTrackOrder: () => void;
  onOpenPolicy: (policy: PolicyType) => void;
}

const SUPPORT_24_7_DISPLAY = '01772195637';
const SUPPORT_24_7_TEL = '+8801772195637';

const SOCIAL_LINKS = [
  {
    name: 'Facebook',
    href: 'https://www.facebook.com/waytotheEris/',
    bgClass: 'hover:bg-[#1877F2] hover:border-[#1877F2] hover:text-white',
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M13.5 21v-8.1h2.7l.4-3.1h-3.1V7.8c0-.9.3-1.5 1.6-1.5h1.7V3.5c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.1H7.3v3.1h2.8V21h3.4z" />
      </svg>
    ),
  },
  {
    name: 'Instagram',
    href: 'https://www.instagram.com/waytoeris/?hl=en',
    bgClass: 'hover:bg-[#E4405F] hover:border-[#E4405F] hover:text-white',
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  {
    name: 'TikTok',
    href: 'https://www.tiktok.com/@erisbd.store?is_from_webapp=1&sender_device=pc',
    bgClass: 'hover:bg-neutral-950 hover:border-neutral-950 hover:text-white',
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M19.6 7.8a4.7 4.7 0 0 1-3.4-1.4 4.7 4.7 0 0 1-1.3-3.2V3h-3.1v12.4a2.6 2.6 0 1 1-2.6-2.6c.3 0 .6 0 .8.1V9.7a5.7 5.7 0 1 0 4.9 5.7V9.1a7.8 7.8 0 0 0 4.7 1.6V7.8z" />
      </svg>
    ),
  },
];

export function Footer({
  settings,
  onSelectCategory,
  onOpenAbout,
  onOpenTrackOrder,
  onOpenPolicy,
}: FooterProps) {
  const displayPhone = settings.supportPhone || `+${settings.whatsappNumber}`;

  return (
    <footer className="border-t border-[#ECEAE5] bg-white">
      <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10">
        <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-start">
          {/* Brand, Contact & Socials */}
          <div className="space-y-4">
            <p className="font-display text-2xl font-semibold tracking-tight text-[#1C1C1C]">
              {settings.storeName}
            </p>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#6B6862]">
              <a
                href={`tel:${SUPPORT_24_7_TEL}`}
                className="inline-flex items-center gap-1.5 font-medium text-[#1C1C1C] hover:text-[#C84C18]"
              >
                <PhoneCall className="h-3.5 w-3.5 text-[#C84C18]" />
                <span className="tabular-nums">24/7 Support: {SUPPORT_24_7_DISPLAY}</span>
              </a>
              <a
                href={buildWhatsAppUrl(
                  settings.whatsappNumber,
                  `Assalamu Alaikum ${settings.storeName}, I have a question about a product.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-[#15803D]"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#15803D]" />
                <span className="tabular-nums">{displayPhone}</span>
              </a>
              <a
                href={`mailto:${settings.supportEmail}`}
                className="inline-flex items-center gap-1.5 hover:text-[#C84C18]"
              >
                <Mail className="h-3.5 w-3.5 text-[#C84C18]" />
                <span>{settings.supportEmail}</span>
              </a>
              {settings.showroomAddress && (
                <span className="inline-flex items-center gap-1.5 text-[#6B6862]">
                  <MapPin className="h-3.5 w-3.5 text-[#C84C18]" />
                  <span>{settings.showroomAddress}</span>
                </span>
              )}
            </div>

            {/* Social Media Links */}
            <div className="flex items-center gap-2.5 pt-1">
              {SOCIAL_LINKS.map((social) => (
                <a
                  key={social.name}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Follow ${settings.storeName} on ${social.name}`}
                  title={social.name}
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#ECEAE5] bg-[#FAF9F6] text-[#1C1C1C] transition-colors ${social.bgClass}`}
                >
                  {social.icon}
                </a>
              ))}
            </div>
          </div>

          {/* Categories & Order Tracking */}
          <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6 gap-y-2.5 text-sm text-neutral-600 lg:max-w-xl lg:justify-end">
            {(
              [
                'All',
                'Trending Product',
                'Combo Offer',
                'Pre-Order Products',
                'T-Shirt',
                'Bags',
                'Jewelry',
                'Lifestyle Product',
                'Electronic Gadget',
                'Toy',
              ] as const
            )
              .filter(
                (cat) => cat === 'All' || !(settings.hiddenCategories ?? []).includes(cat)
              )
              .map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onSelectCategory(cat)}
                  className="hover:text-[#C84C18]"
                >
                  {cat === 'All' ? 'All' : cat}
                </button>
              ))}
            {onOpenAbout && (
              <button type="button" onClick={onOpenAbout} className="hover:text-[#C84C18]">
                About Us
              </button>
            )}
            <button type="button" onClick={onOpenTrackOrder} className="hover:text-[#C84C18]">
              Track Order
            </button>
          </nav>
        </div>

        {/* Bottom Copyright + Payment Support Icons */}
        <div className="mt-8 flex flex-col justify-between gap-4 border-t border-neutral-100 pt-5 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-neutral-500">
            <p className="text-neutral-400">
              © {new Date().getFullYear()} {settings.storeName}
            </p>
            <span aria-hidden="true" className="hidden text-neutral-300 sm:inline">·</span>
            <button
              type="button"
              onClick={() => onOpenPolicy('privacy')}
              className="hover:text-[#C84C18]"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenPolicy('terms')}
              className="hover:text-[#C84C18]"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => onOpenPolicy('returns')}
              className="hover:text-[#C84C18]"
            >
              Return Policy
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2" aria-label="Accepted payment methods">
            <span className="text-[11px] font-medium text-neutral-400 mr-1">We accept</span>
            {/* bKash badge */}
            <span className="inline-flex h-7 items-center gap-1.5 rounded border border-[#E2136E]/25 bg-[#FFF0F6] px-2.5 text-[11px] font-semibold text-[#C2105E]">
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12.7 3 4 12.2l6.1 1.4L12.7 3zm1.2.4-2.3 9.7 7.1-1.9-4.8-7.8zm-2.4 10.7L4.7 13.3l3.1 6.2 3.7-5.4zm1.5-.3-2.6 5.9 6.6-2.4-4-3.5z" />
              </svg>
              bKash
            </span>
            {/* Nagad badge */}
            <span className="inline-flex h-7 items-center gap-1.5 rounded border border-[#F6921E]/30 bg-[#FFF7ED] px-2.5 text-[11px] font-semibold text-[#C2410C]">
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 15.5a5.5 5.5 0 0 1-3.9-9.4L12 12l3.9-3.9A5.5 5.5 0 0 1 12 17.5z" />
              </svg>
              Nagad
            </span>
            {/* Cash on Delivery badge */}
            <span className="inline-flex h-7 items-center rounded-full border border-[#C84C18]/25 bg-[#FDF0EA] px-2.5 text-[11px] font-semibold text-[#C84C18]">
              Cash on Delivery
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
