import { ArrowRight, Heart, Trash2, X } from 'lucide-react';
import type { Product } from '../types';
import { formatBDT, getProductStockStatus } from '../utils/store';
import { ProductMedia } from './ProductMedia';

interface WishlistDrawerProps {
  open: boolean;
  products: Product[];
  onClose: () => void;
  onRemove: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
}

export function WishlistDrawer({
  open,
  products,
  onClose,
  onRemove,
  onSelectProduct,
}: WishlistDrawerProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Saved items"
        className="relative z-10 flex h-full w-full max-w-md flex-col bg-[#FAF9F6] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#ECEAE5] bg-white px-5 py-4">
          <div className="flex items-center gap-2">
            <Heart className="h-4 w-4 fill-[#C84C18] text-[#C84C18]" />
            <h2 className="font-display text-xl font-medium text-[#1C1C1C]">
              Saved ({products.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved items"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#6B6862] transition-colors hover:bg-[#F4F1EC] hover:text-[#1C1C1C]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {products.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#F4F1EC] text-[#C84C18]">
                <Heart className="h-6 w-6" />
              </div>
              <p className="mt-4 font-display text-xl font-medium text-[#1C1C1C]">
                Nothing saved yet
              </p>
              <p className="mt-1.5 text-sm text-[#6B6862]">
                Tap the heart on any product to keep it here for later.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-6 h-10 rounded-full bg-[#C84C18] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#AE4012]"
              >
                Explore Products
              </button>
            </div>
          ) : (
            <ul className="space-y-3">
              {products.map((product) => {
                const stockStatus = getProductStockStatus(product);
                return (
                  <li
                    key={product.id}
                    className="flex gap-3.5 rounded-2xl border border-[#ECEAE5] bg-white p-3"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectProduct(product);
                      }}
                      className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#F4F1EC]"
                      aria-label={product.title}
                    >
                      {product.images[0] && (
                        <ProductMedia image={product.images[0]} product={product} compact />
                      )}
                    </button>

                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onSelectProduct(product);
                          }}
                          className="line-clamp-2 text-left text-sm font-medium leading-snug text-[#1C1C1C] transition-colors hover:text-[#C84C18]"
                        >
                          {product.title}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemove(product.id)}
                          aria-label={`Remove ${product.title} from saved items`}
                          className="shrink-0 rounded-full p-1 text-[#6B6862] transition-colors hover:bg-[#F4F1EC] hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-2">
                        <div className="flex items-baseline gap-1.5 tabular-nums">
                          <span className="text-sm font-semibold text-[#1C1C1C]">
                            {formatBDT(product.price)}
                          </span>
                          {stockStatus === 'preorder' && (
                            <span className="text-[11px] font-medium text-[#C84C18]">
                              Pre-Order
                            </span>
                          )}
                          {stockStatus === 'out_of_stock' && (
                            <span className="text-[11px] font-medium text-[#6B6862]">
                              Out of Stock
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onSelectProduct(product);
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-[#FDF0EA] px-3 py-1.5 text-xs font-semibold text-[#C84C18] transition-colors hover:bg-[#C84C18] hover:text-white"
                        >
                          View
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
