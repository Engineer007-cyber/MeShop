import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { EmptyState, Img, QuantityInput } from '../components/ui';
import { IndeterminateBar, ProgressBar, Skeleton } from '../components/motion';
import { useAuth, useCart, useDocumentTitle, useStore } from '../hooks';
import { formatPercent } from '../utils/format';

function CartSkeleton() {
  return (
    <div className="container-page py-6 lg:py-10" role="status" aria-label="Chargement du panier">
      <Skeleton className="mb-6 h-9 w-48" />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4 rounded-2xl border border-cloud p-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex gap-4">
              <Skeleton className="h-28 w-24 !rounded-xl" />
              <div className="flex-1 space-y-2 py-1">
                <Skeleton className="h-4 w-3/5" />
                <Skeleton className="h-3 w-1/4" />
                <Skeleton className="mt-6 h-10 w-32 !rounded-lg" />
              </div>
            </div>
          ))}
        </div>
        <Skeleton className="h-72 !rounded-2xl" />
      </div>
    </div>
  );
}

/** Free-shipping gauge: fills as the cart total approaches the threshold. */
export function FreeShippingMeter({ cart, money }) {
  const threshold = cart.freeShippingThreshold ?? 30000;
  const net = cart.itemsPrice - (cart.discountPrice || 0);
  const remaining = threshold - net;
  if (!cart.itemsCount) return null;
  return (
    <div className={`mb-4 rounded-lg p-3 text-sm transition-colors duration-500 ${remaining > 0 ? 'bg-primary-50' : 'bg-emerald-50'}`}>
      {remaining > 0 ? (
        <p className="mb-2">
          <i className="fa-solid fa-truck-fast mr-2 text-primary" />
          Plus que <b className="text-primary">{money(remaining)}</b> pour la livraison offerte
        </p>
      ) : (
        <p className="mb-2 font-semibold text-emerald-800 animate-fade-in">
          <i className="fa-solid fa-circle-check mr-2 animate-pop" /> Livraison standard offerte
        </p>
      )}
      <ProgressBar value={(net / threshold) * 100} tone={remaining > 0 ? 'primary' : 'success'} size="sm" />
    </div>
  );
}

export function SummaryRows({ cart, money, showCoupon = true }) {
  const row = 'flex justify-between text-sm';
  return (
    <div className="space-y-2.5">
      <div className={row}>
        <span className="text-muted">Sous-total ({cart.itemsCount} article{cart.itemsCount > 1 ? 's' : ''})</span>
        <span className="font-medium">{money(cart.itemsPrice)}</span>
      </div>
      {showCoupon && cart.discountPrice > 0 && (
        <div className={`${row} text-emerald-700`}>
          <span>Remise {cart.couponCode && `(${cart.couponCode})`}</span>
          <span className="font-medium">−{money(cart.discountPrice)}</span>
        </div>
      )}
      <div className={row}>
        <span className="text-muted">Livraison</span>
        <span className="font-medium">{cart.shippingPrice === 0 ? <span className="text-emerald-700">Offerte</span> : money(cart.shippingPrice)}</span>
      </div>
      <div className={row}>
        <span className="text-muted">dont TVA ({formatPercent(cart.taxRate ?? 0.1925)})</span>
        <span>{money(cart.taxPrice)}</span>
      </div>
      <div className="flex justify-between border-t border-cloud pt-3 text-lg font-bold">
        <span>Total</span>
        <span>{money(cart.totalPrice)}</span>
      </div>
    </div>
  );
}

