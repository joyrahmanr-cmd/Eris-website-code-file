import { useState } from 'react';
import { PackageCheck, ShieldCheck, Truck } from 'lucide-react';
import type { Product, ProductImage } from '../types';

interface ProductMediaProps {
  image: ProductImage;
  product?: Product;
  className?: string;
  compact?: boolean;
  priority?: boolean;
}

export function ProductMedia({
  image,
  product,
  className = '',
  compact = false,
  priority = false,
}: ProductMediaProps) {
  const [failed, setFailed] = useState(false);

  if (image.isSpecCard && product) {
    if (compact) {
      return (
        <div
          className={`flex h-full w-full flex-col items-center justify-center bg-[#F4F1EC] px-1 text-center text-[#C84C18] ${className}`}
        >
          <PackageCheck className="mb-1 h-4 w-4 stroke-[1.75]" />
          <span className="text-[10px] font-medium leading-tight text-[#1C1C1C]">Spec Sheet</span>
        </div>
      );
    }

    return (
      <div
        className={`flex h-full w-full flex-col justify-between bg-[#F4F1EC] p-7 sm:p-10 text-[#1C1C1C] ${className}`}
      >
        <div>
          <p className="font-mono text-xs tracking-wider text-[#6B6862]">
            {product.sku} · {product.category}
          </p>
          <h4 className="mt-2 font-display text-2xl sm:text-3xl font-medium tracking-tight text-[#1C1C1C]">
            Specifications &amp; Care
          </h4>
          <p className="mt-1.5 text-sm text-[#6B6862]">{product.origin}</p>

          <dl className="mt-6 divide-y divide-[#ECEAE5] border-y border-[#ECEAE5]">
            {product.specs.slice(0, 5).map((spec) => (
              <div key={spec.label} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                <dt className="text-[#6B6862]">{spec.label}</dt>
                <dd className="text-right font-medium text-[#1C1C1C]">{spec.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-3 border-t border-[#ECEAE5] pt-5 text-xs text-[#6B6862]">
          <div className="flex items-start gap-2">
            <Truck className="mt-0.5 h-4 w-4 shrink-0 text-[#C84C18]" />
            <span>64-district COD delivery</span>
          </div>
          <div className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#C84C18]" />
            <span>7-day easy size exchange</span>
          </div>
          <div className="flex items-start gap-2">
            <PackageCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#C84C18]" />
            <span>Archival protective wrap</span>
          </div>
        </div>
      </div>
    );
  }

  if (failed || !image.url) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#F4F1EC] to-[#ECEAE5] p-4 text-center ${className}`}
      >
        <PackageCheck className="mb-2 h-7 w-7 text-[#C84C18]/65 stroke-[1.5]" />
        {!compact && (
          <p className="max-w-[20ch] text-xs font-medium text-[#6B6862]">
            {product?.title || image.alt}
          </p>
        )}
      </div>
    );
  }

  const toneFilter =
    image.tone === 'mono'
      ? 'grayscale contrast-105'
      : image.tone === 'warm'
      ? 'sepia-[0.09] saturate-[1.08]'
      : '';

  const scale = image.zoomScale ?? 1;
  const pos = image.objectPosition ?? '50% 50%';

  return (
    <div className={`relative h-full w-full overflow-hidden bg-[#F4F1EC] ${className}`}>
      <img
        src={image.url}
        alt={image.alt?.trim() || product?.imageAlt?.trim() || product?.title || 'Product image'}
        width={compact ? 160 : 800}
        height={compact ? 120 : 600}
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
        fetchPriority={priority ? 'high' : 'auto'}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover transition-transform duration-300 ease-out ${toneFilter}`}
        style={{
          objectPosition: pos,
          transform: scale !== 1 ? `scale(${scale})` : undefined,
          transformOrigin: pos,
        }}
      />
    </div>
  );
}
