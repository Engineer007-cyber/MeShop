import { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { useLocation } from 'react-router-dom';

/* ---------- Progress bars ---------- */

/** Determinate progress bar (0–100). `tone` picks the fill color. */
export function ProgressBar({ value = 0, label, size = 'md', tone = 'primary', showValue = false, className = '' }) {
  const pct = Math.max(0, Math.min(100, value || 0));
  // Start from 0 and move to the value on the next frame, so bars fill in when they appear.
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(pct));
    return () => cancelAnimationFrame(frame);
  }, [pct]);
  const height = { sm: 'h-1.5', md: 'h-2', lg: 'h-3' }[size];
  const fill = { primary: 'bg-primary', success: 'bg-emerald-500', warning: 'bg-amber-500', danger: 'bg-red-500', light: 'bg-primary-light' }[tone];
  return (
    <div className={className}>
      {(label || showValue) && (
        <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
          {label && <span className="text-muted">{label}</span>}
          {showValue && <span className="font-semibold tabular-nums">{Math.round(pct)} %</span>}
        </div>
      )}
      <div
        className={`overflow-hidden rounded-full bg-cloud ${height}`}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        aria-label={typeof label === 'string' ? label : undefined}
      >
        <div className={`h-full rounded-full transition-[width] duration-700 ease-out ${fill}`} style={{ width: `${shown}%` }} />
      </div>
    </div>
  );
}

/** Indeterminate bar for waits of unknown duration (payment confirmation, redirects...). */
export function IndeterminateBar({ className = '', label = 'Chargement' }) {
  return (
    <div className={`relative h-1.5 overflow-hidden rounded-full bg-primary-100 ${className}`} role="progressbar" aria-label={label} aria-busy="true">
      <div className="absolute inset-y-0 rounded-full bg-primary animate-indeterminate" />
    </div>
  );
}

const selectPending = (state) => {
  const { queries, mutations } = state.api;
  let n = 0;
  // Background refetches/polling of data already on screen don't move the bar.
  for (const q of Object.values(queries)) if (q?.status === 'pending' && q.data === undefined) n += 1;
  for (const m of Object.values(mutations)) if (m?.status === 'pending') n += 1;
  return n;
};

/**
 * Thin bar pinned to the top of the viewport: it advances while API requests
 * are pending or a route just changed, then completes and fades out.
 */
export function TopProgress() {
  const pending = useSelector(selectPending);
  const { pathname } = useLocation();
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const [routeBusy, setRouteBusy] = useState(false);
  const busy = pending > 0 || routeBusy;
  const timer = useRef(null);

  useEffect(() => {
    setRouteBusy(true);
    const t = setTimeout(() => setRouteBusy(false), 250);
    return () => clearTimeout(t);
  }, [pathname]);

  useEffect(() => {
    clearInterval(timer.current);
    if (busy) {
      setVisible(true);
      setProgress((p) => (p >= 100 || p === 0 ? 8 : p));
      // Trickle towards 90 % with decreasing steps; never reaches 100 while busy.
      timer.current = setInterval(() => setProgress((p) => (p < 90 ? p + (90 - p) * 0.08 : p)), 200);
    } else if (visible) {
      setProgress(100);
      const t = setTimeout(() => {
        setVisible(false);
        setProgress(0);
      }, 350);
      return () => clearTimeout(t);
    }
    return () => clearInterval(timer.current);
  }, [busy]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[80] h-[3px]" aria-hidden>
      <div
        className={`h-full bg-gradient-to-r from-primary to-primary-light shadow-[0_0_10px_rgba(139,92,246,0.7)] transition-[width,opacity] duration-300 ease-out ${visible ? 'opacity-100' : 'opacity-0'}`}
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}

/* ---------- Loading placeholders ---------- */

export function Skeleton({ className = '', style }) {
  return <div className={`skeleton ${className}`} style={style} aria-hidden />;
}

export function SkeletonText({ lines = 3, className = '' }) {
  return (
    <div className={`space-y-2 ${className}`} aria-hidden>
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="skeleton h-3" style={{ width: `${i === lines - 1 ? 60 : 100 - i * 8}%` }} />
      ))}
    </div>
  );
}

/** Placeholder rows for admin tables while the first page loads. */
export function TableSkeleton({ rows = 6, cols = 5 }) {
  return (
    <div className="divide-y divide-cloud" role="status" aria-label="Chargement">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-4 px-4 py-4">
          <div className="skeleton h-10 w-10 shrink-0 !rounded-lg" />
          {Array.from({ length: cols - 1 }).map((__, c) => (
            <div key={c} className="skeleton h-3 flex-1" style={{ maxWidth: `${[220, 140, 110, 90, 120][c % 5]}px`, animationDelay: `${r * 80}ms` }} />
          ))}
        </div>
      ))}
    </div>
  );
}

/* ---------- Motion ---------- */

/** [ref, visible]: visible turns true the first time the element scrolls into view. */
function useInView() {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return setVisible(true);
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, visible];
}

