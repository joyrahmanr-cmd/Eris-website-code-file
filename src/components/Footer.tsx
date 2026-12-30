import { Mail, MapPin, MessageCircle } from 'lucide-react';
import type { ProductCategory, StoreSettings } from '../types';
import { buildWhatsAppUrl } from '../utils/store';

interface FooterProps {
  settings: StoreSettings;
  onSelectCategory: (cat: ProductCategory | 'All') => void;
  onOpenTrackOrder: () => void;
}

export function Footer({
  settings,
  onSelectCategory,
  onOpenTrackOrder,
}: FooterProps) {
  const displayPhone = settings.supportPhone || `+${settings.whatsappNumber}`;

  return (
    <footer className="border-t border-neutral-200 bg-white">
      <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10">
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-center">
          <div>
            <p className="font-display text-2xl font-semibold tracking-tight text-neutral-950">
              {settings.storeName}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-neutral-600">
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
                className="inline-flex items-center gap-1.5 hover:text-[#16423C]"
              >
                <Mail className="h-3.5 w-3.5 text-[#16423C]" />
                <span>{settings.supportEmail}</span>
              </a>
              {settings.showroomAddress && (
                <span className="inline-flex items-center gap-1.5 text-neutral-600">
                  <MapPin className="h-3.5 w-3.5 text-[#16423C]" />
                  <span>{settings.showroomAddress}</span>
                </span>
              )}
            </div>
          </div>

          <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-neutral-600">
            {(
              [
                'All',
                'Trending Product',
                'Combo Offer',
                'T-Shirt',
                'Bags',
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
                  className="hover:text-[#16423C]"
                >
                  {cat === 'All' ? 'All' : cat}
                </button>
              ))}
            <button type="button" onClick={onOpenTrackOrder} className="hover:text-[#16423C]">
              Track Order
            </button>
          </nav>
        </div>

        <div className="mt-8 border-t border-neutral-100 pt-5 text-xs text-neutral-400">
          © {new Date().getFullYear()} {settings.storeName}
        </div>
      </div>
    </footer>
  );
}