export default function Cart() {
  useDocumentTitle('Panier');
  const { cart, isLoading, isUpdating, setQuantity, remove } = useCart();
  const { user } = useAuth();
  const { money } = useStore();
  const navigate = useNavigate();
  const [removing, setRemoving] = useState(null);

  if (isLoading) return <CartSkeleton />;
  const lines = cart.lines || [];
  const lineKey = (l) => l.productId + (l.variantSku || '');
  // Collapse the line first, then remove it once the exit animation has played.
  const removeLine = (l) => {
    setRemoving(lineKey(l));
    setTimeout(async () => {
      await remove(l);
      setRemoving(null);
    }, 250);
  };

  if (!lines.length) {
    return (
      <div className="container-page py-16">
        <EmptyState icon="fa-bag-shopping" title="Votre panier est vide" action={<Link to="/shop" className="btn-primary">Découvrir la boutique</Link>}>
          Parcourez nos collections et ajoutez vos coups de cœur.
        </EmptyState>
      </div>
    );
  }

  const checkout = () => navigate(user ? '/checkout' : '/login', { state: { from: '/checkout' } });

  return (
    <div className="container-page py-6 pb-32 lg:py-10">
      <h1 className="mb-6 text-3xl font-bold">Mon panier</h1>
      {cart.issues?.length > 0 && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {cart.issues.map((i) => (
            <p key={i.productId + i.message}>
              <i className="fa-solid fa-triangle-exclamation mr-2" />
              {i.message}
            </p>
          ))}
        </div>
      )}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_380px]">
        <div className="relative">
        {isUpdating && <IndeterminateBar className="absolute inset-x-4 -top-3 !h-1" label="Mise à jour du panier" />}
        <ul className={`divide-y divide-cloud overflow-hidden rounded-2xl border border-cloud transition-opacity ${isUpdating ? 'opacity-80' : ''}`}>
          {lines.map((l, i) => (
            <li
              key={lineKey(l)}
              className={`flex gap-4 p-4 transition-all duration-300 ${removing === lineKey(l) ? 'translate-x-8 opacity-0' : 'animate-slide-up'}`}
              style={{ animationDelay: `${i * 50}ms`, animationFillMode: 'both' }}
            >
              <Link to={`/product/${l.slug}`} className="shrink-0">
                <Img src={l.image} alt={l.title} className="h-28 w-24 rounded-xl object-cover" />
              </Link>
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex justify-between gap-2">
                  <div className="min-w-0">
                    <Link to={`/product/${l.slug}`} className="line-clamp-2 font-semibold hover:text-primary">
                      {l.title}
                    </Link>
                    {l.variantName && <p className="text-sm text-muted">{l.variantName}</p>}
                    <p className="mt-1 text-sm">
                      {money(l.unitPrice)}
                      {l.compareAtPrice > l.unitPrice && <span className="ml-2 text-muted line-through">{money(l.compareAtPrice)}</span>}
                    </p>
                  </div>
                  <button onClick={() => removeLine(l)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-red-50 hover:text-red-600" aria-label={`Retirer ${l.title}`}>
                    <i className="fa-regular fa-trash-can" />
                  </button>
                </div>
                <div className="mt-auto flex items-end justify-between gap-2 pt-3">
                  {l.stock > 0 ? (
                    <QuantityInput value={Math.max(1, l.quantity)} max={Math.min(99, l.stock)} onChange={(q) => setQuantity(l, q)} disabled={isUpdating} />
                  ) : (
                    <span className="badge bg-red-100 text-red-700">Rupture de stock</span>
                  )}
                  <span className="font-bold">{money(l.lineTotal)}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
        </div>

        <aside className="card h-fit p-5 lg:sticky lg:top-24">
          <h2 className="mb-4 text-lg font-bold">Récapitulatif</h2>
          <FreeShippingMeter cart={cart} money={money} />
          <SummaryRows cart={cart} money={money} />
          <p className="mt-3 text-xs text-muted">Codes promo et mode de livraison à l’étape suivante.</p>
          <button className="btn-primary btn-lg mt-5 hidden w-full lg:flex" onClick={checkout} disabled={!cart.itemsCount}>
            <i className="fa-solid fa-lock" /> Passer la commande
          </button>
          <Link to="/shop" className="btn-ghost mt-2 w-full">
            Continuer mes achats
          </Link>
        </aside>
      </div>

      {/* Thumb-friendly sticky checkout bar on mobile */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-cloud bg-white p-4 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] lg:hidden">
        <button className="btn-primary btn-lg w-full" onClick={checkout} disabled={!cart.itemsCount}>
          <i className="fa-solid fa-lock" /> Commander · {money(cart.totalPrice)}
        </button>
      </div>
    </div>
  );
}
