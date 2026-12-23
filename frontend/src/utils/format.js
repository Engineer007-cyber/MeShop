export const formatMoney = (amount, currency = 'XAF') =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).format(Number(amount) || 0);

/** 0.1925 → "19,25 %" */
export const formatPercent = (rate) =>
  new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 2 }).format(rate);

export const formatDate = (date, opts = { day: '2-digit', month: 'short', year: 'numeric' }) =>
  date ? new Date(date).toLocaleDateString('fr-FR', opts) : '—';

export const formatDateTime = (date) =>
  date ? new Date(date).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

export const ORDER_STATUS = {
  Pending: { label: 'En attente', className: 'bg-amber-100 text-amber-800', icon: 'fa-hourglass-half' },
  Processing: { label: 'En préparation', className: 'bg-primary-100 text-primary', icon: 'fa-box-open' },
  Shipped: { label: 'Expédiée', className: 'bg-sky-100 text-sky-800', icon: 'fa-truck-fast' },
  Delivered: { label: 'Livrée', className: 'bg-emerald-100 text-emerald-800', icon: 'fa-circle-check' },
  Cancelled: { label: 'Annulée', className: 'bg-red-100 text-red-700', icon: 'fa-ban' },
};

export const STOCK_STATUS = {
  in_stock: { label: 'En stock', className: 'bg-emerald-100 text-emerald-800' },
  low_stock: { label: 'Stock faible', className: 'bg-amber-100 text-amber-800' },
  out_of_stock: { label: 'Rupture de stock', className: 'bg-red-100 text-red-700' },
};

export const stockStatusOf = (stock, threshold = 5) =>
  stock <= 0 ? 'out_of_stock' : stock <= threshold ? 'low_stock' : 'in_stock';

export const discountPercent = (price, discountPrice) =>
  discountPrice && discountPrice < price ? Math.round((1 - discountPrice / price) * 100) : 0;
