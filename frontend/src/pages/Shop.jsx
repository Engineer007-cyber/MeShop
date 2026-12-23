import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCategoriesQuery, useProductsQuery } from '../app/api';
import ProductCard, { ProductCardSkeleton } from '../components/ProductCard';
import { Breadcrumbs, EmptyState, Pagination } from '../components/ui';
import { useDebounce, useDocumentTitle, useStore } from '../hooks';

const SORTS = [
  ['newest', 'Nouveautés'],
  ['popularity', 'Popularité'],
  ['rating', 'Mieux notés'],
  ['price_asc', 'Prix croissant'],
  ['price_desc', 'Prix décroissant'],
];

function PriceRange({ bounds, value, onChange }) {
  const { money } = useStore();
  const [local, setLocal] = useState(value);
  const debounced = useDebounce(local, 400);
  useEffect(() => { setLocal(value); }, [value[0], value[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (debounced[0] !== value[0] || debounced[1] !== value[1]) onChange(debounced);
  }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps

  // Large amounts (FCFA) move by 500; the ends are widened to stay on that grid.
  const unit = bounds.max - bounds.min > 10000 ? 500 : 1;
  const min = Math.floor(bounds.min / unit) * unit;
  const max = Math.max(Math.ceil(bounds.max / unit) * unit, min + unit);
  const pct = (v) => ((v - min) / (max - min)) * 100;
  return (
    <div>
      <div className="relative h-6">
        <div className="absolute top-1/2 h-1.5 w-full -translate-y-1/2 rounded-full bg-cloud" />
        <div className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-primary" style={{ left: `${pct(local[0])}%`, right: `${100 - pct(local[1])}%` }} />
        {[0, 1].map((i) => (
          <input
            key={i}
            type="range"
            min={min}
            max={max}
            step={unit}
            value={local[i]}
            aria-label={i ? 'Prix maximum' : 'Prix minimum'}
            onChange={(e) => {
              const v = Number(e.target.value);
              setLocal(i ? [local[0], Math.max(v, local[0])] : [Math.min(v, local[1]), local[1]]);
            }}
            className="range-thumb absolute inset-0 h-6 w-full"
          />
        ))}
      </div>
      <div className="mt-2 flex justify-between text-sm font-medium">
        <span>{money(local[0])}</span>
        <span>{money(local[1])}</span>
      </div>
    </div>
  );
}

function Filters({ params, set, bounds, categories }) {
  const price = [Number(params.get('minPrice') ?? bounds.min), Number(params.get('maxPrice') ?? bounds.max)];
  const check = (key, label) => (
    <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
      <input type="checkbox" className="h-5 w-5 accent-primary" checked={params.get(key) === 'true'} onChange={(e) => set({ [key]: e.target.checked ? 'true' : null })} />
      {label}
    </label>
  );
  return (
    <div className="space-y-7">
      <div>
        <h3 className="mb-3 text-sm font-bold uppercase tracking-wide">Catégories</h3>
        <div className="space-y-1">
          {[{ _id: 'all', slug: null, name: 'Tout' }, ...categories].map((c) => {
            const active = (params.get('category') || null) === c.slug;
            return (
              <button
                key={c._id}
                onClick={() => set({ category: c.slug })}
                className={`flex min-h-10 w-full items-center justify-between rounded-lg px-3 text-left text-sm transition ${active ? 'bg-primary text-white' : 'hover:bg-cloud'}`}
              >
                {c.name}
                {c.productCount !== undefined && <span className={`text-xs ${active ? 'text-white/80' : 'text-muted'}`}>{c.productCount}</span>}
              </button>
            );
          })}
        </div>
      </div>
      {bounds.max > 0 && (
        <div>
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wide">Prix</h3>
          <PriceRange
            bounds={bounds}
            value={price}
            onChange={([lo, hi]) => set({ minPrice: lo > bounds.min ? lo : null, maxPrice: hi < bounds.max ? hi : null })}
          />
        </div>
      )}
      <div>
        <h3 className="mb-3 text-sm font-bold uppercase tracking-wide">Note minimale</h3>
        <div className="flex flex-wrap gap-2">
          {[4, 3, 2].map((r) => {
            const active = params.get('rating') === String(r);
            return (
              <button key={r} onClick={() => set({ rating: active ? null : r })} className={`badge h-9 px-3 text-sm ${active ? 'bg-primary text-white' : 'bg-cloud text-obsidian hover:bg-primary-100'}`}>
                {r}+ <i className="fa-solid fa-star text-amber-400" />
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-bold uppercase tracking-wide">Disponibilité</h3>
        {check('inStock', 'En stock uniquement')}
        {check('onSale', 'En promotion')}
        {check('featured', 'Tendances')}
      </div>
    </div>
  );
}

export default function Shop() {
  const [params, setParams] = useSearchParams();
  const [drawer, setDrawer] = useState(false);
  const { data: catData } = useCategoriesQuery();
  const query = Object.fromEntries(params.entries());
  const { data, isFetching, isLoading } = useProductsQuery({ limit: 12, ...query });
  const categories = catData?.categories || [];
  const category = categories.find((c) => c.slug === params.get('category'));
  const bounds = data?.priceRange || { min: 0, max: 0 };
  useDocumentTitle(category?.name || (params.get('q') ? `Recherche « ${params.get('q')} »` : 'Boutique'));

  const set = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => (v === null || v === undefined || v === '' ? next.delete(k) : next.set(k, v)));
    if (!('page' in changes)) next.delete('page');
    setParams(next);
  };

  const activeCount = ['category', 'minPrice', 'maxPrice', 'rating', 'inStock', 'onSale', 'featured'].filter((k) => params.get(k)).length;
  const page = Number(params.get('page') || 1);

  return (
    <div className="container-page py-6 lg:py-10">
      <Breadcrumbs items={[{ label: 'Accueil', to: '/' }, { label: 'Boutique', to: category ? '/shop' : undefined }, ...(category ? [{ label: category.name }] : [])]} />
      {/* Title and toolbar share one row on desktop, so filters and products start at the same height. */}
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold">{params.get('q') ? `Résultats pour « ${params.get('q')} »` : category?.name || 'Toute la boutique'}</h1>
          <p className="text-sm text-muted">{data ? `${data.total} produit${data.total > 1 ? 's' : ''}` : 'Chargement…'}</p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <button className="btn-outline lg:hidden" onClick={() => setDrawer(true)}>
            <i className="fa-solid fa-sliders" /> Filtres {activeCount > 0 && <span className="badge bg-primary text-white">{activeCount}</span>}
          </button>
          {activeCount > 0 && (
            <button className="btn-ghost hidden sm:inline-flex" onClick={() => setParams(params.get('q') ? { q: params.get('q') } : {})}>
              <i className="fa-solid fa-xmark" /> Réinitialiser
            </button>
          )}
          <label className="ml-auto flex items-center gap-2 text-sm">
            <span className="hidden text-muted sm:inline">Trier par</span>
            <select value={params.get('sort') || 'newest'} onChange={(e) => set({ sort: e.target.value })} className="input h-11 w-auto py-0 pr-8">
              {SORTS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="flex gap-8">
        <aside className="hidden w-64 shrink-0 lg:block">
          <div className="sticky top-24">
            <Filters params={params} set={set} bounds={bounds} categories={categories} />
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          {!isLoading && data?.products.length === 0 ? (
            <EmptyState icon="fa-magnifying-glass" title="Aucun produit trouvé" action={<button className="btn-primary" onClick={() => setParams({})}>Voir tous les produits</button>}>
              Essayez d’élargir vos filtres ou une autre recherche.
            </EmptyState>
          ) : (
            <div className={`grid grid-cols-2 gap-3 transition-opacity sm:gap-5 md:grid-cols-3 ${isFetching ? 'opacity-60' : ''}`}>
              {isLoading
                ? Array.from({ length: 6 }).map((_, i) => <ProductCardSkeleton key={i} />)
                : data.products.map((p, i) => (
                    // Staggered entrance each time the result set changes (filters, page, sort).
                    <div key={`${p._id}-${params.toString()}`} className="animate-slide-up" style={{ animationDelay: `${Math.min(i, 8) * 45}ms`, animationFillMode: 'both' }}>
                      <ProductCard product={p} className="h-full" />
                    </div>
                  ))}
            </div>
          )}
          <Pagination page={page} pages={data?.pages} onChange={(p) => { set({ page: p }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
        </div>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink/60 animate-fade-in" onClick={() => setDrawer(false)} />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[88vh] flex-col rounded-t-3xl bg-white animate-slide-up">
            <div className="flex items-center justify-between border-b border-cloud p-4">
              <h2 className="text-lg font-bold">Filtres</h2>
              <button onClick={() => setDrawer(false)} className="h-11 w-11" aria-label="Fermer">
                <i className="fa-solid fa-xmark text-xl" />
              </button>
            </div>
            <div className="overflow-y-auto p-5">
              <Filters params={params} set={set} bounds={bounds} categories={categories} />
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-cloud p-4">
              <button className="btn-outline btn-lg" onClick={() => setParams({})}>
                Effacer
              </button>
              <button className="btn-primary btn-lg" onClick={() => setDrawer(false)}>
                Voir {data?.total ?? ''} produits
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
