import { useState } from 'react';
import { Link, NavLink, Outlet, Route, Routes, useParams } from 'react-router-dom';
import {
  errorMessage,
  useAddAddressMutation,
  useCancelOrderMutation,
  useChangePasswordMutation,
  useDeleteAddressMutation,
  useMyOrdersQuery,
  useOrderQuery,
  useUpdateAddressMutation,
  useUpdateProfileMutation,
} from '../app/api';
import AddressForm from '../components/AddressForm';
import { EmptyState, Field, Img, Modal, PageLoader, Pagination, StatusBadge } from '../components/ui';
import { LoadingButton, Skeleton } from '../components/motion';
import { useAuth, useDocumentTitle, useLogout, useStore, useToast } from '../hooks';
import { formatDate, formatDateTime, ORDER_STATUS } from '../utils/format';

const TABS = [
  { to: '/account', label: 'Profil', icon: 'fa-user', end: true },
  { to: '/account/orders', label: 'Commandes', icon: 'fa-box' },
  { to: '/account/addresses', label: 'Adresses', icon: 'fa-location-dot' },
  { to: '/account/security', label: 'Sécurité', icon: 'fa-lock' },
];

export function AccountLayout() {
  const { user } = useAuth();
  const logout = useLogout();
  return (
    <div className="container-page py-6 lg:py-10">
      <div className="mb-6 flex items-center gap-4">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-xl font-bold text-white">{user.name[0]?.toUpperCase()}</span>
        <div>
          <h1 className="text-2xl font-bold">Bonjour {user.name.split(' ')[0]} !</h1>
          <p className="text-sm text-muted">{user.email}</p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_1fr]">
        <nav className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0" aria-label="Mon compte">
          {TABS.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              className={({ isActive }) => `flex min-h-11 shrink-0 items-center gap-3 rounded-lg px-4 text-sm font-medium transition ${isActive ? 'bg-primary text-white' : 'bg-cloud hover:bg-primary-50 lg:bg-transparent'}`}
            >
              <i className={`fa-solid ${t.icon} w-4`} /> {t.label}
            </NavLink>
          ))}
          <button onClick={logout} className="flex min-h-11 shrink-0 items-center gap-3 rounded-lg px-4 text-sm font-medium text-red-600 hover:bg-red-50">
            <i className="fa-solid fa-arrow-right-from-bracket w-4" /> Déconnexion
          </button>
        </nav>
        <div className="min-w-0">
          <Outlet />
        </div>
      </div>
    </div>
  );
}

export function Profile() {
  useDocumentTitle('Mon profil');
  const { user } = useAuth();
  const [form, setForm] = useState({ name: user.name, phone: user.phone || '' });
  const [update, { isLoading }] = useUpdateProfileMutation();
  const notify = useToast();
  return (
    <div className="card p-5 sm:p-6">
      <h2 className="mb-5 text-lg font-bold">Informations personnelles</h2>
      <form
        className="grid max-w-xl gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await update(form).unwrap();
            notify.success('Profil mis à jour');
          } catch (err) {
            notify.error(errorMessage(err));
          }
        }}
      >
        <Field label="Nom complet">
          <input className="input" required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <Field label="Email" hint="L’email ne peut pas être modifié.">
          <input className="input" value={user.email} disabled />
        </Field>
        <Field label="Téléphone">
          <input className="input" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </Field>
        <LoadingButton className="btn-primary w-fit" loading={isLoading} loadingText="Enregistrement…" icon="fa-floppy-disk">
          Enregistrer
        </LoadingButton>
      </form>
    </div>
  );
}

