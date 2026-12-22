import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '../hooks';
import { discountPercent } from '../utils/format';
import { Img, Price, Stars, StockBadge } from './ui';

export default function ProductCard({ product, className = '' }) {
  const { add } = useCart();
  const navigate = useNavigate();
  const [state, setState] = useState('idle'); // idle | adding | added
  const pct = discountPercent(product.price, product.discountPrice);
  const hasVariants = product.variants?.length > 0;
  const outOfStock = product.stockStatus === 'out_of_stock';

  const quickAdd = async (e) => {
    e.preventDefault();
    // Products with variants need a choice (size, shade...) on the product page.
    if (hasVariants) return navigate(`/product/${product.slug}`);
    if (state !== 'idle') return;
    setState('adding');
    const ok = await add({ productId: product._id, quantity: 1, max: product.stockSKU, title: product.title });
    setState(ok ? 'added' : 'idle');
    if (ok) setTimeout(() => setState('idle'), 1600);
  };
  const buttonIcon = state === 'adding' ? 'fa-circle-notch fa-spin' : state === 'added' ? 'fa-check animate-pop' : hasVariants ? 'fa-sliders' : 'fa-cart-plus';
  const buttonLabel = outOfStock ? 'Épuisé' : state === 'added' ? 'Ajouté' : hasVariants ? 'Choisir' : 'Ajouter';

  return (
    <Link
      to={`/product/${product.slug}`}
      className={`group relative flex flex-col overflow-hidden rounded-2xl border border-cloud bg-white transition hover:-translate-y-1 hover:shadow-xl hover:shadow-primary/10 ${className}`}
    >
      <div className="relative aspect-[4/5] overflow-hidden bg-cloud">
        <Img
          src={product.images?.[0]}
          alt={product.title}
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
        {/* All badges share one column so they never overlap on narrow cards. */}
        <div className="absolute left-3 top-3 flex flex-col items-start gap-1.5">
          {pct > 0 && <span className="badge bg-primary text-white">-{pct} %</span>}
          {product.isFeatured && <span className="badge bg-obsidian text-white">Tendance</span>}
          {product.stockStatus !== 'in_stock' && <StockBadge status={product.stockStatus} />}
        </div>
        <button
          onClick={quickAdd}
          disabled={outOfStock}
          className={`absolute inset-x-3 bottom-3 flex h-11 items-center justify-center gap-2 rounded-lg text-sm font-semibold text-white backdrop-blur transition duration-300 hover:bg-primary disabled:bg-muted/80 lg:group-hover:translate-y-0 lg:group-hover:opacity-100 ${
            state === 'added' ? 'bg-emerald-600 lg:translate-y-0 lg:opacity-100' : 'bg-obsidian/90 lg:translate-y-14 lg:opacity-0'
          }`}
          aria-label={`Ajouter ${product.title} au panier`}
          aria-busy={state === 'adding'}
        >
          <i className={`fa-solid ${buttonIcon}`} />
          {buttonLabel}
        </button>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3 sm:p-4">
        {product.brand && <span className="text-xs font-medium uppercase tracking-wide text-muted">{product.brand}</span>}
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug group-hover:text-primary">{product.title}</h3>
        <Stars value={product.ratings?.average} count={product.ratings?.count} size="text-xs" />
        <Price price={product.price} discountPrice={product.discountPrice} size="text-base" className="mt-auto pt-1" />
      </div>
    </Link>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-cloud" aria-hidden>
      <div className="skeleton aspect-[4/5] !rounded-none" />
      <div className="space-y-2.5 p-4">
        <div className="skeleton h-3 w-1/3" />
        <div className="skeleton h-4 w-4/5" />
        <div className="skeleton h-3 w-1/2" />
        <div className="skeleton h-5 w-1/4" />
      </div>
    </div>
  );
}
