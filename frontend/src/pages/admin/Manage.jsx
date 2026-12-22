import { useState } from 'react';
import {
  errorMessage,
  useAdminUsersQuery,
  useBannersQuery,
  useCategoriesQuery,
  useCouponsQuery,
  useCreateBannerMutation,
  useCreateCategoryMutation,
  useCreateCouponMutation,
  useDeleteBannerMutation,
  useDeleteCategoryMutation,
  useDeleteCouponMutation,
  useDeleteUserMutation,
  useUpdateBannerMutation,
  useUpdateCategoryMutation,
  useUpdateCouponMutation,
  useUpdateUserMutation,

} from '../../app/api';
import { EmptyState, Field, Img, Modal, PageLoader, Pagination, Spinner } from '../../components/ui';
import { LoadingButton, ProgressBar, TableSkeleton } from '../../components/motion';
import { uploadImages } from '../../utils/upload';
import { useAuth, useDebounce, useDocumentTitle, useStore, useToast } from '../../hooks';
import { formatDate } from '../../utils/format';

function ImageField({ value, onChange, folder }) {
  const [progress, setProgress] = useState(null);
  const notify = useToast();
  return (
    <div className="space-y-2">
    <div className="flex items-center gap-3">
      <Img key={value} src={value} alt="" className="h-16 w-24 rounded-lg object-cover" />
      <label className={`btn-outline btn-sm ${progress === null ? 'cursor-pointer' : 'pointer-events-none opacity-70'}`}>
        {progress !== null ? <Spinner /> : <i className="fa-solid fa-cloud-arrow-up" />} {progress !== null ? `${progress} %` : 'Téléverser'}
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={async (e) => {
            if (!e.target.files?.length) return;
            setProgress(0);
            try {
              const urls = await uploadImages(e.target.files, { folder, onProgress: setProgress });
              onChange(urls[0]);
            } catch (err) {
              notify.error(err.message);
            }
            setProgress(null);
          }}
        />
      </label>
      {value && (
        <button type="button" className="btn-ghost btn-sm text-red-600" onClick={() => onChange('')}>
          Retirer
        </button>
      )}
    </div>
      {progress !== null && <ProgressBar value={progress} size="sm" label={progress < 100 ? 'Téléversement…' : 'Optimisation…'} />}
    </div>
  );
}

/** Generic "list + modal form" CRUD screen used by categories, banners and coupons. */
function useCrud({ create, update, remove, label }) {
  const [editing, setEditing] = useState(null);
  const notify = useToast();
  const save = async (form) => {
    try {
      if (editing?._id) await update({ id: editing._id, ...form }).unwrap();
      else await create(form).unwrap();
      notify.success(`${label} enregistré(e)`);
      setEditing(null);
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };
  const destroy = async (item, name) => {
    if (!window.confirm(`Supprimer « ${name} » ?`)) return;
    try {
      await remove(item._id).unwrap();
      notify.success(`${label} supprimé(e)`);
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };
  return { editing, setEditing, save, destroy };
}

function Toolbar({ title, onAdd, children }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <p className="text-sm text-muted">{title}</p>
      {children}
      <button className="btn-primary ml-auto" onClick={onAdd}>
        <i className="fa-solid fa-plus" /> Ajouter
      </button>
    </div>
  );
}

/* ---------- Categories ---------- */

const ICONS = ['fa-shirt', 'fa-wand-magic-sparkles', 'fa-gem', 'fa-bag-shopping', 'fa-shoe-prints', 'fa-glasses', 'fa-heart', 'fa-mobile-screen', 'fa-tag'];

function CategoryForm({ initial, onSubmit, loading }) {
  const [f, setF] = useState({ name: '', description: '', image: '', icon: 'fa-tag', order: 0, isActive: true, ...initial });
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onSubmit({ name: f.name, description: f.description, image: f.image, icon: f.icon, order: Number(f.order), isActive: f.isActive }); }}>
      <Field label="Nom"><input className="input" required minLength={2} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="Description"><textarea className="input" value={f.description || ''} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      <Field label="Image"><ImageField value={f.image} folder="categories" onChange={(image) => setF({ ...f, image })} /></Field>
      <div>
        <span className="label">Icône</span>
        <div className="flex flex-wrap gap-2">
          {ICONS.map((i) => (
            <button type="button" key={i} onClick={() => setF({ ...f, icon: i })} className={`h-11 w-11 rounded-lg border-2 ${f.icon === i ? 'border-primary bg-primary-50 text-primary' : 'border-cloud'}`} aria-label={i}>
              <i className={`fa-solid ${i}`} />
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Ordre d’affichage"><input className="input" type="number" value={f.order} onChange={(e) => setF({ ...f, order: e.target.value })} /></Field>
        <label className="mt-8 flex items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5 accent-primary" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} /> Active</label>
      </div>
      <LoadingButton className="btn-primary w-full" loading={loading} loadingText="Enregistrement…" icon="fa-floppy-disk">Enregistrer</LoadingButton>
    </form>
  );
}

