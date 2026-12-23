import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { errorMessage, useAddReviewMutation, useProductQuery, useReviewsQuery } from '../app/api';
import ProductCard from '../components/ProductCard';
import { Breadcrumbs, EmptyState, Field, Img, Pagination, Price, QuantityInput, Stars, StockBadge } from '../components/ui';
import { LoadingButton, ProgressBar, Reveal, Skeleton, SkeletonText } from '../components/motion';
import { useAuth, useCart, useCountdown, useDocumentTitle, useStore, useToast } from '../hooks';
import { formatDate, stockStatusOf } from '../utils/format';

function ProductDetailSkeleton() {
  return (
    <div className="container-page py-6 lg:py-10" role="status" aria-label="Chargement du produit">
      <Skeleton className="mb-4 h-4 w-64" />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-12">
        <Skeleton className="aspect-[4/5] !rounded-2xl" />
        <div className="space-y-5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-10 w-4/5" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-9 w-40" />
          <div className="flex gap-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-11 w-14 !rounded-lg" />
            ))}
          </div>
          <Skeleton className="h-14 w-full !rounded-lg" />
          <SkeletonText lines={4} />
        </div>
      </div>
    </div>
  );
}

function Gallery({ images, title }) {
  const [active, setActive] = useState(0);
  const list = images?.length ? images : [null];
  return (
    <div className="flex flex-col-reverse gap-3 lg:flex-row">
      {list.length > 1 && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto lg:w-20 lg:flex-col">
          {list.map((src, i) => (
            <button key={src || i} onClick={() => setActive(i)} className={`aspect-square w-16 shrink-0 overflow-hidden rounded-lg border-2 transition lg:w-full ${i === active ? 'border-primary' : 'border-transparent opacity-70 hover:opacity-100'}`} aria-label={`Image ${i + 1}`}>
              <Img src={src} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
      <div className="group aspect-[4/5] flex-1 overflow-hidden rounded-2xl bg-cloud">
        {/* Keyed on the active image: switching thumbnails cross-fades the main photo. */}
        <Img key={list[active] || 'empty'} src={list[active]} alt={title} eager className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
      </div>
    </div>
  );
}

function DealTimer({ endsAt }) {
  const t = useCountdown(endsAt);
  if (!endsAt || t.done) return null;
  return (
    <div className="flex items-center gap-2 rounded-lg bg-primary-50 px-3 py-2 text-sm font-medium text-primary">
      <i className="fa-solid fa-bolt" /> Offre limitée : encore {t.days > 0 && `${t.days} j `}
      {String(t.hours).padStart(2, '0')}:{String(t.minutes).padStart(2, '0')}:{String(t.seconds).padStart(2, '0')}
    </div>
  );
}

function RatingBreakdown({ distribution, total }) {
  return (
    <ul className="space-y-2" aria-label="Répartition des notes">
      {distribution.map((d) => (
        <li key={d.stars} className="flex items-center gap-3 text-sm">
          <span className="flex w-10 shrink-0 items-center gap-1 font-medium">
            {d.stars} <i className="fa-solid fa-star text-xs text-amber-400" />
          </span>
          <ProgressBar value={total ? (d.count / total) * 100 : 0} tone="warning" className="flex-1" />
          <span className="w-8 text-right text-xs text-muted tabular-nums">{d.count}</span>
        </li>
      ))}
    </ul>
  );
}

function ReviewSkeleton() {
  return (
    <div className="card p-5" aria-hidden>
      <div className="flex items-center gap-3">
        <Skeleton className="h-9 w-9 !rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-3 w-20" />
        </div>
      </div>
      <SkeletonText lines={2} className="mt-4" />
    </div>
  );
}

function Reviews({ product }) {
  const [page, setPage] = useState(1);
  const { data, isFetching } = useReviewsQuery({ id: product._id, page });
  const { user } = useAuth();
  const [addReview, { isLoading }] = useAddReviewMutation();
  const notify = useToast();
  const [form, setForm] = useState({ rating: 5, comment: '' });

  const submit = async (e) => {
    e.preventDefault();
    try {
      await addReview({ id: product._id, ...form }).unwrap();
      notify.success('Merci pour votre avis !');
      setForm({ rating: 5, comment: '' });
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  return (
    <section className="mt-16" id="avis">
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <h2 className="section-title">Avis clients</h2>
        <Stars value={product.ratings.average} count={product.ratings.count} size="text-base" />
        <span className="text-sm font-semibold">{product.ratings.average.toFixed(1)} / 5</span>
      </div>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_380px]">
        <div className={`space-y-4 transition-opacity ${isFetching && data ? 'opacity-60' : ''}`}>
          {data?.distribution && data.total > 0 && (
            <Reveal className="card p-5">
              <RatingBreakdown distribution={data.distribution} total={data.total} />
            </Reveal>
          )}
          {!data && Array.from({ length: 3 }).map((_, i) => <ReviewSkeleton key={i} />)}
          {data?.reviews.length === 0 && <EmptyState icon="fa-comment" title="Aucun avis pour le moment">Soyez la première personne à donner votre avis.</EmptyState>}
          {data?.reviews.map((r, i) => (
            <article key={r._id} className="card p-5 animate-slide-up" style={{ animationDelay: `${i * 60}ms`, animationFillMode: 'both' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-100 text-sm font-semibold text-primary">{r.name?.[0]}</span>
                  <div>
                    <p className="text-sm font-semibold">{r.name}</p>
                    <p className="text-xs text-muted">{formatDate(r.createdAt)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {r.verified && (
                    <span className="badge bg-emerald-100 text-emerald-800">
                      <i className="fa-solid fa-circle-check" /> Achat vérifié
                    </span>
                  )}
                  <Stars value={r.rating} />
                </div>
              </div>
              {r.title && <h3 className="mt-3 font-semibold">{r.title}</h3>}
              <p className="mt-2 text-sm leading-relaxed text-obsidian/80">{r.comment}</p>
            </article>
          ))}
          <Pagination page={page} pages={data?.pages} onChange={setPage} />
        </div>
        <div className="card h-fit p-5 lg:sticky lg:top-24">
          <h3 className="mb-4 font-bold">Donner mon avis</h3>
          {user ? (
            <form onSubmit={submit} className="space-y-4">
              <div>
                <span className="label">Votre note</span>
                <div className="flex gap-1 text-2xl text-amber-400">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <button type="button" key={i} onClick={() => setForm({ ...form, rating: i })} aria-label={`${i} étoile${i > 1 ? 's' : ''}`} className="h-10 w-9 transition hover:scale-125">
                      <i key={`${i}-${form.rating >= i}`} className={`${form.rating >= i ? 'fa-solid fa-star animate-pop' : 'fa-regular fa-star'}`} />
                    </button>
                  ))}
                </div>
              </div>
              <Field label="Commentaire">
                <textarea className="input min-h-28" required minLength={3} maxLength={2000} value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} placeholder="Qu’avez-vous pensé de ce produit ?" />
              </Field>
              <LoadingButton className="btn-primary w-full" loading={isLoading} loadingText="Publication…" icon="fa-paper-plane">
                Publier mon avis
              </LoadingButton>
            </form>
          ) : (
            <p className="text-sm text-muted">
              <Link to="/login" state={{ from: `/product/${product.slug}` }} className="link">
                Connectez-vous
              </Link>{' '}
              pour laisser un avis.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export default function ProductDetail() {
  const { slug } = useParams();
  const { data, isLoading, error } = useProductQuery(slug);
  const { config, money } = useStore();
  const { add, isUpdating } = useCart();
  const [variantSku, setVariantSku] = useState(null);
  const [qty, setQty] = useState(1);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const product = data?.product;
  useDocumentTitle(product?.title);

  if (isLoading) return <ProductDetailSkeleton />;
  if (error || !product) {
    return (
      <div className="container-page py-16">
        <EmptyState icon="fa-face-frown" title="Produit introuvable" action={<Link to="/shop" className="btn-primary">Retour à la boutique</Link>} />
      </div>
    );
  }

  const hasVariants = product.variants?.length > 0;
  const variant = hasVariants ? product.variants.find((v) => v.sku === variantSku) : null;
  const price = variant?.price ?? product.price;
  const discountPrice = variant ? (variant.price != null ? variant.discountPrice : product.discountPrice) : product.discountPrice;
  const stock = hasVariants ? (variant ? variant.stock : product.stockSKU) : product.stockSKU;
  const status = stockStatusOf(stock, config?.lowStockThreshold);
  const canBuy = stock > 0 && (!hasVariants || variant);

  const lowStock = config?.lowStockThreshold ?? 5;

  const addToCart = async () => {
    setAdding(true);
    const ok = await add({ productId: product._id, variantSku: variant?.sku || null, quantity: qty, max: stock, title: product.title });
    setAdding(false);
    if (ok) {
      setQty(1);
      setAdded(true);
      setTimeout(() => setAdded(false), 1800);
    }
  };

  return (
    <div className="container-page py-6 lg:py-10">
      <Breadcrumbs
        items={[
          { label: 'Accueil', to: '/' },
          { label: 'Boutique', to: '/shop' },
          ...(product.category ? [{ label: product.category.name, to: `/shop?category=${product.category.slug}` }] : []),
          { label: product.title },
        ]}
      />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-12">
        <Gallery images={product.images} title={product.title} />

        <div className="flex flex-col gap-5">
          <div>
            {product.brand && <p className="text-sm font-semibold uppercase tracking-wider text-primary">{product.brand}</p>}
            <h1 className="mt-1 text-3xl font-bold leading-tight lg:text-4xl">{product.title}</h1>
            <a href="#avis" className="mt-2 inline-flex">
              <Stars value={product.ratings.average} count={product.ratings.count} />
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Price price={price} discountPrice={discountPrice} size="text-3xl" />
            <StockBadge status={status} />
          </div>
          <DealTimer endsAt={product.dealEndsAt} />
          <p className="text-xs text-muted">TVA incluse. Livraison offerte dès {money(config?.freeShippingThreshold ?? 30000)}.</p>

          {hasVariants && (
            <div>
              <p className="label">
                Option : <span className="font-normal text-muted">{variant?.name || 'veuillez choisir'}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => (
                  <button
                    key={v.sku}
                    onClick={() => {
                      setVariantSku(v.sku);
                      setQty(1);
                    }}
                    disabled={v.stock <= 0}
                    className={`relative min-h-11 min-w-14 rounded-lg border-2 px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:border-cloud disabled:text-muted disabled:line-through ${
                      variantSku === v.sku ? 'border-primary bg-primary-50 text-primary' : 'border-cloud hover:border-primary-light'
                    }`}
                    aria-pressed={variantSku === v.sku}
                  >
                    {v.name.replace(/^Taille /, '')}
                    {v.stock > 0 && v.stock <= (config?.lowStockThreshold ?? 5) && <span className="absolute -right-1.5 -top-1.5 h-3 w-3 rounded-full bg-amber-400" title="Stock faible" />}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Scarcity gauge: shown when the selected item is running low. */}
          {(!hasVariants || variant) && stock > 0 && stock <= lowStock && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 animate-fade-in">
              <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-800">
                <i className="fa-solid fa-fire" /> Plus que {stock} article{stock > 1 ? 's' : ''} en stock
              </p>
              <ProgressBar value={(stock / (lowStock * 2)) * 100} tone="warning" size="sm" />
            </div>
          )}

          <div className="flex gap-3">
            <QuantityInput className="h-[52px]" value={qty} onChange={setQty} max={Math.max(1, Math.min(stock, 99))} disabled={!canBuy} />
            <LoadingButton
              className={`btn-lg min-w-0 flex-1 !px-3 sm:!px-6 ${added ? 'btn bg-emerald-600 text-white' : 'btn-primary'}`}
              onClick={addToCart}
              disabled={!canBuy || isUpdating}
              loading={adding}
              loadingText="Ajout en cours…"
              success={added}
              successText="Ajouté au panier"
              icon="fa-cart-plus"
            >
              {stock <= 0 ? 'Rupture de stock' : hasVariants && !variant ? 'Choisissez une option' : 'Ajouter au panier'}
            </LoadingButton>
          </div>

          <ul className="grid grid-cols-3 gap-2 rounded-xl bg-cloud p-4 text-center text-xs sm:text-sm">
            {[
              ['fa-truck-fast', 'Livraison 3-5 j'],
              ['fa-rotate-left', 'Retours 30 jours'],
              ['fa-lock', 'Paiement sécurisé'],
            ].map(([icon, label]) => (
              <li key={icon} className="flex flex-col items-center gap-1.5">
                <i className={`fa-solid ${icon} text-lg text-primary`} /> {label}
              </li>
            ))}
          </ul>

          {product.description && (
            <div>
              <h2 className="mb-2 font-bold">Description</h2>
              <p className="whitespace-pre-line text-sm leading-relaxed text-obsidian/80">{product.description}</p>
            </div>
          )}
          {product.attributes?.length > 0 && (
            <div>
              <h2 className="mb-2 font-bold">Caractéristiques</h2>
              <dl className="divide-y divide-cloud rounded-xl border border-cloud text-sm">
                {product.attributes.map((a) => (
                  <div key={a.name} className="flex justify-between gap-4 px-4 py-2.5">
                    <dt className="text-muted">{a.name}</dt>
                    <dd className="text-right font-medium">{a.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </div>

      <Reviews product={product} />

      {data.related?.length > 0 && (
        <section className="mt-16">
          <h2 className="section-title mb-6">Vous aimerez aussi</h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-4">
            {data.related.slice(0, 4).map((p) => (
              <ProductCard key={p._id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
