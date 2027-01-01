import { CheckCircle2, Mail, MessageCircle, Printer, ShieldCheck, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BD_DIVISIONS, getDeliveryZone } from '../data/bdLocations';
import type { CartItem, Coupon, Order, PaymentMethod, StoreSettings } from '../types';
import {
  buildWhatsAppUrl,
  calculateCouponDiscount,
  calculateDeliveryFee,
  calculatePreOrderBreakdown,
  formatBDT,
  getPaymentVerificationLabel,
  isValidBDPhone,
  normalizeBDPhone,
} from '../utils/store';

interface CheckoutModalProps {
  open: boolean;
  items: CartItem[];
  orders?: Order[];
  coupons: Coupon[];
  initialCoupon: Coupon | null;
  settings: StoreSettings;
  gmailConnected?: boolean;
  onSendOrderViaGmail?: (order: Order) => Promise<{ ok: boolean; error?: string }>;
  onSubmitBkashTrxId?: (
    orderId: string,
    phone: string,
    trxId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
  onPlaceOrder: (payload: {
    customerName: string;
    phone: string;
    division: string;
    district: string;
    address: string;
    paymentMethod: PaymentMethod;
    trxId?: string;
    note?: string;
    couponCode?: string;
    discount: number;
    deliveryFee: number;
    subtotal: number;
    total: number;
    isPreOrder: boolean;
    advanceRequired: number;
    remainingBalance: number;
    items: CartItem[];
  }) => Order;
}

export function CheckoutModal({
  open,
  items,
  orders = [],
  coupons,
  initialCoupon,
  settings,
  gmailConnected = false,
  onSendOrderViaGmail,
  onSubmitBkashTrxId,
  onClose,
  onPlaceOrder,
}: CheckoutModalProps) {
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [division, setDivision] = useState('Dhaka');
  const [district, setDistrict] = useState('Dhaka');
  const [address, setAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash on Delivery');
  const [trxId, setTrxId] = useState('');
  const [note, setNote] = useState('');
  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(initialCoupon);
  const [couponError, setCouponError] = useState('');
  const [error, setError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [receiptTrxInput, setReceiptTrxInput] = useState('');
  const [receiptTrxMsg, setReceiptTrxMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [submittingReceiptTrx, setSubmittingReceiptTrx] = useState(false);
  const [confirmGmailSend, setConfirmGmailSend] = useState(false);
  const [sendingGmail, setSendingGmail] = useState(false);

  const divisionObj = useMemo(
    () => BD_DIVISIONS.find((d) => d.name === division) ?? BD_DIVISIONS[0],
    [division]
  );

  const hasPreOrderInItems = useMemo(
    () => items.some((i) => Boolean(i.isPreOrder)),
    [items]
  );

  useEffect(() => {
    if (open) {
      setAppliedCoupon(initialCoupon);
      setCouponError('');
      setCouponCodeInput('');
      setReceiptTrxInput('');
      setReceiptTrxMsg(null);
      if (hasPreOrderInItems) {
        setPaymentMethod('bKash');
      }
    }
  }, [open, initialCoupon, hasPreOrderInItems]);

  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const activeCoupon = appliedCoupon;
  const discount = calculateCouponDiscount(subtotal, activeCoupon);
  const deliveryZone = getDeliveryZone(district);
  const deliveryFee = calculateDeliveryFee(subtotal, deliveryZone, settings);
  const breakdown = calculatePreOrderBreakdown(items, discount, deliveryFee);
  const total = breakdown.total;

  const handleDivisionChange = (newDiv: string) => {
    setDivision(newDiv);
    const nextDiv = BD_DIVISIONS.find((d) => d.name === newDiv);
    if (nextDiv && nextDiv.districts[0]) {
      setDistrict(nextDiv.districts[0]);
    }
  };

  const handleApplyCoupon = () => {
    setCouponError('');
    const code = couponCodeInput.trim().toUpperCase();
    const found = coupons.find((c) => c.code.toUpperCase() === code && c.active);
    if (!found) {
      setCouponError('Promo code not found.');
      return;
    }
    if (subtotal < found.minSubtotal) {
      setCouponError(`Minimum subtotal ${formatBDT(found.minSubtotal)} required.`);
      return;
    }
    setAppliedCoupon(found);
    setCouponCodeInput('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!customerName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!isValidBDPhone(phone)) {
      setError('Please enter a valid 11-digit Bangladesh mobile number (e.g. 01711245890).');
      return;
    }
    if (address.trim().length < 8) {
      setError('Please provide your full street/house address for delivery.');
      return;
    }
    const overStockItem = items.find(
      (i) => !i.isPreOrder && !i.allowBackorders && i.quantity > i.maxStock
    );
    if (overStockItem) {
      setError(
        `"${overStockItem.title}" only has ${overStockItem.maxStock} left in stock. Please adjust quantity.`
      );
      return;
    }

    if (
      !breakdown.hasPreOrder &&
      (paymentMethod === 'bKash' || paymentMethod === 'Nagad') &&
      trxId.trim().length < 6
    ) {
      setError(`Please enter your ${paymentMethod} Transaction ID (TrxID).`);
      return;
    }
    if (breakdown.hasPreOrder && trxId.trim() && trxId.trim().length < 6) {
      setError('bKash Transaction ID must be at least 6 characters (or leave blank to submit after paying).');
      return;
    }

    const order = onPlaceOrder({
      customerName: customerName.trim(),
      phone: normalizeBDPhone(phone),
      division,
      district,
      address: address.trim(),
      paymentMethod: breakdown.hasPreOrder ? 'bKash' : paymentMethod,
      trxId: trxId.trim() ? trxId.trim().toUpperCase() : undefined,
      note: note.trim() || undefined,
      couponCode: activeCoupon && discount > 0 ? activeCoupon.code : undefined,
      discount,
      deliveryFee,
      subtotal,
      total,
      isPreOrder: breakdown.hasPreOrder,
      advanceRequired: breakdown.advanceRequired,
      remainingBalance: breakdown.remainingBalance,
      items,
    });
    setConfirmedOrder(order);
  };

  const resetAndClose = () => {
    setConfirmedOrder(null);
    setConfirmGmailSend(false);
    setSendingGmail(false);
    setAppliedCoupon(initialCoupon);
    setCouponError('');
    setCouponCodeInput('');
    setError('');
    setTrxId('');
    setNote('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-[2px]">
      <div className="flex min-h-full items-start justify-center p-3 sm:items-center sm:p-6">
        <div className="relative my-2 w-full max-w-3xl rounded-xl bg-white shadow-2xl sm:my-6">
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close checkout"
            className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-md bg-white/90 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
          >
            <X className="h-5 w-5" />
          </button>

          {confirmedOrder ? (
            <div id="printable-invoice" className="p-6 sm:p-10">
              <div className="flex flex-col items-center text-center">
                <CheckCircle2 className="h-12 w-12 text-[#C84C18]" />
                <p className="mt-3 font-mono text-xs uppercase tracking-wider text-neutral-500">
                  Order #{confirmedOrder.id} Confirmed
                </p>
                <h2 className="mt-1 font-display text-3xl font-medium text-neutral-950">
                  Thank you, {confirmedOrder.customerName.split(' ')[0]}!
                </h2>
                <p className="mt-2 max-w-[46ch] text-sm text-neutral-600">
                  Your order is being prepared by our Sylhet team. Our dispatch desk will call{' '}
                  <span className="font-medium tabular-nums text-neutral-900">
                    {confirmedOrder.phone}
                  </span>{' '}
                  to confirm delivery.
                </p>
              </div>

            <div className="mt-7 rounded-lg border border-neutral-200 bg-[#FAFAFA] p-5 text-sm">
              <div className="grid grid-cols-1 gap-4 border-b border-neutral-200 pb-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-neutral-500">Delivery Address</p>
                  <p className="mt-1 font-medium text-neutral-900">{confirmedOrder.address}</p>
                  <p className="text-neutral-600">
                    {confirmedOrder.district}, {confirmedOrder.division} ({confirmedOrder.deliveryZone})
                  </p>
                </div>
                <div className="sm:text-right">
                  <p className="text-xs text-neutral-500">Payment Method</p>
                  <p className="mt-1 font-medium text-neutral-900">
                    {confirmedOrder.paymentMethod}
                  </p>
                  {confirmedOrder.trxId && (
                    <p className="font-mono text-xs text-neutral-600">
                      TrxID: {confirmedOrder.trxId}
                    </p>
                  )}
                  <p className="mt-1 text-xs font-medium text-[#C84C18]">
                    Order Status: {confirmedOrder.status}
                  </p>
                  {(confirmedOrder.isPreOrder ||
                    (confirmedOrder.paymentVerificationStatus &&
                      confirmedOrder.paymentVerificationStatus !== 'not_required')) && (
                    <p className="mt-0.5 text-[11px] font-medium text-neutral-600">
                      Payment: {getPaymentVerificationLabel(confirmedOrder.paymentVerificationStatus)}
                    </p>
                  )}
                </div>
              </div>

              <ul className="divide-y divide-neutral-200 py-3">
                {confirmedOrder.items.map((item, idx) => (
                  <li
                    key={`${item.productId}-${item.variantLabel}-${idx}`}
                    className="flex items-center justify-between gap-4 py-2"
                  >
                    <div>
                      <p className="font-medium text-neutral-900">
                        {item.title} × {item.quantity}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {item.variantLabel}
                        {item.isPreOrder ? ' · Pre-Order' : ''}
                      </p>
                    </div>
                    <span className="font-medium tabular-nums text-neutral-900">
                      {formatBDT(item.price * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>

              <dl className="space-y-1.5 border-t border-neutral-200 pt-3 tabular-nums">
                <div className="flex justify-between text-neutral-600">
                  <dt>Subtotal</dt>
                  <dd>{formatBDT(confirmedOrder.subtotal)}</dd>
                </div>
                {confirmedOrder.discount > 0 && (
                  <div className="flex justify-between text-[#C84C18]">
                    <dt>Discount ({confirmedOrder.couponCode})</dt>
                    <dd>-{formatBDT(confirmedOrder.discount)}</dd>
                  </div>
                )}
                <div className="flex justify-between text-neutral-600">
                  <dt>Delivery ({confirmedOrder.deliveryZone})</dt>
                  <dd>{confirmedOrder.deliveryFee === 0 ? 'Free' : formatBDT(confirmedOrder.deliveryFee)}</dd>
                </div>
                <div className="flex justify-between border-t border-neutral-200 pt-2 text-base font-semibold text-neutral-950">
                  <dt>Total Order Value</dt>
                  <dd>{formatBDT(confirmedOrder.total)}</dd>
                </div>
                {(confirmedOrder.advanceRequired ?? 0) > 0 && (
                  <>
                    <div className="flex justify-between text-sm font-semibold text-[#C84C18]">
                      <dt>Advance Payment (bKash)</dt>
                      <dd>{formatBDT(confirmedOrder.advanceRequired ?? 0)}</dd>
                    </div>
                    <div className="flex justify-between text-sm font-medium text-neutral-800">
                      <dt>Remaining Balance on Delivery</dt>
                      <dd>{formatBDT(confirmedOrder.remainingBalance ?? 0)}</dd>
                    </div>
                  </>
                )}
              </dl>

              {(() => {
                const liveOrd = orders.find((o) => o.id === confirmedOrder.id) ?? confirmedOrder;
                const needsTrx =
                  (liveOrd.isPreOrder || liveOrd.paymentMethod === 'bKash') &&
                  liveOrd.paymentVerificationStatus !== 'verified' &&
                  liveOrd.paymentVerificationStatus !== 'submitted';
                if (!needsTrx) return null;
                return (
                  <div className="mt-4 rounded-md border border-[#E2136E]/25 bg-[#FFF5F9] p-4 text-xs text-neutral-800">
                    <p className="font-semibold text-[#C2105E]">
                      Submit bKash Transaction ID to confirm payment
                    </p>
                    <p className="mt-1 text-neutral-600">
                      Send{' '}
                      <strong>
                        {formatBDT(
                          (liveOrd.advanceRequired ?? 0) > 0
                            ? liveOrd.advanceRequired ?? 0
                            : liveOrd.total
                        )}
                      </strong>{' '}
                      to bKash:{' '}
                      <span className="font-mono font-semibold text-neutral-950">
                        {settings.bkashNumber || 'Contact support for bKash number'}
                      </span>
                    </p>
                    <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={receiptTrxInput}
                        onChange={(e) => {
                          setReceiptTrxInput(e.target.value);
                          setReceiptTrxMsg(null);
                        }}
                        placeholder="Enter bKash TrxID"
                        className="h-9 flex-1 rounded border border-neutral-300 bg-white px-3 font-mono text-xs text-neutral-950"
                      />
                      <button
                        type="button"
                        disabled={submittingReceiptTrx || !onSubmitBkashTrxId}
                        onClick={async () => {
                          if (!onSubmitBkashTrxId) return;
                          if (receiptTrxInput.trim().length < 6) {
                            setReceiptTrxMsg({ ok: false, text: 'Enter a valid TrxID (at least 6 characters).' });
                            return;
                          }
                          setSubmittingReceiptTrx(true);
                          const res = await onSubmitBkashTrxId(
                            liveOrd.id,
                            liveOrd.phone,
                            receiptTrxInput.trim()
                          );
                          setSubmittingReceiptTrx(false);
                          if (res.ok) {
                            setConfirmedOrder({
                              ...liveOrd,
                              trxId: receiptTrxInput.trim().toUpperCase(),
                              paymentVerificationStatus: 'submitted',
                              status: liveOrd.isPreOrder
                                ? 'Pre-Order Payment Submitted'
                                : liveOrd.status,
                            });
                            setReceiptTrxInput('');
                            setReceiptTrxMsg({
                              ok: true,
                              text: 'Transaction ID submitted! Our team will verify and confirm shortly.',
                            });
                          } else {
                            setReceiptTrxMsg({ ok: false, text: res.error || 'Could not submit TrxID.' });
                          }
                        }}
                        className="h-9 shrink-0 rounded bg-[#C2105E] px-4 text-xs font-semibold text-white hover:bg-[#9E0D4B] disabled:opacity-60"
                      >
                        {submittingReceiptTrx ? 'Submitting...' : 'Submit TrxID'}
                      </button>
                    </div>
                    {receiptTrxMsg && (
                      <p
                        className={`mt-2 text-xs font-medium ${
                          receiptTrxMsg.ok ? 'text-[#15803D]' : 'text-red-700'
                        }`}
                      >
                        {receiptTrxMsg.text}
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>

            {(() => {
              const liveOrder = orders.find((o) => o.id === confirmedOrder.id) ?? confirmedOrder;
              const status = liveOrder.notificationStatus;
              const emailBody = [
                `Order #${confirmedOrder.id} — ${settings.storeName}`,
                `Customer: ${confirmedOrder.customerName}`,
                `Phone: ${confirmedOrder.phone}`,
                `Address: ${confirmedOrder.address}, ${confirmedOrder.district}, ${confirmedOrder.division} (${confirmedOrder.deliveryZone})`,
                `Payment: ${confirmedOrder.paymentMethod}${confirmedOrder.trxId ? ` | TrxID: ${confirmedOrder.trxId}` : ''}`,
                '',
                ...confirmedOrder.items.map(
                  (item, i) =>
                    `${i + 1}. ${item.title} (${item.variantLabel}) x${item.quantity} - ${formatBDT(item.price * item.quantity)}`
                ),
                '',
                `Total Payable: ${formatBDT(confirmedOrder.total)}`,
                confirmedOrder.note ? `Note: ${confirmedOrder.note}` : null,
              ]
                .filter(Boolean)
                .join('\n');
              const mailtoHref = `mailto:${encodeURIComponent(
                settings.supportEmail
              )}?subject=${encodeURIComponent(
                `Order #${confirmedOrder.id} — ${formatBDT(confirmedOrder.total)}`
              )}&body=${encodeURIComponent(emailBody)}`;

              return (
                <>
                  {status && (status.emailSent || status.whatsappSent) && (
                    <p className="mt-4 text-center text-xs text-[#C84C18]">
                      Store owner notified via{' '}
                      {[
                        status.whatsappSent ? 'WhatsApp' : null,
                        status.emailSent ? 'Email' : null,
                      ]
                        .filter(Boolean)
                        .join(' & ')}
                      .
                    </p>
                  )}

                  {gmailConnected && onSendOrderViaGmail && confirmGmailSend && (
                    <div className="mt-4 rounded-md border border-neutral-200 bg-[#FAFAFA] p-3.5 text-center text-xs text-neutral-700">
                      <p>
                        Send Order <strong>#{confirmedOrder.id}</strong> to{' '}
                        <strong>{settings.supportEmail}</strong> using your connected Gmail?
                      </p>
                      <div className="mt-2.5 flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmGmailSend(false)}
                          className="h-8 rounded border border-neutral-300 bg-white px-3 font-medium text-neutral-700 hover:bg-neutral-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={sendingGmail}
                          onClick={async () => {
                            setSendingGmail(true);
                            await onSendOrderViaGmail(liveOrder);
                            setSendingGmail(false);
                            setConfirmGmailSend(false);
                          }}
                          className="h-8 rounded bg-[#C84C18] px-3 font-medium text-white hover:bg-[#AE4012] disabled:opacity-60"
                        >
                          {sendingGmail ? 'Sending…' : 'Confirm & Send'}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex h-10 items-center gap-2 rounded-md border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 hover:bg-neutral-50"
                    >
                      <Printer className="h-4 w-4" />
                      Print Receipt
                    </button>
                    {gmailConnected && onSendOrderViaGmail && !status?.emailSent ? (
                      <button
                        type="button"
                        onClick={() => setConfirmGmailSend(true)}
                        className="inline-flex h-10 items-center gap-2 rounded-md border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 hover:bg-neutral-50"
                      >
                        <Mail className="h-4 w-4" />
                        Send via Gmail
                      </button>
                    ) : (
                      <a
                        href={mailtoHref}
                        className="inline-flex h-10 items-center gap-2 rounded-md border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-800 hover:bg-neutral-50"
                      >
                        <Mail className="h-4 w-4" />
                        Email Order
                      </a>
                    )}
                    <a
                      href={buildWhatsAppUrl(
                        settings.whatsappNumber,
                        `Assalamu Alaikum ${settings.storeName}, I just placed Order #${confirmedOrder.id} (${formatBDT(confirmedOrder.total)}, ${confirmedOrder.paymentMethod}) to ${confirmedOrder.district}. Please confirm dispatch.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 items-center gap-2 rounded-md bg-[#15803D] px-4 text-sm font-medium text-white hover:bg-[#166534]"
                    >
                      <MessageCircle className="h-4 w-4" />
                      Confirm on WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={resetAndClose}
                      className="h-10 rounded-md bg-[#C84C18] px-5 text-sm font-medium text-white hover:bg-[#AE4012]"
                    >
                      Done
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Form */}
            <div className="p-6 sm:p-8 lg:col-span-7">
              <p className="text-xs font-medium tracking-wide text-[#C84C18]">
                Express Bangladesh Checkout
              </p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-medium text-neutral-950">
                Delivery Details
              </h2>

              <div className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="checkout-name"
                    className="block text-xs font-medium text-neutral-800"
                  >
                    Full Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="checkout-name"
                    name="name"
                    autoComplete="name"
                    required
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g., Tanvir Rahman"
                    className="mt-1.5 h-11 w-full rounded-md border border-neutral-300 bg-white px-3 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-[#C84C18] sm:h-10 sm:text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="checkout-phone"
                    className="block text-xs font-medium text-neutral-800"
                  >
                    Mobile Number (Bangladesh) <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="checkout-phone"
                    name="tel"
                    autoComplete="tel"
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="mt-1.5 h-11 w-full rounded-md border border-neutral-300 bg-white px-3 text-base text-neutral-950 tabular-nums placeholder:text-neutral-400 focus:border-[#C84C18] sm:h-10 sm:text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="checkout-division"
                      className="block text-xs font-medium text-neutral-800"
                    >
                      Division
                    </label>
                    <select
                      id="checkout-division"
                      value={division}
                      onChange={(e) => handleDivisionChange(e.target.value)}
                      className="mt-1.5 h-11 w-full rounded-md border border-neutral-300 bg-white px-3 text-base text-neutral-950 focus:border-[#C84C18] sm:h-10 sm:text-sm"
                    >
                      {BD_DIVISIONS.map((d) => (
                        <option key={d.name} value={d.name}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="checkout-district"
                      className="block text-xs font-medium text-neutral-800"
                    >
                      District
                    </label>
                    <select
                      id="checkout-district"
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      className="mt-1.5 h-11 w-full rounded-md border border-neutral-300 bg-white px-3 text-base text-neutral-950 focus:border-[#C84C18] sm:h-10 sm:text-sm"
                    >
                      {divisionObj.districts.map((dist) => (
                        <option key={dist} value={dist}>
                          {dist}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="checkout-address"
                    className="block text-xs font-medium text-neutral-800"
                  >
                    Full Delivery Address <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="checkout-address"
                    name="street-address"
                    autoComplete="street-address"
                    required
                    rows={3}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House / Flat, Road, Area / Thana..."
                    className="mt-1.5 w-full resize-y rounded-md border border-neutral-300 bg-white p-3 text-base leading-relaxed text-neutral-950 placeholder:text-neutral-400 focus:border-[#C84C18] sm:text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-800">
                    Payment Method
                  </label>
                  {breakdown.hasPreOrder ? (
                    <div className="mt-2 rounded-md border border-[#E2136E]/25 bg-[#FFF5F9] p-3.5 text-xs text-neutral-800 space-y-2">
                      <p className="font-semibold text-[#C2105E]">
                        bKash Advance Required for Pre-Order ({breakdown.preOrderUnits} unit{breakdown.preOrderUnits > 1 ? 's' : ''} × ৳200 = {formatBDT(breakdown.advanceRequired)})
                      </p>
                      <p className="text-neutral-700">
                        Send <strong>{formatBDT(breakdown.advanceRequired)}</strong> to our bKash number:{' '}
                        <span className="font-mono font-semibold text-neutral-950">
                          {settings.bkashNumber || 'Contact support for bKash number'}
                        </span>
                      </p>
                      {breakdown.isMixed && (
                        <p className="text-[11px] text-neutral-600">
                          Your cart contains both regular and pre-order items. The ৳200 advance applies only to pre-order units; the remaining {formatBDT(breakdown.remainingBalance)} is payable on delivery.
                        </p>
                      )}
                      <input
                        type="text"
                        value={trxId}
                        onChange={(e) => setTrxId(e.target.value)}
                        placeholder="bKash TrxID (or leave blank to submit after order)"
                        className="mt-1 h-10 w-full rounded border border-neutral-300 bg-white px-3 font-mono text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-[#C84C18] sm:h-9 sm:text-xs"
                      />
                      <p className="text-[11px] text-neutral-500">
                        Orders remain pending until our team verifies your bKash payment.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {(['Cash on Delivery', 'bKash', 'Nagad'] as const).map((method) => {
                          const active = paymentMethod === method;
                          return (
                            <button
                              key={method}
                              type="button"
                              onClick={() => setPaymentMethod(method)}
                              className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                                active
                                  ? 'border-[#C84C18] bg-[#C84C18] text-white'
                                  : 'border-neutral-300 bg-white text-neutral-800 hover:border-neutral-900'
                              }`}
                            >
                              {method === 'bKash' && (
                                <span
                                  className={`h-2.5 w-2.5 rounded-full ${
                                    active ? 'bg-[#ff66ab]' : 'bg-[#E2136E]'
                                  }`}
                                />
                              )}
                              {method === 'Nagad' && (
                                <span
                                  className={`h-2.5 w-2.5 rounded-full ${
                                    active ? 'bg-[#ffb25e]' : 'bg-[#F6921E]'
                                  }`}
                                />
                              )}
                              <span>{method}</span>
                            </button>
                          );
                        })}
                      </div>

                      {(paymentMethod === 'bKash' || paymentMethod === 'Nagad') && (
                        <div className="mt-3 rounded-md border border-neutral-200 bg-[#FAFAFA] p-3 text-xs text-neutral-700">
                          <p>
                            Send Money <strong>{formatBDT(total)}</strong> to our {paymentMethod} Personal/Merchant number:{' '}
                            <span className="font-mono font-semibold text-neutral-950">
                              {paymentMethod === 'bKash'
                                ? settings.bkashNumber || 'Contact support'
                                : settings.nagadNumber || 'Contact support'}
                            </span>
                          </p>
                          <input
                            type="text"
                            required
                            value={trxId}
                            onChange={(e) => setTrxId(e.target.value)}
                            placeholder={`Enter ${paymentMethod} Transaction ID (TrxID)`}
                            className="mt-2 h-10 w-full rounded border border-neutral-300 bg-white px-3 font-mono text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-[#C84C18] sm:h-9 sm:text-xs"
                          />
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-note"
                    className="block text-xs font-medium text-neutral-800"
                  >
                    Delivery Note (optional)
                  </label>
                  <input
                    id="checkout-note"
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g., Call before delivery, gift wrap requested"
                    className="mt-1.5 h-11 w-full rounded-md border border-neutral-300 bg-white px-3 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-[#C84C18] sm:h-10 sm:text-sm"
                  />
                </div>

                {error && <p className="rounded bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
              </div>
            </div>

            {/* Right Order Summary */}
            <div className="flex flex-col justify-between border-t border-neutral-200 bg-[#FAFAFA] p-6 sm:p-8 lg:col-span-5 lg:border-l lg:border-t-0 rounded-b-xl lg:rounded-bl-none lg:rounded-r-xl">
              <div>
                <h3 className="font-sans text-sm font-semibold text-neutral-950">
                  Order Summary ({items.reduce((s, i) => s + i.quantity, 0)})
                </h3>

                <ul className="mt-4 divide-y divide-neutral-200">
                  {items.map((item) => (
                    <li
                      key={`${item.productId}-${item.variantId}`}
                      className="flex items-center gap-3 py-3"
                    >
                      {item.image ? (
                        <img
                          src={item.image}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="h-14 w-14 shrink-0 rounded border border-neutral-200 object-cover bg-white"
                        />
                      ) : (
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded border border-neutral-200 bg-neutral-100 text-[10px] font-medium text-neutral-500">
                          No img
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-neutral-900">{item.title}</p>
                        <p className="text-xs text-neutral-500">
                          {item.variantLabel} · Qty {item.quantity}
                        </p>
                      </div>
                      <span className="text-sm font-medium tabular-nums text-neutral-900">
                        {formatBDT(item.price * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>

                {!activeCoupon && (
                  <div className="mt-4 space-y-1">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={couponCodeInput}
                        onChange={(e) => setCouponCodeInput(e.target.value)}
                        placeholder="Promo code"
                        className="h-9 flex-1 rounded border border-neutral-300 bg-white px-2.5 text-xs uppercase placeholder:normal-case"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        className="h-9 rounded border border-neutral-300 bg-white px-3 text-xs font-medium hover:bg-neutral-100"
                      >
                        Apply
                      </button>
                    </div>
                    {couponError && <p className="text-xs text-red-600">{couponError}</p>}
                  </div>
                )}

                <dl className="mt-5 space-y-2 border-t border-neutral-200 pt-4 text-sm tabular-nums">
                  {breakdown.isMixed && (
                    <>
                      <div className="flex justify-between text-xs text-neutral-600">
                        <dt>Regular items ({breakdown.regularUnits})</dt>
                        <dd>{formatBDT(breakdown.regularSubtotal)}</dd>
                      </div>
                      <div className="flex justify-between text-xs text-[#C84C18]">
                        <dt>Pre-order items ({breakdown.preOrderUnits})</dt>
                        <dd>{formatBDT(breakdown.preOrderSubtotal)}</dd>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between text-neutral-600">
                    <dt>Subtotal</dt>
                    <dd>{formatBDT(subtotal)}</dd>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-[#C84C18]">
                      <dt>Discount ({activeCoupon?.code})</dt>
                      <dd>-{formatBDT(discount)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between text-neutral-600">
                    <dt>
                      Delivery ({deliveryZone})
                      {deliveryZone === 'Inside Dhaka' && deliveryFee > 0 && (
                        <span className="block text-[11px] text-neutral-400">
                          ৳60–৳100 depending on weight &amp; area
                        </span>
                      )}
                    </dt>
                    <dd>{deliveryFee === 0 ? 'Free' : formatBDT(deliveryFee)}</dd>
                  </div>
                  <div className="flex justify-between border-t border-neutral-200 pt-3 text-lg font-semibold text-neutral-950">
                    <dt>Total</dt>
                    <dd>{formatBDT(total)}</dd>
                  </div>
                  {breakdown.hasPreOrder && (
                    <>
                      <div className="flex justify-between text-sm font-semibold text-[#C2105E]">
                        <dt>Advance Now (bKash)</dt>
                        <dd>{formatBDT(breakdown.advanceRequired)}</dd>
                      </div>
                      <div className="flex justify-between text-xs font-medium text-neutral-700">
                        <dt>Remaining on Delivery</dt>
                        <dd>{formatBDT(breakdown.remainingBalance)}</dd>
                      </div>
                    </>
                  )}
                </dl>
              </div>

              <button
                type="submit"
                className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-md bg-[#C84C18] text-sm font-semibold text-white transition-colors hover:bg-[#AE4012]"
              >
                <ShieldCheck className="h-4 w-4" />
                {breakdown.hasPreOrder
                  ? `Place Pre-Order · ${formatBDT(breakdown.advanceRequired)} Advance`
                  : `Confirm Order · ${formatBDT(total)}`}
              </button>
            </div>
          </form>
        )}
        </div>
      </div>
    </div>
  );
}
