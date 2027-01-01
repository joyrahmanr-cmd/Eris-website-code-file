import { Check, Copy, Package, Search, Truck, X } from 'lucide-react';
import { useState } from 'react';
import type {
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  PaymentVerificationStatus,
} from '../types';
import { trackOrderInSupabase } from '../lib/supabase';
import {
  formatBDT,
  getPaymentVerificationLabel,
  isPreOrderStatus,
} from '../utils/store';

interface TrackOrderModalProps {
  open: boolean;
  orders: Order[];
  bkashNumber?: string;
  supabaseConnected?: boolean;
  onSubmitBkashTrxId?: (
    orderId: string,
    phone: string,
    trxId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}

interface DisplayOrder {
  id: string;
  customerLabel: string;
  district: string;
  status: OrderStatus;
  paymentMethod?: PaymentMethod;
  total: number;
  isPreOrder?: boolean;
  advanceRequired?: number;
  remainingBalance?: number;
  paymentVerificationStatus?: PaymentVerificationStatus;
  paymentAdminNote?: string;
  trxIdMasked?: string;
  courierName?: string;
  trackingCode?: string;
  items: OrderItem[];
}

const REGULAR_STEPS: OrderStatus[] = ['Pending', 'Confirmed', 'Shipped', 'Delivered'];
const PREORDER_STEPS: OrderStatus[] = [
  'Pre-Order Pending Payment',
  'Pre-Order Payment Submitted',
  'Pre-Order Confirmed',
  'Pre-Order Processing',
  'Ready for Delivery',
  'Completed',
];

function shortStepLabel(step: OrderStatus): string {
  switch (step) {
    case 'Pre-Order Pending Payment':
      return 'Pending Pay';
    case 'Pre-Order Payment Submitted':
      return 'Paid';
    case 'Pre-Order Confirmed':
      return 'Confirmed';
    case 'Pre-Order Processing':
      return 'Processing';
    case 'Ready for Delivery':
      return 'Ready';
    default:
      return step;
  }
}

export function TrackOrderModal({
  open,
  orders,
  bkashNumber,
  supabaseConnected = false,
  onSubmitBkashTrxId,
  onClose,
}: TrackOrderModalProps) {
  const [query, setQuery] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [remoteMatches, setRemoteMatches] = useState<DisplayOrder[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [trxOpenOrderId, setTrxOpenOrderId] = useState<string | null>(null);
  const [trxPhone, setTrxPhone] = useState('');
  const [trxCode, setTrxCode] = useState('');
  const [trxSubmitting, setTrxSubmitting] = useState(false);
  const [trxFeedback, setTrxFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  if (!open) return null;

  const q = query.trim().toLowerCase().replace(/\s|-/g, '');
  const localMatches: DisplayOrder[] = q
    ? orders
        .filter(
          (o) =>
            o.id.toLowerCase().replace(/-/g, '').includes(q) ||
            o.phone.replace(/[^\d]/g, '').includes(q)
        )
        .map((o) => ({
          id: o.id,
          customerLabel: o.customerName,
          district: o.district,
          status: o.status,
          paymentMethod: o.paymentMethod,
          total: o.total,
          isPreOrder: o.isPreOrder,
          advanceRequired: o.advanceRequired,
          remainingBalance: o.remainingBalance,
          paymentVerificationStatus: o.paymentVerificationStatus,
          paymentAdminNote: o.paymentAdminNote,
          trxIdMasked: o.trxId
            ? o.trxId.length > 4
              ? `${'•'.repeat(Math.max(2, o.trxId.length - 4))}${o.trxId.slice(-4)}`
              : '••••'
            : undefined,
          courierName: o.courierName,
          trackingCode: o.trackingCode,
          items: o.items,
        }))
    : [];

  const matches = supabaseConnected ? remoteMatches : localMatches;

  const runSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = query.trim();
    setHasSearched(true);
    setTrxOpenOrderId(null);
    setTrxFeedback(null);
    if (!supabaseConnected) return;
    if (trimmed.length < 4) {
      setRemoteMatches([]);
      return;
    }
    setSearching(true);
    try {
      const results = await trackOrderInSupabase(trimmed);
      setRemoteMatches(
        results.map((r) => ({
          id: r.id,
          customerLabel: r.customerFirstName,
          district: r.district || r.deliveryZone,
          status: r.status,
          paymentMethod: r.paymentMethod,
          total: r.total,
          isPreOrder: r.isPreOrder,
          advanceRequired: r.advanceRequired,
          remainingBalance: r.remainingBalance,
          paymentVerificationStatus: r.paymentVerificationStatus,
          paymentAdminNote: r.paymentAdminNote,
          trxIdMasked: r.trxIdMasked,
          courierName: r.courierName,
          trackingCode: r.trackingCode,
          items: r.items,
        }))
      );
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]">
      <div className="relative w-full max-w-xl rounded-xl bg-white p-6 shadow-2xl sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close order tracker"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100"
        >
          <X className="h-5 w-5" />
        </button>

        <p className="text-xs font-medium tracking-wide text-[#C84C18]">Order Status</p>
        <h2 className="mt-1 font-display text-2xl sm:text-3xl font-medium text-neutral-950">
          Track Your Order
        </h2>
        <p className="mt-1 text-sm text-neutral-500">
          Enter your Order ID (e.g. <span className="font-mono">ER-8K29Q4</span>) or Bangladesh mobile number.
        </p>

        <form onSubmit={runSearch} className="mt-5 flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!supabaseConnected) {
                  setHasSearched(true);
                }
              }}
              placeholder="Order ID or 01XXXXXXXXX"
              className="h-10 w-full rounded-md border border-neutral-300 pl-9 pr-3 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="h-10 rounded-md bg-[#C84C18] px-5 text-sm font-medium text-white hover:bg-[#AE4012] disabled:opacity-60"
          >
            {searching ? 'Checking...' : 'Track'}
          </button>
        </form>

        <div className="mt-6 max-h-[60vh] space-y-4 overflow-y-auto">
          {!hasSearched || !q ? (
            <div className="rounded-lg border border-neutral-200 bg-[#FAFAFA] p-4 text-xs text-neutral-500">
              Enter the Order ID from your receipt or the mobile number used at checkout.
            </div>
          ) : searching ? (
            <div className="rounded-lg border border-neutral-200 bg-[#FAFAFA] p-6 text-center text-sm text-neutral-500">
              Looking up order status...
            </div>
          ) : matches.length === 0 ? (
            <div className="rounded-lg border border-neutral-200 bg-[#FAFAFA] p-6 text-center text-sm text-neutral-600">
              No order found matching &ldquo;{query}&rdquo;. Please verify your ID or mobile number.
            </div>
          ) : (
            matches.map((order) => {
              const usesPreOrderFlow =
                Boolean(order.isPreOrder) || isPreOrderStatus(order.status);
              const steps = usesPreOrderFlow ? PREORDER_STEPS : REGULAR_STEPS;
              const currentStepIdx = steps.indexOf(order.status);
              const canSubmitTrx =
                (order.isPreOrder || order.paymentMethod === 'bKash') &&
                order.paymentVerificationStatus !== 'verified' &&
                order.paymentVerificationStatus !== 'submitted' &&
                order.status !== 'Cancelled';

              return (
                <div
                  key={order.id}
                  className="rounded-lg border border-neutral-200 bg-[#FAFAFA] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 pb-3">
                    <div>
                      <p className="font-mono text-sm font-semibold text-neutral-950">
                        {order.id}
                        {order.isPreOrder && (
                          <span className="ml-2 rounded bg-[#C84C18] px-1.5 py-0.5 font-sans text-[10px] font-semibold uppercase text-white">
                            Pre-Order
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {order.customerLabel} · {order.district}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold tabular-nums text-neutral-950">
                        {formatBDT(order.total)}
                      </p>
                      <p className="text-xs font-medium text-[#C84C18]">{order.status}</p>
                    </div>
                  </div>

                  {order.status === 'Cancelled' ? (
                    <p className="mt-4 rounded bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                      This order was cancelled. Contact our WhatsApp desk for assistance.
                    </p>
                  ) : (
                    <div
                      className={`mt-5 grid gap-1.5 ${
                        steps.length === 6 ? 'grid-cols-3 sm:grid-cols-6' : 'grid-cols-4'
                      }`}
                    >
                      {steps.map((step, idx) => {
                        const done = idx <= currentStepIdx;
                        return (
                          <div key={step} className="flex flex-col items-center text-center">
                            <div
                              className={`flex h-7 w-7 items-center justify-center rounded-full border ${
                                done
                                  ? 'border-[#C84C18] bg-[#C84C18] text-white'
                                  : 'border-neutral-300 bg-white text-neutral-400'
                              }`}
                            >
                              {step === 'Shipped' || step === 'Ready for Delivery' ? (
                                <Truck className="h-3.5 w-3.5" />
                              ) : step === 'Pending' || step === 'Pre-Order Pending Payment' ? (
                                <Package className="h-3.5 w-3.5" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                            </div>
                            <span
                              className={`mt-1.5 text-[10px] font-medium leading-tight ${
                                done ? 'text-neutral-950' : 'text-neutral-400'
                              }`}
                            >
                              {shortStepLabel(step)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Pre-Order & Payment Verification Summary */}
                  {((order.advanceRequired ?? 0) > 0 ||
                    (order.paymentVerificationStatus &&
                      order.paymentVerificationStatus !== 'not_required')) && (
                    <div className="mt-4 rounded-md border border-neutral-200 bg-white p-3 text-xs space-y-1.5">
                      {(order.advanceRequired ?? 0) > 0 && (
                        <div className="flex flex-wrap justify-between gap-2 tabular-nums">
                          <span className="text-neutral-600">
                            Advance Required: <strong className="text-[#C84C18]">{formatBDT(order.advanceRequired ?? 0)}</strong>
                          </span>
                          <span className="text-neutral-600">
                            Remaining Balance: <strong className="text-neutral-900">{formatBDT(order.remainingBalance ?? 0)}</strong>
                          </span>
                        </div>
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-neutral-600">
                          Payment: <strong>{getPaymentVerificationLabel(order.paymentVerificationStatus)}</strong>
                        </span>
                        {order.trxIdMasked && (
                          <span className="font-mono text-[11px] text-neutral-500">
                            TrxID: {order.trxIdMasked}
                          </span>
                        )}
                      </div>
                      {order.paymentAdminNote && (
                        <p className="rounded bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
                          Note from store: {order.paymentAdminNote}
                        </p>
                      )}

                      {canSubmitTrx && onSubmitBkashTrxId && (
                        <div className="pt-1.5">
                          {trxOpenOrderId === order.id ? (
                            <div className="space-y-2 rounded border border-[#E2136E]/25 bg-[#FFF5F9] p-2.5">
                              <p className="text-[11px] text-neutral-700">
                                Send{' '}
                                <strong>
                                  {formatBDT(
                                    (order.advanceRequired ?? 0) > 0
                                      ? order.advanceRequired ?? 0
                                      : order.total
                                  )}
                                </strong>{' '}
                                to bKash:{' '}
                                <span className="font-mono font-semibold text-neutral-950">
                                  {bkashNumber || 'Contact support'}
                                </span>
                              </p>
                              <input
                                type="tel"
                                value={trxPhone}
                                onChange={(e) => setTrxPhone(e.target.value)}
                                placeholder="Order mobile number (01XXXXXXXXX)"
                                className="h-8 w-full rounded border border-neutral-300 bg-white px-2.5 text-xs"
                              />
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  value={trxCode}
                                  onChange={(e) => setTrxCode(e.target.value)}
                                  placeholder="bKash Transaction ID (TrxID)"
                                  className="h-8 flex-1 rounded border border-neutral-300 bg-white px-2.5 font-mono text-xs"
                                />
                                <button
                                  type="button"
                                  disabled={trxSubmitting}
                                  onClick={async () => {
                                    setTrxFeedback(null);
                                    if (trxPhone.trim().length < 10 || trxCode.trim().length < 6) {
                                      setTrxFeedback({
                                        ok: false,
                                        text: 'Enter both your order phone number and valid TrxID.',
                                      });
                                      return;
                                    }
                                    setTrxSubmitting(true);
                                    const res = await onSubmitBkashTrxId(
                                      order.id,
                                      trxPhone.trim(),
                                      trxCode.trim()
                                    );
                                    setTrxSubmitting(false);
                                    if (res.ok) {
                                      setTrxFeedback({
                                        ok: true,
                                        text: 'Submitted! Awaiting admin verification.',
                                      });
                                      setTrxCode('');
                                      setRemoteMatches((prev) =>
                                        prev.map((m) =>
                                          m.id === order.id
                                            ? {
                                                ...m,
                                                paymentVerificationStatus: 'submitted',
                                                trxIdMasked: `••••${trxCode.trim().slice(-4).toUpperCase()}`,
                                                status: m.isPreOrder
                                                  ? 'Pre-Order Payment Submitted'
                                                  : m.status,
                                              }
                                            : m
                                        )
                                      );
                                    } else {
                                      setTrxFeedback({
                                        ok: false,
                                        text: res.error || 'Could not submit TrxID.',
                                      });
                                    }
                                  }}
                                  className="h-8 rounded bg-[#C2105E] px-3 text-xs font-semibold text-white hover:bg-[#9E0D4B] disabled:opacity-60"
                                >
                                  {trxSubmitting ? '...' : 'Submit'}
                                </button>
                              </div>
                              {trxFeedback && (
                                <p
                                  className={`text-[11px] font-medium ${
                                    trxFeedback.ok ? 'text-[#15803D]' : 'text-red-700'
                                  }`}
                                >
                                  {trxFeedback.text}
                                </p>
                              )}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setTrxOpenOrderId(order.id);
                                setTrxFeedback(null);
                              }}
                              className="text-[11px] font-semibold text-[#C2105E] hover:underline"
                            >
                              Submit bKash Transaction ID →
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {(order.courierName || order.trackingCode) && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#C84C18]/20 bg-[#FDF0EA] px-3 py-2 text-xs text-[#C84C18]">
                      <div className="flex items-center gap-2">
                        <Truck className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {order.courierName ? <strong>{order.courierName}</strong> : 'Courier'}
                          {order.trackingCode ? (
                            <>
                              {' · '}Tracking:{' '}
                              <span className="font-mono font-semibold">{order.trackingCode}</span>
                            </>
                          ) : null}
                        </span>
                      </div>
                      {order.trackingCode && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(order.trackingCode!);
                              setCopiedCode(order.id);
                              setTimeout(() => setCopiedCode(null), 2000);
                            } catch {
                              // Ignore clipboard errors
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded bg-white px-2 py-1 text-[11px] font-medium text-[#C84C18] shadow-sm hover:bg-neutral-50"
                        >
                          {copiedCode === order.id ? (
                            <>
                              <Check className="h-3 w-3" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}

                  <ul className="mt-4 border-t border-neutral-200 pt-3 text-xs text-neutral-600 space-y-1">
                    {order.items.map((item, idx) => (
                      <li
                        key={`${item.productId}-${item.variantLabel}-${idx}`}
                        className="flex justify-between"
                      >
                        <span>
                          {item.title} ({item.variantLabel}) × {item.quantity}
                        </span>
                        <span className="tabular-nums">{formatBDT(item.price * item.quantity)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