export function AdminCategories() {
  useDocumentTitle('Catégories');
  const { data, isLoading } = useCategoriesQuery({ all: 'true' });
  const [create, c] = useCreateCategoryMutation();
  const [update, u] = useUpdateCategoryMutation();
  const [remove] = useDeleteCategoryMutation();
  const crud = useCrud({ create, update, remove, label: 'Catégorie' });
  if (isLoading) return <PageLoader />;
  return (
    <div>
      <Toolbar title={`${data.categories.length} catégorie(s)`} onAdd={() => crud.setEditing({})} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {data.categories.map((cat) => (
          <div key={cat._id} className="card overflow-hidden">
            <Img src={cat.image} alt="" className="h-32 w-full object-cover" />
            <div className="p-4">
              <div className="flex items-center gap-2">
                <i className={`fa-solid ${cat.icon} text-primary`} />
                <h3 className="font-semibold">{cat.name}</h3>
                {!cat.isActive && <span className="badge bg-cloud text-muted">Inactive</span>}
              </div>
              <p className="mt-1 text-xs text-muted">{cat.productCount} produit(s)</p>
              <div className="mt-3 flex gap-2">
                <button className="btn-outline btn-sm" onClick={() => crud.setEditing(cat)}>Modifier</button>
                <button className="btn-ghost btn-sm text-red-600" onClick={() => crud.destroy(cat, cat.name)}>Supprimer</button>
              </div>
            </div>
          </div>
        ))}
      </div>
      <Modal open={Boolean(crud.editing)} onClose={() => crud.setEditing(null)} title={crud.editing?._id ? 'Modifier la catégorie' : 'Nouvelle catégorie'}>
        {crud.editing && <CategoryForm initial={crud.editing} onSubmit={crud.save} loading={c.isLoading || u.isLoading} />}
      </Modal>
    </div>
  );
}

/* ---------- Banners ---------- */

const localDate = (d) => (d ? new Date(d).toISOString().slice(0, 16) : '');

