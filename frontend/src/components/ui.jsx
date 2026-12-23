import { useEffect, useState } from 'react';
import logoUrl from '@images/logo_meshop_transparent.webp';
import menuLogoUrl from '@images/logo_meshop_menu.webp';
import loadingLogoUrl from '@images/logo_chargement_meshop_transparent.webp';
import { Reveal } from './motion';
import { Link } from 'react-router-dom';
import { useStore } from '../hooks';
import { discountPercent, ORDER_STATUS, STOCK_STATUS } from '../utils/format';

/** White wordmark, for dark backgrounds. Without tagline: smaller file whose fine stripes stay smooth at menu size. */
export function LogoImage({ className = 'h-7', tagline = false }) {
  return (
    <img
      src={tagline ? logoUrl : menuLogoUrl}
      alt="MeShop"
      width={tagline ? 508 : 279}
      height={tagline ? 136 : 56}
      className={`w-auto ${className}`}
    />
  );
}

/** Loading logo: the ring of dots spins around the still wordmark (same image, two masks). */
export function LoadingLogo({ className = 'h-44 w-44' }) {
  return (
    <span className={`relative block shrink-0 overflow-hidden rounded-full bg-obsidian ${className}`} aria-hidden>
      <img src={loadingLogoUrl} alt="" className="loading-ring absolute inset-0 h-full w-full" />
      <img src={loadingLogoUrl} alt="" className="loading-wordmark absolute inset-0 h-full w-full" />
    </span>
  );
}

export function Spinner({ className = '' }) {
  return <i className={`fa-solid fa-circle-notch fa-spin text-primary ${className}`} aria-label="Chargement" />;
}

export function PageLoader({ label = 'Chargement…' }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 animate-fade-in" role="status">
      <LoadingLogo />
      <span className="text-sm text-muted">{label}</span>
    </div>
  );
}

/**
 * SRS §3.2 media optimization: lazy-loaded, async-decoded images. A shimmer
 * placeholder is shown until the image has loaded, then it fades in.
 */
export function Img({ src, alt = '', className = '', eager = false, onLoad, ...rest }) {
  const [loaded, setLoaded] = useState(false);
  if (!src) {
    return (
      <div className={`flex items-center justify-center bg-cloud text-muted ${className}`} aria-hidden>
        <i className="fa-regular fa-image text-2xl" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={eager ? 'high' : 'auto'}
      onLoad={(e) => {
        setLoaded(true);
        onLoad?.(e);
      }}
      ref={(el) => el?.complete && el.naturalWidth > 0 && !loaded && setLoaded(true)}
      className={`${loaded ? 'animate-fade-in' : 'skeleton'} ${className}`}
      {...rest}
    />
  );
}

export function Stars({ value = 0, count, size = 'text-sm' }) {
  return (
    <span className={`inline-flex items-center gap-1 ${size}`} aria-label={`Note ${value} sur 5`}>
      <span className="flex text-amber-400">
        {[1, 2, 3, 4, 5].map((i) => (
          <i
            key={i}
            className={value >= i ? 'fa-solid fa-star' : value >= i - 0.5 ? 'fa-solid fa-star-half-stroke' : 'fa-regular fa-star'}
          />
        ))}
      </span>
      {count !== undefined && <span className="text-xs text-muted">({count})</span>}
    </span>
  );
}

export function Price({ price, discountPrice, className = '', size = 'text-lg' }) {
  const { money } = useStore();
  const pct = discountPercent(price, discountPrice);
  return (
    <span className={`inline-flex flex-wrap items-baseline gap-2 ${className}`}>
      <span className={`font-bold ${pct ? 'text-primary' : 'text-obsidian'} ${size}`}>{money(pct ? discountPrice : price)}</span>
      {pct > 0 && <span className="text-sm text-muted line-through">{money(price)}</span>}
    </span>
  );
}

export function StockBadge({ status }) {
  const s = STOCK_STATUS[status] || STOCK_STATUS.in_stock;
  return <span className={`badge ${s.className}`}>{s.label}</span>;
}

export function StatusBadge({ status }) {
  const s = ORDER_STATUS[status] || ORDER_STATUS.Pending;
  return (
    <span className={`badge ${s.className}`}>
      <i className={`fa-solid ${s.icon}`} /> {s.label}
    </span>
  );
}

export function Pagination({ page, pages, onChange }) {
  if (!pages || pages <= 1) return null;
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);
  return (
    <nav className="mt-8 flex items-center justify-center gap-1" aria-label="Pagination">
      <button className="btn-ghost btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Page précédente">
        <i className="fa-solid fa-chevron-left" />
      </button>
      {nums.map((n, i) => (
        <span key={n} className="flex items-center">
          {i > 0 && n - nums[i - 1] > 1 && <span className="px-1 text-muted">…</span>}
          <button
            onClick={() => onChange(n)}
            className={`h-9 min-w-9 rounded-lg px-3 text-sm font-semibold ${n === page ? 'bg-primary text-white' : 'hover:bg-cloud'}`}
            aria-current={n === page ? 'page' : undefined}
          >
            {n}
          </button>
        </span>
      ))}
      <button className="btn-ghost btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Page suivante">
        <i className="fa-solid fa-chevron-right" />
      </button>
    </nav>
  );
}

