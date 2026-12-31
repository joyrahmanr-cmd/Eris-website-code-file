import { X } from 'lucide-react';
import type { StoreSettings } from '../types';

export type PolicyType = 'privacy' | 'terms' | 'returns';

interface PolicyModalProps {
  policy: PolicyType | null;
  settings: StoreSettings;
  onClose: () => void;
}

export function PolicyModal({ policy, settings, onClose }: PolicyModalProps) {
  if (!policy) return null;

  const store = settings.storeName || 'Erisbd.store';
  const email = settings.supportEmail || 'joyrahmanr@gmail.com';
  const support247 = '01772195637';
  const address = settings.showroomAddress || 'Sylhet 3100, Bangladesh';

  const content: Record<
    PolicyType,
    { eyebrow: string; title: string; sections: Array<{ heading: string; body: string }> }
  > = {
    privacy: {
      eyebrow: 'Legal & Data Protection',
      title: 'Privacy Policy',
      sections: [
        {
          heading: 'Information We Collect',
          body: `When you place an order or contact ${store}, we collect the details you provide—such as your full name, Bangladesh mobile number, delivery division/district, street address, payment method, and optional bKash/Nagad transaction ID (TrxID).`,
        },
        {
          heading: 'How We Use Your Information',
          body: 'We use your order details strictly to confirm your purchase, deliver parcels through our courier partners, provide 24/7 customer support, and prevent fraudulent orders. We never sell your personal information to third parties.',
        },
        {
          heading: 'Cookies & Advertising Measurement',
          body: 'Our website uses Meta (Facebook) Pixel and Conversions API to measure site visits, product interest, and completed purchases so we can improve our ads and storefront. Order details sent server-side to Meta are hashed using SHA-256 encryption.',
        },
        {
          heading: 'Data Security & Contact',
          body: `Order records are stored securely with restricted admin-only access. To request removal or correction of your order data, email ${email} or call ${support247}.`,
        },
      ],
    },
    terms: {
      eyebrow: 'Store Terms',
      title: 'Terms & Conditions',
      sections: [
        {
          heading: 'Orders & Availability',
          body: `All orders placed on ${store} are subject to stock availability and phone/WhatsApp confirmation. Prices are listed in Bangladeshi Taka (৳ / BDT) and may change without prior notice.`,
        },
        {
          heading: 'Payments',
          body: 'We accept Cash on Delivery (COD) nationwide across all 64 districts of Bangladesh, as well as bKash and Nagad mobile payments. For bKash/Nagad orders, please provide a valid Transaction ID (TrxID) at checkout.',
        },
        {
          heading: 'Delivery Timelines & Fees',
          body: `Inside Dhaka delivery typically takes 24–48 hours (৳60–৳100 depending on weight and area). Outside Dhaka delivery typically takes 2–4 business days (৳${settings.outsideDhakaDeliveryFee}). Free delivery applies automatically on qualifying orders over ৳${settings.freeDeliveryThreshold}.`,
        },
        {
          heading: 'Governing Contact',
          body: `Operated from ${address}. For questions about these terms, reach us at ${email} or our 24/7 support line ${support247}.`,
        },
      ],
    },
    returns: {
      eyebrow: 'Buyer Protection',
      title: 'Return & Exchange Policy',
      sections: [
        {
          heading: '7-Day Easy Exchange',
          body: 'Unused items in their original condition and packaging may be exchanged within 7 days of delivery anywhere in Bangladesh.',
        },
        {
          heading: 'Check Upon Delivery',
          body: 'Please inspect your parcel in front of the delivery rider. If an item arrives damaged, defective, or incorrect, notify us immediately via WhatsApp or phone so we can arrange a free replacement.',
        },
        {
          heading: 'Non-Returnable Conditions',
          body: 'Items that show signs of wear, washing, alteration, or missing packaging after acceptance may not qualify for exchange. Minor color variations due to screen brightness are not considered defects.',
        },
        {
          heading: 'How to Request an Exchange',
          body: `Contact our 24/7 support team on ${support247} or email ${email} with your Order ID (e.g., ER-1001) and a quick photo of the item.`,
        },
      ],
    },
  };

  const active = content[policy];

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div className="flex min-h-full items-start justify-center p-4 sm:items-center sm:p-6">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="policy-modal-title"
          onClick={(e) => e.stopPropagation()}
          className="relative my-4 w-full max-w-2xl rounded-xl bg-white p-6 shadow-2xl sm:p-8"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close policy dialog"
            className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
          >
            <X className="h-5 w-5" />
          </button>

          <p className="text-xs font-medium tracking-wide text-[#16423C]">{active.eyebrow}</p>
          <h2
            id="policy-modal-title"
            className="mt-1 font-display text-2xl sm:text-3xl font-medium text-neutral-950"
          >
            {active.title}
          </h2>
          <p className="mt-1 text-xs text-neutral-500">
            Last updated: {new Date().getFullYear()} · {store}
          </p>

          <div className="mt-6 space-y-5 border-t border-neutral-200 pt-5 text-sm leading-relaxed text-neutral-700">
            {active.sections.map((sec) => (
              <section key={sec.heading}>
                <h3 className="font-sans text-sm font-semibold text-neutral-950">{sec.heading}</h3>
                <p className="mt-1">{sec.body}</p>
              </section>
            ))}
          </div>

          <div className="mt-7 flex justify-end border-t border-neutral-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-md bg-[#16423C] px-5 text-sm font-medium text-white hover:bg-[#0F2F2B]"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