/** Fades its children up the first time they scroll into view. `delay` in ms allows staggering. */
export function Reveal({ children, delay = 0, as: Tag = 'div', className = '', ...rest }) {
  const [ref, visible] = useInView();
  return (
    <Tag ref={ref} className={`reveal ${visible ? 'is-visible' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }} {...rest}>
      {children}
    </Tag>
  );
}

/**
 * Card that flies in diagonally and settles slightly tilted. `from`: left | right | below.
 * The still outer box is the one observed: a card parked off-screen would never be "seen".
 */
export function ObliqueReveal({ children, from = 'left', tilt = 0, delay = 0, className = '' }) {
  const [ref, visible] = useInView();
  return (
    <div ref={ref} className={className}>
      <div className={`oblique oblique-${from} h-full ${visible ? 'is-visible' : ''}`} style={{ '--tilt': `${tilt}deg`, '--delay': `${delay}ms` }}>
        {children}
      </div>
    </div>
  );
}

// radius, stroke width, visible share of the circle (%), seconds per turn (negative: the other way), opacity
const ARCS = [
  [94, 3, 38, 26, 0.55],
  [78, 7, 24, -18, 0.8],
  [60, 2.5, 55, 34, 0.45],
  [44, 5, 30, -14, 0.65],
];

/** Decorative arcs turning around the same centre. Size, position and colour come from `className`. */
export function Arcs({ className = '' }) {
  return (
    <svg viewBox="0 0 200 200" fill="none" stroke="currentColor" strokeLinecap="round" className={`pointer-events-none absolute ${className}`} aria-hidden>
      {ARCS.map(([r, width, share, turn, opacity]) => (
        <circle
          key={r}
          cx="100"
          cy="100"
          r={r}
          pathLength="100"
          strokeWidth={width}
          strokeDasharray={`${share} ${100 - share}`}
          opacity={opacity}
          className="arc"
          style={{ animationDuration: `${Math.abs(turn)}s`, animationDirection: turn < 0 ? 'reverse' : 'normal' }}
        />
      ))}
    </svg>
  );
}

// Fixed values (no Math.random in render): left %, size px, fall s, delay s, sideways drift px
const FLAKES = [
  [4, 12, 15, -2, 40], [12, 9, 19, -11, -30], [19, 15, 13, -7, 50], [27, 8, 21, -16, 30], [35, 12, 17, -4, -45],
  [43, 10, 20, -13, 35], [51, 14, 14, -9, -35], [59, 8, 22, -1, 45], [66, 12, 16, -12, -50], [74, 10, 18, -6, 30],
  [81, 15, 13, -10, -40], [88, 9, 21, -18, 35], [95, 12, 16, -3, -30], [31, 9, 18, -8, 40],
];

/** Small snowflakes falling over the page, behind the header; never catches clicks. */
export function Snow() {
  return (
    <div className="snow pointer-events-none fixed inset-0 z-30 overflow-hidden text-primary-light" aria-hidden>
      {FLAKES.map(([left, size, fall, delay, drift], i) => (
        <i
          key={left}
          // Phones get every other flake.
          className={`fa-regular fa-snowflake snowflake ${i % 2 ? 'max-md:hidden' : ''}`}
          style={{ left: `${left}%`, fontSize: size, animationDuration: `${fall}s`, animationDelay: `${delay}s`, '--drift': `${drift}px` }}
        />
      ))}
    </div>
  );
}

/** Animates a number from 0 to `value` (dashboard tiles). */
export function CountUp({ value, format = (n) => Math.round(n).toLocaleString('fr-FR'), duration = 900 }) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return setDisplay(value);
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      setDisplay(value * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);
  return <span className="tabular-nums">{format(display)}</span>;
}

/** Button with built-in loading (spinner + disabled) and optional success state. */
export function LoadingButton({ loading = false, success = false, loadingText, successText, icon, children, className = 'btn-primary', disabled, ...rest }) {
  return (
    <button className={`${className} relative`} disabled={disabled || loading} aria-busy={loading} {...rest}>
      {loading ? (
        <i className="fa-solid fa-circle-notch fa-spin" aria-hidden />
      ) : success ? (
        <i className="fa-solid fa-check animate-pop" aria-hidden />
      ) : (
        icon && <i className={`fa-solid ${icon}`} aria-hidden />
      )}
      <span>{loading && loadingText ? loadingText : success && successText ? successText : children}</span>
    </button>
  );
}

export function CountdownUnit({ value, label }) {
  return (
    <div className="flex min-w-12 flex-col items-center rounded-lg bg-white/15 px-2 py-1.5 backdrop-blur">
      {/* Keyed on the value: each digit change plays a short entrance animation. */}
      <span key={value} className="text-lg font-bold tabular-nums animate-slide-up">
        {String(value).padStart(2, '0')}
      </span>
      <span className="text-[10px] uppercase tracking-wide text-white/70">{label}</span>
    </div>
  );
}
