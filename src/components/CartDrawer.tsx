import { MessageCircle, Minus, Plus, ShieldCheck, Tag, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { CartItem, Coupon, StoreSettings } from '../types';
import {
  buildWhatsAppCartMessage,
  buildWhatsAppUrl,
  calculateCouponDiscount,
  calculatePreOrderBreakdown,
  formatBDT,
} from '../utils/store';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  coupons: Coupon[];
  appliedCoupon: Coupon | null;
  settings: StoreSettings;
  onClose: () => void;
  onUpdateQty: (productId: string, variantId: string, delta: number) => void;
  onRemoveItem: (productId: string, variantId: string) => void;
  onApplyCoupon: (coupon: Coupon | null) => void;
  onProceedCheckout: () => void;
  onLogCartWhatsApp: () => void;
}

export function CartDrawer({
  open,
  items,
  coupons,
  appliedCoupon,
  settings,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onApplyCoupon,
  onProceedCheckout,
  onLogCartWhatsApp,
}: CartDrawerProps) {
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState('');

  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const discount = calculateCouponDiscount(subtotal, appliedCoupon);
  const preOrderBreakdown = calculatePreOrderBreakdown(items, discount, 0);
  const remainingForFree = Math.max(0, settings.freeDeliveryThreshold - subtotal);
  const progressPct =
    settings.freeDeliveryThreshold > 0
      ? Math.min(100, Math.round((subtotal / settings.freeDeliveryThreshold) * 100))
      : 100;

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError('');
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    const found = coupons.find((c) => c.code.toUpperCase() === code && c.active);
    if (!found) {
      setCouponError('Invalid or inactive promo code.');
      return;
    }
    if (subtotal < found.minSubtotal) {
      setCouponError(`Minimum order ${formatBDT(found.minSubtotal)} required.`);
      return;
    }
    onApplyCoupon(found);
    setCouponInput('');
  };

  const waUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    buildWhatsAppCartMessage({
      storeName: settings.storeName,
      items,
      subtotal,
      discount,
      couponCode: appliedCoupon?.code,
    })
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <aside
        role="dialog"
        aria-label="Shopping Bag"
        className="relative z-10 flex h-full w-full max-w-md flex-col bg-[#FAF9F6] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#ECEAE5] bg-white px-5 py-4">
          <h2 className="font-display text-xl font-medium text-[#1C1C1C]">
            Cart ({items.reduce((s, i) => s + i.quantity, 0)})
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="flex h-9 w-9 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Free Delivery Progress */}
        {items.length > 0 && settings.freeDeliveryThreshold > 0 && (
          <div className="border-b border-neutral-200 bg-[#FAFAFA] px-5 py-3">
            <p className="text-xs font-medium text-neutral-700">
              {remainingForFree === 0
                ? 'Unlocked free nationwide delivery!'
                : `Add ${formatBDT(remainingForFree)} more for free nationwide delivery`}
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-neutral-200">
              <div
                className="h-full bg-[#C84C18] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Item List */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="font-display text-xl font-medium text-neutral-900">Cart is empty</p>
              <button
                type="button"
                onClick={onClose}
                className="mt-5 h-10 rounded-md bg-[#C84C18] px-5 text-sm font-medium text-white hover:bg-[#AE4012]"
              >
                Shop Now
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-neutral-200">
              {items.map((item) => (
                <li
                  key={`${item.productId}-${item.variantId}`}
                  className="flex gap-4 py-4 first:pt-0"
                >
                  {item.image ? (
                    <img
                      src={item.image}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="h-20 w-20 shrink-0 rounded-md border border-neutral-200 object-cover bg-[#F4F1EC]"
                    />
                  ) : (
                    <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-md border border-neutral-200 bg-[#F4F1EC] text-[10px] font-medium text-neutral-500">
                      No image
                    </div>
                  )}
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="line-clamp-1 font-sans text-sm font-semibold text-neutral-950">
                        {item.title}
                      </h3>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.productId, item.variantId)}
                        aria-label={`Remove ${item.title}`}
                        className="text-neutral-400 transition-colors hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="text-xs text-neutral-500">
                      {item.variantLabel}
                      {item.isPreOrder && (
                        <span className="ml-1.5 inline-block rounded bg-[#FDF0EA] px-1.5 py-0.5 text-[10px] font-semibold text-[#C84C18]">
                          Pre-Order
                        </span>
                      )}
                    </p>

                    <div className="mt-auto flex items-center justify-between pt-2">
                      <div className="inline-flex h-8 items-center rounded border border-neutral-300 bg-white">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.productId, item.variantId, -1)}
                          aria-label="Decrease quantity"
                          className="flex h-full w-7 items-center justify-center text-neutral-600 hover:bg-neutral-100"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-7 text-center text-xs font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.productId, item.variantId, 1)}
                          aria-label="Increase quantity"
                          className="flex h-full w-7 items-center justify-center text-neutral-600 hover:bg-neutral-100"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="text-sm font-semibold tabular-nums text-neutral-950">
                        {formatBDT(item.price * item.quantity)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer Totals & Actions */}
        {items.length > 0 && (
          <div className="border-t border-neutral-200 bg-white px-5 py-4 space-y-4">
            {/* Coupon Box */}
            {appliedCoupon ? (
              <div className="flex items-center justify-between rounded-md border border-[#C84C18]/20 bg-[#FDF0EA] px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#C84C18]">
                  <Tag className="h-3.5 w-3.5" />
                  {appliedCoupon.code} applied (-{formatBDT(discount)})
                </span>
                <button
                  type="button"
                  onClick={() => onApplyCoupon(null)}
                  className="font-medium text-neutral-600 hover:text-neutral-950"
                >
                  Remove
                </button>
              </div>
            ) : (
              <form onSubmit={handleApplyCoupon} className="space-y-1">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => {
                      setCouponInput(e.target.value);
                      setCouponError('');
                    }}
                    placeholder="Promo code (e.g. ERIS10)"
                    className="h-9 flex-1 rounded-md border border-neutral-300 px-3 text-xs uppercase placeholder:normal-case"
                  />
                  <button
                    type="submit"
                    className="h-9 rounded-md border border-neutral-300 px-3 text-xs font-medium text-neutral-800 hover:bg-neutral-100"
                  >
                    Apply
                  </button>
                </div>
                {couponError && <p className="text-xs text-red-600">{couponError}</p>}
              </form>
            )}

            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between text-neutral-600">
                <dt>Subtotal</dt>
                <dd className="tabular-nums">{formatBDT(subtotal)}</dd>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-[#C84C18]">
                  <dt>Discount ({appliedCoupon?.code})</dt>
                  <dd className="tabular-nums">-{formatBDT(discount)}</dd>
                </div>
              )}
              {preOrderBreakdown.hasPreOrder && (
                <div className="flex justify-between border-t border-neutral-100 pt-1.5 text-xs font-medium text-[#C84C18]">
                  <dt>Pre-Order Advance ({preOrderBreakdown.preOrderUnits} unit{preOrderBreakdown.preOrderUnits > 1 ? 's' : ''} × ৳200)</dt>
                  <dd className="tabular-nums">{formatBDT(preOrderBreakdown.advanceRequired)}</dd>
                </div>
              )}
              <div className="flex justify-between text-xs text-neutral-500">
                <dt>Delivery</dt>
                <dd>
                  {remainingForFree === 0
                    ? 'Free'
                    : `Dhaka ৳60–৳100 · Outside ${formatBDT(settings.outsideDhakaDeliveryFee)}`}
                </dd>
              </div>
            </dl>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onProceedCheckout}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#C84C18] text-sm font-semibold text-white transition-colors hover:bg-[#AE4012]"
              >
                <ShieldCheck className="h-4 w-4" />
                {preOrderBreakdown.hasPreOrder ? 'Proceed to Pre-Order Checkout' : 'Cash on Delivery'}
              </button>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onLogCartWhatsApp}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-md border border-[#15803D] bg-white text-sm font-semibold text-[#15803D] transition-colors hover:bg-[#15803D] hover:text-white"
              >
                <MessageCircle className="h-4 w-4" />
                Order on WhatsApp
              </a>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
