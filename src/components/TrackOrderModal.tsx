import { Check, Copy, Package, Search, Truck, X } from 'lucide-react';
import { useState } from 'react';
import type { Order, OrderItem, OrderStatus } from '../types';
import { trackOrderInSupabase } from '../lib/supabase';
import { formatBDT } from '../utils/store';

interface TrackOrderModalProps {
  open: boolean;
  orders: Order[];
  supabaseConnected?: boolean;
  onClose: () => void;
}

interface DisplayOrder {
  id: string;
  customerLabel: string;
  district: string;
  status: OrderStatus;
  total: number;
  courierName?: string;
  trackingCode?: string;
  items: OrderItem[];
}

const STEPS: OrderStatus[] = ['Pending', 'Confirmed', 'Shipped', 'Delivered'];

export function TrackOrderModal({
  open,
  orders,
  supabaseConnected = false,
  onClose,
}: TrackOrderModalProps) {
  const [query, setQuery] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [remoteMatches, setRemoteMatches] = useState<DisplayOrder[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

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
          total: o.total,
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
          total: r.total,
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

        <p className="text-xs font-medium tracking-wide text-[#16423C]">Order Status</p>
        <h2 className="mt-1 font-display text-2xl sm:text-3xl font-medium text-neutral-950">
          Track Your Order
        </h2>
        <p className="mt-1 text-sm text-neutral-500">
          Enter your Order ID (e.g. <span className="font-mono">ER-1001</span>) or Bangladesh mobile number.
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
              placeholder="ER-1001 or 01XXXXXXXXX"
              className="h-10 w-full rounded-md border border-neutral-300 pl-9 pr-3 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="h-10 rounded-md bg-[#16423C] px-5 text-sm font-medium text-white hover:bg-[#0F2F2B] disabled:opacity-60"
          >
            {searching ? 'Checking...' : 'Track'}
          </button>
        </form>

        <div className="mt-6 max-h-[55vh] space-y-4 overflow-y-auto">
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
              const currentStepIdx = STEPS.indexOf(order.status);
              return (
                <div
                  key={order.id}
                  className="rounded-lg border border-neutral-200 bg-[#FAFAFA] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 pb-3">
                    <div>
                      <p className="font-mono text-sm font-semibold text-neutral-950">
                        {order.id}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {order.customerLabel} · {order.district}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold tabular-nums text-neutral-950">
                        {formatBDT(order.total)}
                      </p>
                      <p className="text-xs font-medium text-[#16423C]">{order.status}</p>
                    </div>
                  </div>

                  {order.status === 'Cancelled' ? (
                    <p className="mt-4 rounded bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                      This order was cancelled. Contact our WhatsApp desk for assistance.
                    </p>
                  ) : (
                    <div className="mt-5 grid grid-cols-4 gap-2">
                      {STEPS.map((step, idx) => {
                        const done = idx <= currentStepIdx;
                        return (
                          <div key={step} className="flex flex-col items-center text-center">
                            <div
                              className={`flex h-7 w-7 items-center justify-center rounded-full border ${
                                done
                                  ? 'border-[#16423C] bg-[#16423C] text-white'
                                  : 'border-neutral-300 bg-white text-neutral-400'
                              }`}
                            >
                              {step === 'Shipped' ? (
                                <Truck className="h-3.5 w-3.5" />
                              ) : step === 'Pending' ? (
                                <Package className="h-3.5 w-3.5" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                            </div>
                            <span
                              className={`mt-1.5 text-[11px] font-medium ${
                                done ? 'text-neutral-950' : 'text-neutral-400'
                              }`}
                            >
                              {step}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {(order.courierName || order.trackingCode) && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#16423C]/20 bg-[#EEF4F2] px-3 py-2 text-xs text-[#16423C]">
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
                          className="inline-flex items-center gap-1 rounded bg-white px-2 py-1 text-[11px] font-medium text-[#16423C] shadow-sm hover:bg-neutral-50"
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