export function EmptyState({ icon = 'fa-box-open', title, children, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-cloud px-6 py-14 text-center">
      <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary-50 text-2xl text-primary">
        <i className={`fa-solid ${icon}`} />
      </span>
      <h3 className="text-lg font-semibold">{title}</h3>
      {children && <p className="mt-1 max-w-md text-sm text-muted">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide = false }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-0 animate-fade-in sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className={`max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl animate-slide-up sm:rounded-2xl sm:p-6 ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button className="btn-ghost h-9 w-9 !p-0" onClick={onClose} aria-label="Fermer">
            <i className="fa-solid fa-xmark text-lg" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function QuantityInput({ value, onChange, max = 99, min = 1, disabled, className = 'h-11' }) {
  return (
    <div className={`inline-flex shrink-0 items-center rounded-lg border border-cloud bg-white ${className}`}>
      <button
        type="button"
        className="h-full w-10 text-muted hover:text-primary disabled:opacity-40"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={disabled || value <= min}
        aria-label="Diminuer la quantité"
      >
        <i className="fa-solid fa-minus text-xs" />
      </button>
      <span className="w-8 text-center text-sm font-semibold" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        className="h-full w-10 text-muted hover:text-primary disabled:opacity-40"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={disabled || value >= max}
        aria-label="Augmenter la quantité"
      >
        <i className="fa-solid fa-plus text-xs" />
      </button>
    </div>
  );
}

export function Field({ label, error, children, hint }) {
  return (
    <label className="block">
      {label && <span className="label">{label}</span>}
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      {error && <span className="mt-1 block text-xs font-medium text-red-600">{error}</span>}
    </label>
  );
}

export function Breadcrumbs({ items }) {
  return (
    <nav className="mb-4 flex items-center gap-2 text-sm text-muted" aria-label="Fil d’Ariane">
      {items.map((item, i) => (
        <span key={item.label} className={`flex items-center gap-2 ${i === items.length - 1 ? 'min-w-0' : 'shrink-0'}`}>
          {i > 0 && <i className="fa-solid fa-chevron-right text-[10px]" />}
          {item.to ? (
            <Link to={item.to} className="hover:text-primary">
              {item.label}
            </Link>
          ) : (
            <span className="truncate text-obsidian" aria-current="page">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function SectionHeader({ title, icon, subtitle, to, linkLabel = 'Tout voir' }) {
  return (
    <Reveal className="mb-6 flex items-end justify-between gap-4">
      <div>
        <h2 className="section-title flex items-center gap-2">
          {title}
          {icon && <i className={`fa-solid ${icon} text-primary-light`} aria-hidden />}
        </h2>
        <span className="mt-2 block h-1 w-14 rounded-full bg-gradient-to-r from-primary to-primary-light" aria-hidden />
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {to && (
        <Link to={to} className="link shrink-0 text-sm">
          {linkLabel} <i className="fa-solid fa-arrow-right text-xs" />
        </Link>
      )}
    </Reveal>
  );
}