export function Addresses() {
  useDocumentTitle('Mes adresses');
  const { user } = useAuth();
  const [editing, setEditing] = useState(null); // null | 'new' | address
  const [add, { isLoading: adding }] = useAddAddressMutation();
  const [update, { isLoading: updating }] = useUpdateAddressMutation();
  const [remove] = useDeleteAddressMutation();
  const notify = useToast();

  const save = async (form) => {
    try {
      if (editing === 'new') await add(form).unwrap();
      else await update({ id: editing._id, ...form }).unwrap();
      notify.success('Adresse enregistrée');
      setEditing(null);
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold">Mes adresses</h2>
        <button className="btn-primary" onClick={() => setEditing('new')}>
          <i className="fa-solid fa-plus" /> Ajouter
        </button>
      </div>
      {!user.addresses?.length ? (
        <EmptyState icon="fa-location-dot" title="Aucune adresse enregistrée">
          Ajoutez une adresse pour passer commande plus rapidement.
        </EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {user.addresses.map((a) => (
            <div key={a._id} className={`card p-5 ${a.isDefault ? 'ring-2 ring-primary-100' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold">{a.fullName || user.name}</p>
                {a.isDefault && <span className="badge bg-primary-100 text-primary">Par défaut</span>}
              </div>
              <p className="mt-2 text-sm text-muted">
                {a.street}
                <br />
                {a.postalCode} {a.city} {a.state && `, ${a.state}`}
                <br />
                {a.country}
                {a.phone && <><br />{a.phone}</>}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button className="btn-outline btn-sm" onClick={() => setEditing(a)}>
                  Modifier
                </button>
                {!a.isDefault && (
                  <button className="btn-ghost btn-sm" onClick={() => update({ id: a._id, ...stripId(a), isDefault: true })}>
                    Définir par défaut
                  </button>
                )}
                <button className="btn-ghost btn-sm text-red-600" onClick={() => window.confirm('Supprimer cette adresse ?') && remove(a._id)}>
                  Supprimer
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing === 'new' ? 'Nouvelle adresse' : 'Modifier l’adresse'} wide>
        {editing && <AddressForm initial={editing === 'new' ? { fullName: user.name } : editing} onSubmit={(f) => save(stripId(f))} loading={adding || updating} onCancel={() => setEditing(null)} />}
      </Modal>
    </div>
  );
}

const stripId = ({ _id, ...rest }) => ({
  fullName: rest.fullName || undefined,
  phone: rest.phone || undefined,
  street: rest.street,
  city: rest.city,
  state: rest.state || undefined,
  postalCode: rest.postalCode,
  country: rest.country,
  ...(rest.isDefault !== undefined && { isDefault: rest.isDefault }),
});

export function Security() {
  useDocumentTitle('Sécurité');
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [change, { isLoading }] = useChangePasswordMutation();
  const notify = useToast();
  return (
    <div className="card p-5 sm:p-6">
      <h2 className="mb-5 text-lg font-bold">Changer mon mot de passe</h2>
      <form
        className="grid max-w-xl gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await change(form).unwrap();
            notify.success('Mot de passe modifié');
            setForm({ currentPassword: '', newPassword: '' });
          } catch (err) {
            notify.error(errorMessage(err));
          }
        }}
      >
        <Field label="Mot de passe actuel" hint="Laissez vide si vous vous êtes inscrit(e) avec Google.">
          <input type="password" className="input" autoComplete="current-password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} />
        </Field>
        <Field label="Nouveau mot de passe" hint="8 caractères minimum, avec au moins une lettre et un chiffre.">
          <input type="password" className="input" required minLength={8} autoComplete="new-password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} />
        </Field>
        <LoadingButton className="btn-primary w-fit" loading={isLoading} loadingText="Mise à jour…" icon="fa-key">
          Mettre à jour
        </LoadingButton>
      </form>
    </div>
  );
}

export function MyOrders() {
  useDocumentTitle('Mes commandes');
  const [status, setStatus] = useState('active');
  const [page, setPage] = useState(1);
  // currentData is undefined while a new tab/page loads, so the skeleton shows instead of stale orders.
  const { currentData: data } = useMyOrdersQuery({ status, page });
  const isLoading = !data;
  const { money } = useStore();
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Mes commandes</h2>
        <div className="flex rounded-lg bg-cloud p-1 text-sm">
          {[
            ['active', 'En cours'],
            ['past', 'Passées'],
            ['', 'Toutes'],
          ].map(([v, l]) => (
            <button key={v} onClick={() => { setStatus(v); setPage(1); }} className={`rounded-md px-4 py-2 font-medium ${status === v ? 'bg-white text-primary shadow-sm' : 'text-muted'}`}>
              {l}
            </button>
          ))}
        </div>
      </div>
      {isLoading ? (
        <div className="space-y-3" role="status" aria-label="Chargement des commandes">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="card flex items-center gap-4 p-4">
              <Skeleton className="h-14 w-14 !rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-28" />
              </div>
              <Skeleton className="h-6 w-24 !rounded-full" />
            </div>
          ))}
        </div>
      ) : !data?.orders.length ? (
        <EmptyState icon="fa-box" title="Aucune commande" action={<Link to="/shop" className="btn-primary">Commencer mes achats</Link>} />
      ) : (
        <div className="space-y-3">
          {data.orders.map((o, idx) => (
            <Link
              key={o._id}
              to={`/orders/${o._id}`}
              className="card flex flex-col gap-4 p-4 transition duration-300 hover:-translate-y-0.5 hover:border-primary-light hover:shadow-lg hover:shadow-primary/10 sm:flex-row sm:items-center animate-slide-up"
              style={{ animationDelay: `${idx * 60}ms`, animationFillMode: 'both' }}
            >
              <div className="flex -space-x-3">
                {o.orderItems.slice(0, 3).map((i) => (
                  <Img key={i.product + (i.variantSku || '')} src={i.image} alt="" className="h-14 w-14 rounded-lg border-2 border-white object-cover" />
                ))}
              </div>
              <div className="flex-1">
                <p className="font-semibold">{o.orderNumber}</p>
                <p className="text-sm text-muted">
                  {formatDate(o.createdAt)} · {o.orderItems.reduce((s, i) => s + i.quantity, 0)} article(s)
                </p>
              </div>
              <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end sm:gap-1">
                <StatusBadge status={o.orderStatus} />
                <span className="font-bold">{money(o.totalPrice)}</span>
              </div>
            </Link>
          ))}
          <Pagination page={page} pages={data.pages} onChange={setPage} />
        </div>
      )}
    </div>
  );
}

const STEPS = ['Pending', 'Processing', 'Shipped', 'Delivered'];

function Timeline({ order }) {
  if (order.orderStatus === 'Cancelled') {
    return (
      <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
        <i className="fa-solid fa-ban mr-2" /> Commande annulée
        {order.statusHistory?.at(-1)?.note && ` — ${order.statusHistory.at(-1).note}`}
      </div>
    );
  }
  const current = STEPS.indexOf(order.orderStatus);
  const at = (s) => order.statusHistory?.filter((h) => h.status === s).at(-1)?.at;
  const STEP_MS = 260;
  // Connector segment that fills from left to right, one after the other.
  const Segment = ({ filled, hidden, order: n }) => (
    <span className={`relative h-1 flex-1 overflow-hidden bg-cloud ${hidden ? 'invisible' : ''}`}>
      {filled && (
        <span className="absolute inset-0 origin-left bg-primary animate-fill" style={{ animationDuration: `${STEP_MS}ms`, animationDelay: `${n * STEP_MS}ms`, animationFillMode: 'both' }} />
      )}
    </span>
  );
  return (
    <ol className="grid grid-cols-4 gap-2" aria-label={`Progression : ${ORDER_STATUS[order.orderStatus].label}`}>
      {STEPS.map((s, i) => (
        <li key={s} className="flex flex-col items-center text-center">
          <div className="flex w-full items-center">
            <Segment hidden={i === 0} filled={i <= current} order={i * 2 - 1} />
            <span
              className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${i <= current ? 'bg-primary text-white animate-pop' : 'bg-cloud text-muted'}`}
              style={i <= current ? { animationDelay: `${i * 2 * STEP_MS}ms`, animationFillMode: 'both' } : undefined}
            >
              {i === current && current < STEPS.length - 1 && <span className="absolute inset-0 rounded-full bg-primary/40 animate-ping" />}
              <i className={`fa-solid ${ORDER_STATUS[s].icon} relative text-sm`} />
            </span>
            <Segment hidden={i === STEPS.length - 1} filled={i < current} order={i * 2} />
          </div>
          <span className={`mt-2 text-xs font-semibold sm:text-sm ${i <= current ? 'text-obsidian' : 'text-muted'}`}>{ORDER_STATUS[s].label}</span>
          {at(s) && <span className="hidden text-xs text-muted sm:block">{formatDate(at(s), { day: '2-digit', month: 'short' })}</span>}
        </li>
      ))}
    </ol>
  );
}

export function OrderDetail() {
  const { id } = useParams();
  const { data, isLoading, error } = useOrderQuery(id);
  const [cancel, { isLoading: cancelling }] = useCancelOrderMutation();
  const { money } = useStore();
  const notify = useToast();
  const order = data?.order;
  useDocumentTitle(order ? `Commande ${order.orderNumber}` : 'Commande');

  if (isLoading) return <PageLoader />;
  if (error || !order) {
    return (
      <div className="container-page py-16">
        <EmptyState icon="fa-box" title="Commande introuvable" action={<Link to="/account/orders" className="btn-primary">Mes commandes</Link>} />
      </div>
    );
  }
  const a = order.shippingAddress || {};

  return (
    <div className="container-page max-w-5xl py-6 lg:py-10">
      <Link to="/account/orders" className="link text-sm">
        <i className="fa-solid fa-arrow-left" /> Mes commandes
      </Link>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Commande {order.orderNumber}</h1>
          <p className="text-sm text-muted">Passée le {formatDateTime(order.createdAt)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {data.hasInvoice && (
            <a href={`/api/orders/${order._id}/invoice`} className="btn-outline">
              <i className="fa-solid fa-file-invoice" /> Facture PDF
            </a>
          )}
          {order.orderStatus === 'Pending' && !order.isPaid && (
            <Link to={`/checkout/cancel?order=${order._id}`} className="btn-primary">
              Payer
            </Link>
          )}
          {['Pending', 'Processing'].includes(order.orderStatus) && (
            <button
              className="btn-ghost text-red-600"
              disabled={cancelling}
              onClick={async () => {
                if (!window.confirm('Annuler cette commande ?')) return;
                try {
                  await cancel(order._id).unwrap();
                  notify.success('Commande annulée');
                } catch (err) {
                  notify.error(errorMessage(err));
                }
              }}
            >
              Annuler
            </button>
          )}
        </div>
      </div>

      <div className="card mt-6 p-5">
        <Timeline order={order} />
        {order.trackingNumber && (
          <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl bg-cloud p-4 text-sm">
            <i className="fa-solid fa-truck-fast text-primary" />
            <span>
              Transporteur : <b>{order.carrier}</b>
            </span>
            <span>
              N° de suivi : <b className="font-mono">{order.trackingNumber}</b>
            </span>
          </div>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="card divide-y divide-cloud">
          {order.orderItems.map((i) => (
            <div key={i.product + (i.variantSku || '')} className="flex items-center gap-4 p-4">
              <Img src={i.image} alt="" className="h-20 w-16 rounded-lg object-cover" />
              <div className="min-w-0 flex-1">
                <Link to={`/product/${i.slug}`} className="font-medium hover:text-primary">
                  {i.title}
                </Link>
                <p className="text-sm text-muted">
                  {i.variantName && `${i.variantName} · `}
                  {i.quantity} × {money(i.price)}
                </p>
              </div>
              <span className="font-semibold">{money(i.price * i.quantity)}</span>
            </div>
          ))}
        </div>
        <div className="space-y-4">
          <div className="card space-y-2 p-5 text-sm">
            <div className="flex justify-between"><span className="text-muted">Sous-total</span><span>{money(order.itemsPrice)}</span></div>
            {order.discountPrice > 0 && <div className="flex justify-between text-emerald-700"><span>Remise {order.couponCode}</span><span>−{money(order.discountPrice)}</span></div>}
            <div className="flex justify-between"><span className="text-muted">Livraison</span><span>{order.shippingPrice ? money(order.shippingPrice) : 'Offerte'}</span></div>
            <div className="flex justify-between"><span className="text-muted">dont TVA</span><span>{money(order.taxPrice)}</span></div>
            <div className="flex justify-between border-t border-cloud pt-2 text-base font-bold"><span>Total</span><span>{money(order.totalPrice)}</span></div>
            <p className="pt-2 text-xs text-muted">
              {order.isPaid ? `Payée le ${formatDateTime(order.paidAt)} via ${order.paymentMethod}` : 'En attente de paiement'}
            </p>
          </div>
          <div className="card p-5 text-sm">
            <h3 className="mb-2 font-bold">Livraison</h3>
            <p className="text-muted">
              {a.fullName}
              <br />
              {a.street}
              <br />
              {a.postalCode} {a.city}
              <br />
              {a.country}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AccountRouter() {
  return (
    <Routes>
      <Route element={<AccountLayout />}>
        <Route index element={<Profile />} />
        <Route path="orders" element={<MyOrders />} />
        <Route path="addresses" element={<Addresses />} />
        <Route path="security" element={<Security />} />
      </Route>
    </Routes>
  );
}
