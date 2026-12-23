import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAnalyticsQuery } from '../../app/api';
import { Img, StatusBadge } from '../../components/ui';
import { CountUp, ProgressBar, Skeleton } from '../../components/motion';
import { useDocumentTitle, useStore } from '../../hooks';
import { formatDate } from '../../utils/format';

const PRIMARY = '#6B46C1'; // validated: contrast >= 3:1 on white, chroma OK
const GRID = '#F3F4F6';
const AXIS = '#6B7280';

function DashboardSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Chargement du tableau de bord">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="card space-y-3 p-5">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-3 w-24" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="card p-5 xl:col-span-2">
          <Skeleton className="mb-6 h-5 w-48" />
          <div className="flex h-64 items-end gap-3">
            {[45, 70, 35, 55, 80, 30, 90, 50, 65, 40, 75, 60].map((h, i) => (
              <Skeleton key={i} className="flex-1 !rounded-t-md !rounded-b-none" style={{ height: `${h}%` }} />
            ))}
          </div>
        </div>
        <div className="card space-y-4 p-5">
          <Skeleton className="h-5 w-40" />
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-6 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

function StatTile({ icon, label, value, trend, hint, delay = 0 }) {
  return (
    <div className="card p-5 transition duration-300 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-primary/10 animate-slide-up" style={{ animationDelay: `${delay}ms`, animationFillMode: 'both' }}>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-muted">{label}</span>
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 text-primary">
          <i className={`fa-solid ${icon}`} />
        </span>
      </div>
      <p className="mt-3 text-3xl font-bold tracking-tight tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted">
        {trend !== null && trend !== undefined && (
          <span className={`mr-1 font-semibold ${trend >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
            <i className={`fa-solid ${trend >= 0 ? 'fa-arrow-trend-up' : 'fa-arrow-trend-down'}`} /> {trend >= 0 ? '+' : ''}
            {trend} %
          </span>
        )}
        {hint}
      </p>
    </div>
  );
}

function ChartTooltip({ active, payload, label, format }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-cloud bg-white px-3 py-2 text-sm shadow-lg">
      <p className="text-xs text-muted">{label}</p>
      <p className="font-semibold text-obsidian">{format(payload[0].value)}</p>
    </div>
  );
}

/** Single-series monthly bar chart with hover tooltip and a table view toggle. */
function MonthlyChart({ title, data, dataKey, format, height = 280 }) {
  const [table, setTable] = useState(false);
  return (
    <section className="card p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-bold">{title}</h2>
        <button className="btn-ghost btn-sm" onClick={() => setTable((t) => !t)} aria-pressed={table}>
          <i className={`fa-solid ${table ? 'fa-chart-column' : 'fa-table'}`} /> {table ? 'Graphique' : 'Tableau'}
        </button>
      </div>
      {table ? (
        <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-muted">
              <tr>
                <th className="py-2">Mois</th>
                <th className="py-2 text-right">{title}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cloud">
              {data.map((d) => (
                <tr key={d.month}>
                  <td className="py-2">{d.month}</td>
                  <td className="py-2 text-right tabular-nums">{format(d[dataKey])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ height }} role="img" aria-label={`${title} sur 12 mois`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} barCategoryGap="28%">
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: AXIS, fontSize: 11 }} interval="preserveStartEnd" />
              <YAxis tickLine={false} axisLine={false} tick={{ fill: AXIS, fontSize: 11 }} width={56} tickFormatter={(v) => (v >= 1e6 ? `${Math.round(v / 1e5) / 10}M` : v >= 1000 ? `${Math.round(v / 100) / 10}k` : v)} />
              <Tooltip cursor={{ fill: 'rgba(107,70,193,0.06)' }} content={<ChartTooltip format={format} />} />
              <Bar dataKey={dataKey} fill={PRIMARY} radius={[4, 4, 0, 0]} maxBarSize={36} activeBar={{ fill: '#8B5CF6' }} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

export default function Dashboard() {
  useDocumentTitle('Administration');
  const { data, isLoading } = useAnalyticsQuery(undefined, { pollingInterval: 60000 });
  const { money } = useStore();
  if (isLoading || !data) return <DashboardSkeleton />;
  const { totals } = data;
  const totalStatus = data.statusBreakdown.reduce((s, b) => s + b.count, 0) || 1;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile icon="fa-coins" label="Chiffre d’affaires" value={<CountUp value={totals.revenue} format={money} />} trend={totals.revenueTrend} hint="vs 30 jours précédents" />
        <StatTile icon="fa-receipt" label="Commandes" value={<CountUp value={totals.orders} />} trend={totals.ordersTrend} hint={`${totals.paidOrders} payées`} delay={80} />
        <StatTile icon="fa-user-check" label="Utilisateurs actifs" value={<CountUp value={totals.activeUsers} />} hint="connectés ces 30 derniers jours" delay={160} />
        <StatTile icon="fa-users" label="Clients" value={<CountUp value={totals.customers} />} hint="comptes clients" delay={240} />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <MonthlyChart title="Ventes mensuelles (CA)" data={data.monthlySales} dataKey="revenue" format={money} />
        </div>
        <section className="card p-5">
          <h2 className="mb-4 font-bold">Statut des commandes</h2>
          <ul className="space-y-3">
            {data.statusBreakdown.map((s) => (
              <li key={s.status}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <StatusBadge status={s.status} />
                  <span className="font-semibold tabular-nums">{s.count}</span>
                </div>
                <ProgressBar value={(s.count / totalStatus) * 100} size="sm" />
              </li>
            ))}
          </ul>
          <Link to="/admin/orders" className="link mt-4 inline-block text-sm">
            Gérer les commandes <i className="fa-solid fa-arrow-right text-xs" />
          </Link>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <MonthlyChart title="Commandes payées par mois" data={data.monthlySales} dataKey="orders" format={(v) => `${v} commande${v > 1 ? 's' : ''}`} height={220} />
        </div>
        <section className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-bold">
              <i className="fa-solid fa-triangle-exclamation mr-2 text-amber-500" />
              Alertes stock
            </h2>
            <span className="text-xs text-muted">≤ {data.lowStockThreshold} unités</span>
          </div>
          {data.lowStock.length === 0 ? (
            <p className="text-sm text-muted">
              <i className="fa-solid fa-circle-check mr-1 text-emerald-600" /> Aucun produit en stock faible.
            </p>
          ) : (
            <ul className="divide-y divide-cloud">
              {data.lowStock.map((p) => (
                <li key={p._id} className="flex items-center gap-3 py-2.5">
                  <Img src={p.images?.[0]} alt="" className="h-10 w-10 rounded-lg object-cover" />
                  <Link to={`/admin/products/${p._id}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:text-primary">
                    {p.title}
                  </Link>
                  <span className={`badge ${p.stockSKU === 0 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>
                    <i className={`fa-solid ${p.stockSKU === 0 ? 'fa-ban' : 'fa-triangle-exclamation'}`} />
                    {p.stockSKU === 0 ? 'Rupture' : `${p.stockSKU} restant(s)`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="card overflow-hidden xl:col-span-2">
          <div className="flex items-center justify-between p-5 pb-3">
            <h2 className="font-bold">Commandes récentes</h2>
            <Link to="/admin/orders" className="link text-sm">
              Tout voir
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-cloud text-left text-xs uppercase text-muted">
                <tr>
                  <th className="px-5 py-2.5">Commande</th>
                  <th className="px-5 py-2.5">Client</th>
                  <th className="px-5 py-2.5">Date</th>
                  <th className="px-5 py-2.5">Statut</th>
                  <th className="px-5 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cloud">
                {data.recentOrders.map((o) => (
                  <tr key={o._id} className="hover:bg-primary-50/50">
                    <td className="px-5 py-3 font-medium">{o.orderNumber}</td>
                    <td className="px-5 py-3">{o.user?.name}</td>
                    <td className="px-5 py-3 text-muted">{formatDate(o.createdAt)}</td>
                    <td className="px-5 py-3">
                      <StatusBadge status={o.orderStatus} />
                    </td>
                    <td className="px-5 py-3 text-right font-semibold tabular-nums">{money(o.totalPrice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="card p-5">
          <h2 className="mb-4 font-bold">Meilleures ventes</h2>
          <ol className="space-y-3">
            {data.topProducts.map((p, i) => (
              <li key={p._id} className="flex items-center gap-3">
                <span className="w-5 text-sm font-bold text-muted">{i + 1}</span>
                <Img src={p.images?.[0]} alt="" className="h-10 w-10 rounded-lg object-cover" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.title}</span>
                <span className="text-sm text-muted tabular-nums">{p.sold} vendus</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
