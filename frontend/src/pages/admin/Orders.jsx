import { useEffect, useState } from 'react';
import {
  errorMessage,
  useAdminOrdersQuery,
  useAssignTrackingMutation,
  useBatchOrderStatusMutation,
  useUpdateOrderStatusMutation,
} from '../../app/api';
import { EmptyState, Img, Modal, PageLoader, Pagination, Spinner, StatusBadge } from '../../components/ui';
import { LoadingButton, TableSkeleton } from '../../components/motion';
import { useDebounce, useDocumentTitle, useStore, useToast } from '../../hooks';
import { formatDate, formatDateTime, ORDER_STATUS } from '../../utils/format';

const NEXT = {
  Pending: ['Processing', 'Cancelled'],
  Processing: ['Shipped', 'Cancelled'],
  Shipped: ['Delivered'],
  Delivered: [],
  Cancelled: [],
};
const CARRIERS = ['Colissimo', 'Chronopost', 'DHL', 'UPS', 'FedEx', 'Mondial Relay', 'La Poste'];

function OrderPanel({ order, onClose }) {
  const { money } = useStore();
  const notify = useToast();
  const [updateStatus, { isLoading: updating }] = useUpdateOrderStatusMutation();
  const [assign, { isLoading: assigning }] = useAssignTrackingMutation();
  const [tracking, setTracking] = useState({ carrier: order.carrier || 'Colissimo', trackingNumber: order.trackingNumber || '' });
  const a = order.shippingAddress || {};

  const change = async (status) => {
    if (status === 'Cancelled' && !window.confirm('Annuler cette commande ? Le stock sera réintégré.')) return;
    try {
      await updateStatus({ id: order._id, status }).unwrap();
      notify.success(`Commande passée en « ${ORDER_STATUS[status].label} » — client notifié par email`);
      onClose();
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  return (
    <div className="space-y-5 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={order.orderStatus} />
        <span className={`badge ${order.isPaid ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
          <i className={`fa-solid ${order.isPaid ? 'fa-circle-check' : 'fa-clock'}`} /> {order.isPaid ? `Payée (${order.paymentMethod})` : 'Non payée'}
        </span>
        <span className="text-muted">{formatDateTime(order.createdAt)}</span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl bg-cloud p-4">
          <h3 className="mb-1 font-semibold">Client</h3>
          <p>{order.user?.name}</p>
          <p className="text-muted">{order.user?.email}</p>
        </div>
        <div className="rounded-xl bg-cloud p-4">
          <h3 className="mb-1 font-semibold">Livraison ({order.shippingMethod})</h3>
          <p className="text-muted">
            {a.fullName}, {a.street}, {a.postalCode} {a.city}, {a.country}
            {a.phone && ` · ${a.phone}`}
          </p>
        </div>
      </div>

      <ul className="divide-y divide-cloud rounded-xl border border-cloud">
        {order.orderItems.map((i) => (
          <li key={i.product + (i.variantSku || '')} className="flex items-center gap-3 p-3">
            <Img src={i.image} alt="" className="h-12 w-10 rounded object-cover" />
            <span className="flex-1">
              {i.title} {i.variantName && <span className="text-muted">({i.variantName})</span>}
            </span>
            <span className="text-muted">× {i.quantity}</span>
            <span className="w-20 text-right font-medium">{money(i.price * i.quantity)}</span>
          </li>
        ))}
        <li className="flex justify-between p-3 font-bold">
          <span>Total {order.couponCode && <span className="font-normal text-muted">(code {order.couponCode})</span>}</span>
          <span>{money(order.totalPrice)}</span>
        </li>
      </ul>

      <form
        className="rounded-xl border border-cloud p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await assign({ id: order._id, ...tracking, markShipped: order.orderStatus === 'Processing' }).unwrap();
            notify.success(order.orderStatus === 'Processing' ? 'Suivi assigné, commande expédiée' : 'Suivi mis à jour');
            onClose();
          } catch (err) {
            notify.error(errorMessage(err));
          }
        }}
      >
        <h3 className="mb-3 font-semibold">
          <i className="fa-solid fa-truck-fast mr-2 text-primary" /> Suivi transporteur
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[160px_1fr_auto]">
          <select className="input" value={tracking.carrier} onChange={(e) => setTracking({ ...tracking, carrier: e.target.value })} aria-label="Transporteur">
            {CARRIERS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <input className="input" required minLength={3} placeholder="Numéro de suivi" value={tracking.trackingNumber} onChange={(e) => setTracking({ ...tracking, trackingNumber: e.target.value })} aria-label="Numéro de suivi" />
          <LoadingButton className="btn-dark" loading={assigning} disabled={['Cancelled', 'Pending'].includes(order.orderStatus)} icon={order.orderStatus === 'Processing' ? 'fa-truck-fast' : 'fa-floppy-disk'}>
            {order.orderStatus === 'Processing' ? 'Expédier' : 'Enregistrer'}
          </LoadingButton>
        </div>
      </form>

      {NEXT[order.orderStatus].length > 0 && (
        <div className="flex flex-wrap gap-2">
          {NEXT[order.orderStatus].map((s) => (
            <LoadingButton key={s} className={s === 'Cancelled' ? 'btn-outline text-red-600' : 'btn-primary'} loading={updating} onClick={() => change(s)} icon={ORDER_STATUS[s].icon}>
              Passer en « {ORDER_STATUS[s].label} »
            </LoadingButton>
          ))}
        </div>
      )}

      <div>
        <h3 className="mb-2 font-semibold">Historique</h3>
        <ol className="space-y-1.5 border-l-2 border-primary-100 pl-4">
          {order.statusHistory?.map((h, i) => (
            <li key={i} className="text-xs">
              <b>{ORDER_STATUS[h.status]?.label}</b> · {formatDateTime(h.at)} {h.note && <span className="text-muted">— {h.note}</span>}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

export default function AdminOrders() {
  useDocumentTitle('Commandes');
  const [filters, setFilters] = useState({ status: '', paid: '', q: '', page: 1 });
  const q = useDebounce(filters.q, 300);
  const { data, isLoading, isFetching } = useAdminOrdersQuery({ ...filters, q });
  const [batch, { isLoading: batching }] = useBatchOrderStatusMutation();
  const [selected, setSelected] = useState([]);
  const [batchStatus, setBatchStatus] = useState('Shipped');
  const [openId, setOpenId] = useState(null);
  const { money } = useStore();
  const notify = useToast();
  const orders = data?.orders || [];
  const openOrder = orders.find((o) => o._id === openId);

  useEffect(() => { setSelected([]); }, [filters.status, filters.paid, q, filters.page]);
  const set = (k, v) => setFilters({ ...filters, [k]: v, page: k === 'page' ? v : 1 });
  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const allSelected = orders.length > 0 && selected.length === orders.length;

  const applyBatch = async () => {
    try {
      const res = await batch({ ids: selected, status: batchStatus }).unwrap();
      notify.success(`${res.updated} commande(s) mise(s) à jour`);
      if (res.failed.length) notify.error(`${res.failed.length} ignorée(s) : ${res.failed[0].reason}`);
      setSelected([]);
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  return (
    <div className="space-y-4">
      <div className="card flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <input className="input h-11 py-0 lg:max-w-xs" placeholder="N° de commande, client, suivi…" value={filters.q} onChange={(e) => set('q', e.target.value)} aria-label="Rechercher" />
        <select className="input h-11 w-auto py-0" value={filters.status} onChange={(e) => set('status', e.target.value)} aria-label="Statut">
          <option value="">Tous les statuts</option>
          {Object.entries(ORDER_STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        <select className="input h-11 w-auto py-0" value={filters.paid} onChange={(e) => set('paid', e.target.value)} aria-label="Paiement">
          <option value="">Payées et non payées</option>
          <option value="true">Payées</option>
          <option value="false">Non payées</option>
        </select>
        {isFetching && <Spinner />}
        <span className="text-sm text-muted lg:ml-auto">{data?.total ?? 0} commande(s)</span>
      </div>

      {selected.length > 0 && (
        <div className="sticky top-20 z-20 flex flex-wrap items-center gap-3 rounded-xl bg-obsidian p-3 text-sm text-white shadow-xl animate-slide-up">
          <span className="font-semibold">{selected.length} sélectionnée(s)</span>
          <select className="h-10 rounded-lg bg-white/10 px-3 text-white" value={batchStatus} onChange={(e) => setBatchStatus(e.target.value)} aria-label="Nouveau statut">
            {Object.entries(ORDER_STATUS).map(([k, v]) => (
              <option key={k} value={k} className="text-obsidian">
                {v.label}
              </option>
            ))}
          </select>
          <LoadingButton className="btn-primary h-10" onClick={applyBatch} loading={batching} loadingText={`Mise à jour de ${selected.length} commande(s)…`} icon="fa-layer-group">
            Mettre à jour en lot
          </LoadingButton>
          <button className="ml-auto text-white/70 hover:text-white" onClick={() => setSelected([])}>
            Désélectionner
          </button>
        </div>
      )}

      <div className="card overflow-hidden">
        {isLoading ? (
          <TableSkeleton cols={7} />
        ) : !orders.length ? (
          <div className="p-6">
            <EmptyState icon="fa-receipt" title="Aucune commande" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="bg-cloud text-left text-xs uppercase text-muted">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input type="checkbox" className="h-4 w-4 accent-primary" checked={allSelected} onChange={() => setSelected(allSelected ? [] : orders.map((o) => o._id))} aria-label="Tout sélectionner" />
                  </th>
                  <th className="px-4 py-3">Commande</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Paiement</th>
                  <th className="px-4 py-3">Statut</th>
                  <th className="px-4 py-3">Suivi</th>
                  <th className="px-4 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cloud">
                {orders.map((o) => (
                  <tr key={o._id} className={`cursor-pointer hover:bg-primary-50/40 ${selected.includes(o._id) ? 'bg-primary-50' : ''}`} onClick={() => setOpenId(o._id)}>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" className="h-4 w-4 accent-primary" checked={selected.includes(o._id)} onChange={() => toggle(o._id)} aria-label={`Sélectionner ${o.orderNumber}`} />
                    </td>
                    <td className="px-4 py-3 font-medium">{o.orderNumber}</td>
                    <td className="px-4 py-3">
                      <p>{o.user?.name}</p>
                      <p className="text-xs text-muted">{o.user?.email}</p>
                    </td>
                    <td className="px-4 py-3 text-muted">{formatDate(o.createdAt)}</td>
                    <td className="px-4 py-3">
                      {o.isPaid ? <span className="text-emerald-700"><i className="fa-solid fa-circle-check" /> {o.paymentMethod}</span> : <span className="text-amber-700"><i className="fa-solid fa-clock" /> En attente</span>}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={o.orderStatus} />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{o.trackingNumber ? `${o.carrier} · ${o.trackingNumber}` : '—'}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{money(o.totalPrice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="pb-4">
          <Pagination page={filters.page} pages={data?.pages} onChange={(p) => set('page', p)} />
        </div>
      </div>

      <Modal open={Boolean(openOrder)} onClose={() => setOpenId(null)} title={openOrder ? `Commande ${openOrder.orderNumber}` : ''} wide>
        {openOrder && <OrderPanel key={openOrder._id + openOrder.orderStatus} order={openOrder} onClose={() => setOpenId(null)} />}
      </Modal>
    </div>
  );
}