function BannerForm({ initial, onSubmit, loading }) {
  const [f, setF] = useState({ title: '', subtitle: '', image: '', ctaText: 'Acheter', ctaLink: '/shop', placement: 'hero', discountLabel: '', order: 0, isActive: true, ...initial, endsAt: localDate(initial.endsAt) });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          title: f.title, subtitle: f.subtitle, image: f.image, ctaText: f.ctaText, ctaLink: f.ctaLink, placement: f.placement,
          discountLabel: f.discountLabel, order: Number(f.order), isActive: f.isActive, endsAt: f.endsAt ? new Date(f.endsAt).toISOString() : null,
        });
      }}
    >
      <div className="sm:col-span-2"><Field label="Titre"><input className="input" required minLength={2} value={f.title} onChange={set('title')} /></Field></div>
      <div className="sm:col-span-2"><Field label="Sous-titre"><input className="input" value={f.subtitle || ''} onChange={set('subtitle')} /></Field></div>
      <div className="sm:col-span-2"><Field label="Image"><ImageField value={f.image} folder="banners" onChange={(image) => setF({ ...f, image })} /></Field></div>
      <Field label="Emplacement">
        <select className="input" value={f.placement} onChange={set('placement')}>
          <option value="hero">Carrousel d’accueil</option>
          <option value="deal">Carte vente flash</option>
        </select>
      </Field>
      <Field label="Badge remise (ex. -25 %)"><input className="input" value={f.discountLabel || ''} onChange={set('discountLabel')} /></Field>
      <Field label="Texte du bouton"><input className="input" value={f.ctaText || ''} onChange={set('ctaText')} /></Field>
      <Field label="Lien du bouton"><input className="input" value={f.ctaLink || ''} onChange={set('ctaLink')} /></Field>
      <Field label="Fin (compte à rebours)" hint="Optionnel — masquée automatiquement après cette date."><input className="input" type="datetime-local" value={f.endsAt} onChange={set('endsAt')} /></Field>
      <Field label="Ordre"><input className="input" type="number" value={f.order} onChange={set('order')} /></Field>
      <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5 accent-primary" checked={f.isActive} onChange={set('isActive')} /> Active</label>
      <LoadingButton className="btn-primary sm:col-span-2" loading={loading} loadingText="Enregistrement…" icon="fa-floppy-disk">Enregistrer</LoadingButton>
    </form>
  );
}

