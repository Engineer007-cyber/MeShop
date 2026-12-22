import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  errorMessage,
  useAdminProductQuery,
  useAdminProductsQuery,
  useCategoriesQuery,
  useCreateProductMutation,
  useDeleteProductMutation,
  useUpdateProductMutation,

} from '../../app/api';
import { EmptyState, Field, Img, PageLoader, Pagination, Spinner, StockBadge } from '../../components/ui';
import { LoadingButton, ProgressBar, TableSkeleton } from '../../components/motion';
import { uploadImages } from '../../utils/upload';
import { useDebounce, useDocumentTitle, useStore, useToast } from '../../hooks';

export function AdminProducts() {
  useDocumentTitle('Produits');
  const [q, setQ] = useState('');
  const [stock, setStock] = useState('');
  const [page, setPage] = useState(1);
  const search = useDebounce(q, 300);
  const { data, isLoading, isFetching } = useAdminProductsQuery({ q: search, stock, page });
  const [remove] = useDeleteProductMutation();
  const { money } = useStore();
  const notify = useToast();

  useEffect(() => { setPage(1); }, [search, stock]);

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-cloud p-4 sm:flex-row sm:items-center">
        <input className="input h-11 py-0 sm:max-w-xs" placeholder="Rechercher un produit…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher" />
        <select className="input h-11 w-auto py-0" value={stock} onChange={(e) => setStock(e.target.value)} aria-label="Filtrer par stock">
          <option value="">Tous les stocks</option>
          <option value="low">Stock faible / rupture</option>
        </select>
        {isFetching && <Spinner />}
        <Link to="/admin/products/new" className="btn-primary sm:ml-auto">
          <i className="fa-solid fa-plus" /> Nouveau produit
        </Link>
      </div>
      {isLoading ? (
        <TableSkeleton cols={6} />
      ) : !data?.products.length ? (
        <div className="p-6">
          <EmptyState title="Aucun produit" />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-cloud text-left text-xs uppercase text-muted">
              <tr>
                <th className="px-4 py-3">Produit</th>
                <th className="px-4 py-3">Catégorie</th>
                <th className="px-4 py-3 text-right">Prix</th>
                <th className="px-4 py-3 text-right">Stock</th>
                <th className="px-4 py-3 text-right">Vendus</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-cloud">
              {data.products.map((p) => (
                <tr key={p._id} className="hover:bg-primary-50/40">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Img src={p.images?.[0]} alt="" className="h-12 w-10 rounded-md object-cover" />
                      <div className="min-w-0">
                        <p className="max-w-64 truncate font-medium">{p.title}</p>
                        <p className="text-xs text-muted">{p.variants?.length ? `${p.variants.length} variantes` : p.sku || '—'}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted">{p.category?.name || '—'}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {p.discountPrice ? (
                      <>
                        <span className="font-semibold text-primary">{money(p.discountPrice)}</span>
                        <span className="ml-1 text-xs text-muted line-through">{money(p.price)}</span>
                      </>
                    ) : (
                      money(p.price)
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="mr-2 tabular-nums">{p.stockSKU}</span>
                    <StockBadge status={p.stockStatus} />
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{p.sold}</td>
                  <td className="px-4 py-3">
                    {p.isActive ? <span className="badge bg-emerald-100 text-emerald-800">Actif</span> : <span className="badge bg-cloud text-muted">Archivé</span>}
                    {p.isFeatured && <span className="badge ml-1 bg-primary-100 text-primary">Tendance</span>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <Link to={`/product/${p.slug}`} target="_blank" className="btn-ghost btn-sm" aria-label="Voir">
                        <i className="fa-solid fa-eye" />
                      </Link>
                      <Link to={`/admin/products/${p._id}`} className="btn-ghost btn-sm" aria-label="Modifier">
                        <i className="fa-solid fa-pen" />
                      </Link>
                      <button
                        className="btn-ghost btn-sm text-red-600"
                        aria-label="Supprimer"
                        onClick={async () => {
                          if (!window.confirm(`Supprimer « ${p.title} » ?`)) return;
                          try {
                            await remove(p._id).unwrap();
                            notify.success('Produit supprimé');
                          } catch (err) {
                            notify.error(errorMessage(err));
                          }
                        }}
                      >
                        <i className="fa-solid fa-trash" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="pb-4">
        <Pagination page={page} pages={data?.pages} onChange={setPage} />
      </div>
    </div>
  );
}

const EMPTY = {
  title: '',
  brand: '',
  description: '',
  category: '',
  price: '',
  discountPrice: '',
  stockSKU: 0,
  sku: '',
  images: [],
  variants: [],
  attributes: [],
  isFeatured: false,
  isActive: true,
  dealEndsAt: '',
};

const toForm = (p) => ({
  ...EMPTY,
  ...p,
  category: p.category?._id || p.category || '',
  discountPrice: p.discountPrice ?? '',
  dealEndsAt: p.dealEndsAt ? new Date(p.dealEndsAt).toISOString().slice(0, 16) : '',
  variants: (p.variants || []).map((v) => ({ ...v, price: v.price ?? '', discountPrice: v.discountPrice ?? '' })),
});

const toPayload = (f) => ({
  title: f.title,
  brand: f.brand || undefined,
  description: f.description,
  category: f.category || null,
  price: Number(f.price),
  discountPrice: f.discountPrice === '' ? null : Number(f.discountPrice),
  stockSKU: Number(f.stockSKU) || 0,
  sku: f.sku || undefined,
  images: f.images,
  attributes: f.attributes.filter((a) => a.name.trim()),
  variants: f.variants
    .filter((v) => v.sku.trim() && v.name.trim())
    .map((v) => ({
      sku: v.sku,
      name: v.name,
      ...(v.options && { options: v.options }),
      stock: Number(v.stock) || 0,
      price: v.price === '' ? null : Number(v.price),
      discountPrice: v.discountPrice === '' ? null : Number(v.discountPrice),
    })),
  isFeatured: f.isFeatured,
  isActive: f.isActive,
  dealEndsAt: f.dealEndsAt ? new Date(f.dealEndsAt).toISOString() : null,
});

export function ProductForm() {
  const { id } = useParams();
  const isNew = !id || id === 'new';
  useDocumentTitle(isNew ? 'Nouveau produit' : 'Modifier le produit');
  const { data, isLoading } = useAdminProductQuery(id, { skip: isNew });
  const { data: cats } = useCategoriesQuery({ all: 'true' });
  const [create, { isLoading: creating }] = useCreateProductMutation();
  const [update, { isLoading: updating }] = useUpdateProductMutation();
  const [uploadProgress, setUploadProgress] = useState(null); // null when idle, 0-100 while uploading
  const uploading = uploadProgress !== null;
  const [form, setForm] = useState(EMPTY);
  const navigate = useNavigate();
  const notify = useToast();

  useEffect(() => {
    if (data?.product) setForm(toForm(data.product));
  }, [data]);

  if (!isNew && isLoading) return <PageLoader label="Chargement du produit…" />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const setRow = (key, i, field, value) => setForm({ ...form, [key]: form[key].map((r, j) => (j === i ? { ...r, [field]: value } : r)) });
  const removeRow = (key, i) => setForm({ ...form, [key]: form[key].filter((_, j) => j !== i) });

  const onFiles = async (e) => {
    const files = e.target.files;
    if (!files?.length) return;
    setUploadProgress(0);
    try {
      const urls = await uploadImages(files, { onProgress: setUploadProgress });
      setForm((f) => ({ ...f, images: [...f.images, ...urls] }));
      notify.success(`${urls.length} image(s) ajoutée(s)`);
    } catch (err) {
      notify.error(err.message);
    }
    setUploadProgress(null);
    e.target.value = '';
  };

  const submit = async (e) => {
    e.preventDefault();
    try {
      const payload = toPayload(form);
      if (isNew) await create(payload).unwrap();
      else await update({ id, ...payload }).unwrap();
      notify.success('Produit enregistré');
      navigate('/admin/products');
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <section className="card space-y-4 p-5">
          <h2 className="font-bold">Informations</h2>
          <Field label="Titre">
            <input className="input" required minLength={2} value={form.title} onChange={set('title')} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Marque">
              <input className="input" value={form.brand} onChange={set('brand')} />
            </Field>
            <Field label="Catégorie">
              <select className="input" value={form.category} onChange={set('category')}>
                <option value="">— Aucune —</option>
                {cats?.categories.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Description">
            <textarea className="input min-h-32" value={form.description} onChange={set('description')} />
          </Field>
        </section>

        <section className="card space-y-4 p-5">
          <h2 className="font-bold">Images</h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {form.images.map((src, i) => (
              <div key={src} className="group relative aspect-square overflow-hidden rounded-lg animate-pop">
                <Img src={src} alt="" className="h-full w-full object-cover" />
                {i === 0 && <span className="badge absolute left-1 top-1 bg-obsidian text-[10px] text-white">Principale</span>}
                <div className="absolute inset-x-0 bottom-0 flex justify-center gap-1 bg-ink/60 p-1 opacity-0 transition group-hover:opacity-100">
                  {i > 0 && (
                    <button type="button" className="h-7 w-7 text-white" aria-label="Définir comme principale" onClick={() => setForm({ ...form, images: [src, ...form.images.filter((x) => x !== src)] })}>
                      <i className="fa-solid fa-star" />
                    </button>
                  )}
                  <button type="button" className="h-7 w-7 text-white" aria-label="Retirer" onClick={() => setForm({ ...form, images: form.images.filter((x) => x !== src) })}>
                    <i className="fa-solid fa-trash" />
                  </button>
                </div>
              </div>
            ))}
            <label className={`flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-xs transition ${uploading ? 'border-primary bg-primary-50 text-primary' : 'cursor-pointer border-cloud text-muted hover:border-primary hover:text-primary'}`}>
              {uploading ? <Spinner /> : <i className="fa-solid fa-cloud-arrow-up text-xl" />}
              {uploading ? `${uploadProgress} %` : 'Ajouter'}
              <input type="file" accept="image/*" multiple className="sr-only" onChange={onFiles} disabled={uploading} />
            </label>
          </div>
          {uploading && (
            <div className="animate-fade-in">
              <ProgressBar value={uploadProgress} showValue label={uploadProgress < 100 ? 'Téléversement des images…' : 'Optimisation en WebP…'} />
            </div>
          )}
          <p className="text-xs text-muted">Les images sont automatiquement converties en WebP et redimensionnées.</p>
        </section>

        <section className="card space-y-4 p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold">Variantes</h2>
              <p className="text-xs text-muted">Tailles, teintes… Chaque variante a son SKU, son stock et éventuellement son prix.</p>
            </div>
            <button type="button" className="btn-outline btn-sm" onClick={() => setForm({ ...form, variants: [...form.variants, { sku: '', name: '', stock: 0, price: '', discountPrice: '' }] })}>
              <i className="fa-solid fa-plus" /> Variante
            </button>
          </div>
          {form.variants.length > 0 && (
            <div className="space-y-2">
              <div className="hidden grid-cols-[1fr_1.4fr_80px_90px_90px_40px] gap-2 text-xs font-semibold uppercase text-muted md:grid">
                <span>SKU</span>
                <span>Nom</span>
                <span>Stock</span>
                <span>Prix</span>
                <span>Promo</span>
                <span />
              </div>
              {form.variants.map((v, i) => (
                <div key={i} className="grid grid-cols-2 gap-2 rounded-lg bg-cloud p-2 md:grid-cols-[1fr_1.4fr_80px_90px_90px_40px] md:bg-transparent md:p-0">
                  <input className="input py-2" placeholder="SKU" required value={v.sku} onChange={(e) => setRow('variants', i, 'sku', e.target.value)} aria-label="SKU" />
                  <input className="input py-2" placeholder="Nom (ex. Taille M)" required value={v.name} onChange={(e) => setRow('variants', i, 'name', e.target.value)} aria-label="Nom" />
                  <input className="input py-2" type="number" min="0" value={v.stock} onChange={(e) => setRow('variants', i, 'stock', e.target.value)} aria-label="Stock" />
                  <input className="input py-2" type="number" min="0" step="0.01" placeholder="Hérité" value={v.price} onChange={(e) => setRow('variants', i, 'price', e.target.value)} aria-label="Prix" />
                  <input className="input py-2" type="number" min="0" step="0.01" placeholder="—" value={v.discountPrice} onChange={(e) => setRow('variants', i, 'discountPrice', e.target.value)} aria-label="Prix promo" />
                  <button type="button" className="btn-ghost text-red-600" onClick={() => removeRow('variants', i)} aria-label="Supprimer la variante">
                    <i className="fa-solid fa-xmark" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">Caractéristiques</h2>
            <button type="button" className="btn-outline btn-sm" onClick={() => setForm({ ...form, attributes: [...form.attributes, { name: '', value: '' }] })}>
              <i className="fa-solid fa-plus" /> Ligne
            </button>
          </div>
          {form.attributes.map((a, i) => (
            <div key={i} className="grid grid-cols-[1fr_1.5fr_40px] gap-2">
              <input className="input py-2" placeholder="Nom (ex. Matière)" value={a.name} onChange={(e) => setRow('attributes', i, 'name', e.target.value)} aria-label="Nom" />
              <input className="input py-2" placeholder="Valeur" value={a.value} onChange={(e) => setRow('attributes', i, 'value', e.target.value)} aria-label="Valeur" />
              <button type="button" className="btn-ghost text-red-600" onClick={() => removeRow('attributes', i)} aria-label="Supprimer">
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
          ))}
        </section>
      </div>

      <div className="space-y-6">
        <section className="card space-y-4 p-5 xl:sticky xl:top-24">
          <h2 className="font-bold">Prix & stock</h2>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Prix">
              <input className="input" type="number" min="0" step="0.01" required value={form.price} onChange={set('price')} />
            </Field>
            <Field label="Prix promo">
              <input className="input" type="number" min="0" step="0.01" value={form.discountPrice} onChange={set('discountPrice')} />
            </Field>
          </div>
          <Field label="Stock" hint={form.variants.length ? 'Calculé à partir des variantes.' : undefined}>
            <input className="input" type="number" min="0" value={form.variants.length ? form.variants.reduce((s, v) => s + (Number(v.stock) || 0), 0) : form.stockSKU} onChange={set('stockSKU')} disabled={form.variants.length > 0} />
          </Field>
          <Field label="SKU produit">
            <input className="input" value={form.sku} onChange={set('sku')} />
          </Field>
          <Field label="Fin de l’offre flash (optionnel)">
            <input className="input" type="datetime-local" value={form.dealEndsAt} onChange={set('dealEndsAt')} />
          </Field>
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" className="h-5 w-5 accent-primary" checked={form.isFeatured} onChange={set('isFeatured')} /> Mettre en avant (Tendances)
          </label>
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" className="h-5 w-5 accent-primary" checked={form.isActive} onChange={set('isActive')} /> Visible en boutique
          </label>
          <div className="flex gap-2 pt-2">
            <Link to="/admin/products" className="btn-outline flex-1">
              Annuler
            </Link>
            <LoadingButton className="btn-primary flex-1" loading={creating || updating} loadingText="Enregistrement…" disabled={uploading} icon="fa-floppy-disk">
              Enregistrer
            </LoadingButton>
          </div>
        </section>
      </div>
    </form>
  );
}