export function AdminBanners() {
  useDocumentTitle('Bannières');
  const { data, isLoading } = useBannersQuery({ all: 'true' });
  const [create, c] = useCreateBannerMutation();
  const [update, u] = useUpdateBannerMutation();
  const [remove] = useDeleteBannerMutation();
  const crud = useCrud({ create, update, remove, label: 'Bannière' });
  if (isLoading) return <PageLoader />;
  return (
    <div>
      <Toolbar title="Carrousel d’accueil et cartes de ventes flash" onAdd={() => crud.setEditing({})} />
      {['hero', 'deal'].map((placement) => (
        <section key={placement} className="mb-8">
          <h2 className="mb-3 font-bold">{placement === 'hero' ? 'Carrousel d’accueil' : 'Ventes flash'}</h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.banners.filter((b) => b.placement === placement).map((b) => {
              const expired = b.endsAt && new Date(b.endsAt) < new Date();
              return (
                <div key={b._id} className="card overflow-hidden">
                  <div className="relative">
                    <Img src={b.image} alt="" className="h-36 w-full object-cover" />
                    <div className="absolute left-2 top-2 flex gap-1">
                      {!b.isActive && <span className="badge bg-obsidian text-white">Inactive</span>}
                      {expired && <span className="badge bg-red-600 text-white">Expirée</span>}
                      {b.discountLabel && <span className="badge bg-primary text-white">{b.discountLabel}</span>}
                    </div>
                  </div>
                  <div className="p-4">
                    <h3 className="font-semibold">{b.title}</h3>
                    <p className="line-clamp-2 text-xs text-muted">{b.subtitle}</p>
                    {b.endsAt && <p className="mt-1 text-xs text-muted"><i className="fa-regular fa-clock" /> Jusqu’au {formatDate(b.endsAt)}</p>}
                    <div className="mt-3 flex gap-2">
                      <button className="btn-outline btn-sm" onClick={() => crud.setEditing(b)}>Modifier</button>
                      <button className="btn-ghost btn-sm text-red-600" onClick={() => crud.destroy(b, b.title)}>Supprimer</button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
      <Modal open={Boolean(crud.editing)} onClose={() => crud.setEditing(null)} title={crud.editing?._id ? 'Modifier la bannière' : 'Nouvelle bannière'} wide>
        {crud.editing && <BannerForm initial={crud.editing} onSubmit={crud.save} loading={c.isLoading || u.isLoading} />}
      </Modal>
    </div>
  );
}

/* ---------- Coupons ---------- */

function CouponForm({ initial, onSubmit, loading }) {
  const [f, setF] = useState({ code: '', type: 'percent', value: 10, minAmount: 0, usageLimit: '', isActive: true, ...initial, expiresAt: initial.expiresAt ? new Date(initial.expiresAt).toISOString().slice(0, 10) : '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          code: f.code.toUpperCase(), type: f.type, value: Number(f.value), minAmount: Number(f.minAmount) || 0,
          usageLimit: f.usageLimit ? Number(f.usageLimit) : null, expiresAt: f.expiresAt ? new Date(`${f.expiresAt}T23:59:59`).toISOString() : null, isActive: f.isActive,
        });
      }}
    >
      <Field label="Code"><input className="input uppercase" required minLength={3} value={f.code} onChange={set('code')} /></Field>
      <Field label="Type">
        <select className="input" value={f.type} onChange={set('type')}>
          <option value="percent">Pourcentage</option>
          <option value="fixed">Montant fixe</option>
        </select>
      </Field>
      <Field label={f.type === 'percent' ? 'Valeur (%)' : 'Montant'}><input className="input" type="number" min="0" max={f.type === 'percent' ? 100 : undefined} step="0.01" required value={f.value} onChange={set('value')} /></Field>
      <Field label="Minimum d’achat"><input className="input" type="number" min="0" step="0.01" value={f.minAmount} onChange={set('minAmount')} /></Field>
      <Field label="Limite d’utilisations"><input className="input" type="number" min="1" placeholder="Illimité" value={f.usageLimit ?? ''} onChange={set('usageLimit')} /></Field>
      <Field label="Expire le"><input className="input" type="date" value={f.expiresAt} onChange={set('expiresAt')} /></Field>
      <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5 accent-primary" checked={f.isActive} onChange={set('isActive')} /> Actif</label>
      <LoadingButton className="btn-primary sm:col-span-2" loading={loading} loadingText="Enregistrement…" icon="fa-floppy-disk">Enregistrer</LoadingButton>
    </form>
  );
}

export function AdminCoupons() {
  useDocumentTitle('Codes promo');
  const { data, isLoading } = useCouponsQuery();
  const [create, c] = useCreateCouponMutation();
  const [update, u] = useUpdateCouponMutation();
  const [remove] = useDeleteCouponMutation();
  const crud = useCrud({ create, update, remove, label: 'Code promo' });
  const { money } = useStore();
  if (isLoading) return <PageLoader />;
  return (
    <div>
      <Toolbar title={`${data.coupons.length} code(s) promo`} onAdd={() => crud.setEditing({})} />
      {!data.coupons.length ? (
        <EmptyState icon="fa-ticket" title="Aucun code promo" />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-cloud text-left text-xs uppercase text-muted">
              <tr><th className="px-4 py-3">Code</th><th className="px-4 py-3">Remise</th><th className="px-4 py-3">Minimum</th><th className="px-4 py-3">Utilisations</th><th className="px-4 py-3">Expiration</th><th className="px-4 py-3">Statut</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody className="divide-y divide-cloud">
              {data.coupons.map((cp) => (
                <tr key={cp._id}>
                  <td className="px-4 py-3 font-mono font-semibold">{cp.code}</td>
                  <td className="px-4 py-3">{cp.type === 'percent' ? `${cp.value} %` : money(cp.value)}</td>
                  <td className="px-4 py-3">{cp.minAmount ? money(cp.minAmount) : '—'}</td>
                  <td className="px-4 py-3 tabular-nums">{cp.usedCount}{cp.usageLimit ? ` / ${cp.usageLimit}` : ''}</td>
                  <td className="px-4 py-3 text-muted">{cp.expiresAt ? formatDate(cp.expiresAt) : 'Jamais'}</td>
                  <td className="px-4 py-3">{cp.isActive ? <span className="badge bg-emerald-100 text-emerald-800">Actif</span> : <span className="badge bg-cloud text-muted">Inactif</span>}</td>
                  <td className="px-4 py-3 text-right">
                    <button className="btn-ghost btn-sm" onClick={() => crud.setEditing(cp)} aria-label="Modifier"><i className="fa-solid fa-pen" /></button>
                    <button className="btn-ghost btn-sm text-red-600" onClick={() => crud.destroy(cp, cp.code)} aria-label="Supprimer"><i className="fa-solid fa-trash" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal open={Boolean(crud.editing)} onClose={() => crud.setEditing(null)} title={crud.editing?._id ? 'Modifier le code' : 'Nouveau code promo'}>
        {crud.editing && <CouponForm initial={crud.editing} onSubmit={crud.save} loading={c.isLoading || u.isLoading} />}
      </Modal>
    </div>
  );
}

/* ---------- Customers ---------- */

export function AdminUsers() {
  useDocumentTitle('Clients');
  const { user: me } = useAuth();
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const search = useDebounce(q, 300);
  const { data, isLoading } = useAdminUsersQuery({ q: search, role, page });
  const [update] = useUpdateUserMutation();
  const [remove] = useDeleteUserMutation();
  const { money } = useStore();
  const notify = useToast();

  const run = async (promise, msg) => {
    try {
      const res = await promise.unwrap();
      notify.success(res?.message || msg);
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-cloud p-4 sm:flex-row">
        <input className="input h-11 py-0 sm:max-w-xs" placeholder="Nom ou email…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Rechercher" />
        <select className="input h-11 w-auto py-0" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} aria-label="Rôle">
          <option value="">Tous les rôles</option>
          <option value="customer">Clients</option>
          <option value="admin">Administrateurs</option>
        </select>
        <span className="text-sm text-muted sm:ml-auto sm:self-center">{data?.total ?? 0} compte(s)</span>
      </div>
      {isLoading ? (
        <TableSkeleton cols={6} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-cloud text-left text-xs uppercase text-muted">
              <tr><th className="px-4 py-3">Utilisateur</th><th className="px-4 py-3">Inscription</th><th className="px-4 py-3 text-right">Commandes</th><th className="px-4 py-3 text-right">Dépensé</th><th className="px-4 py-3">Rôle</th><th className="px-4 py-3">Statut</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody className="divide-y divide-cloud">
              {data.users.map((u) => {
                const self = u._id === me._id;
                return (
                  <tr key={u._id} className={u.isActive ? '' : 'opacity-60'}>
                    <td className="px-4 py-3">
                      <p className="font-medium">{u.name} {self && <span className="text-xs text-muted">(vous)</span>}</p>
                      <p className="text-xs text-muted">{u.email}</p>
                    </td>
                    <td className="px-4 py-3 text-muted">{formatDate(u.createdAt)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{u.orders}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{money(u.spent)}</td>
                    <td className="px-4 py-3">
                      <select className="rounded-md border border-cloud bg-white px-2 py-1 text-xs" value={u.role} disabled={self} onChange={(e) => run(update({ id: u._id, role: e.target.value }), 'Rôle mis à jour')} aria-label={`Rôle de ${u.name}`}>
                        <option value="customer">Client</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">{u.isActive ? <span className="badge bg-emerald-100 text-emerald-800">Actif</span> : <span className="badge bg-red-100 text-red-700">Désactivé</span>}</td>
                    <td className="px-4 py-3 text-right">
                      {!self && (
                        <>
                          <button className="btn-ghost btn-sm" onClick={() => run(update({ id: u._id, isActive: !u.isActive }), u.isActive ? 'Compte désactivé' : 'Compte réactivé')}>
                            {u.isActive ? 'Désactiver' : 'Réactiver'}
                          </button>
                          <button className="btn-ghost btn-sm text-red-600" aria-label="Supprimer" onClick={() => window.confirm(`Supprimer ${u.name} ?`) && run(remove(u._id), 'Utilisateur supprimé')}>
                            <i className="fa-solid fa-trash" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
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
