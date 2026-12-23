import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useBannersQuery, useCategoriesQuery, useProductsQuery, useTestimonialsQuery } from '../app/api';
import ProductCard, { ProductCardSkeleton } from '../components/ProductCard';
import { Img, Stars } from '../components/ui';
import { Arcs, ObliqueReveal, Reveal, Skeleton, Snow } from '../components/motion';
import { useAuth, useCountdown, useDocumentTitle, useStore } from '../hooks';

const AUTOPLAY_MS = 6000;
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Where the subject of each hero photo is. Phones crop to it; on desktop, photos whose subject is
 * on the left are mirrored so it is not hidden behind the text. Other photos are simply centred.
 */
const HERO_FRAMING = {
  'hero-soiree': 'object-[2%_center] lg:object-center lg:-scale-x-100',
  'hero-beaute': 'object-[18%_center] lg:object-center lg:-scale-x-100',
  'hero-shopping': 'object-center lg:object-[70%_center]',
};
const heroFraming = (src = '') => HERO_FRAMING[src.split('/').pop().replace(/\.\w+$/, '')] || 'object-center';

function HeroCarousel() {
  const { data, isLoading } = useBannersQuery({ placement: 'hero' });
  const slides = data?.banners || [];
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef(null);
  // Autoplay is driven by the end of the dot's progress animation (so hover-pause pauses both);
  // it is disabled entirely when the user asked the OS to reduce motion.
  const autoplay = slides.length > 1 && !reducedMotion();

  if (isLoading) {
    return (
      <div className="relative h-[520px] overflow-hidden bg-obsidian lg:h-[600px]" role="status" aria-label="Chargement">
        <div className="container-page flex h-full flex-col justify-center gap-5">
          <Skeleton className="h-6 w-40 !bg-white/10" />
          <Skeleton className="h-14 w-full max-w-xl !bg-white/10" />
          <Skeleton className="h-14 w-3/4 max-w-md !bg-white/10" />
          <Skeleton className="h-12 w-56 !bg-white/10" />
        </div>
      </div>
    );
  }
  if (!slides.length) return null;

  const go = (i) => setIndex((i + slides.length) % slides.length);

  return (
    <section
      className="relative h-[520px] overflow-hidden bg-obsidian lg:h-[600px]"
      aria-roledescription="carrousel"
      aria-label="Collections à la une"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - (touchX.current ?? 0);
        if (Math.abs(dx) > 50) go(index + (dx < 0 ? 1 : -1));
      }}
    >
      {slides.map((s, i) => (
        <div
          key={s._id}
          className={`absolute inset-0 transition-opacity duration-700 ${i === index ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
          aria-hidden={i !== index}
        >
          {/* Slow zoom ("Ken Burns") on the active slide; restarts each time it becomes active. */}
          <div className={`absolute inset-0 ${i === index ? 'animate-ken-burns' : ''}`}>
            <Img src={s.image} alt="" eager={i === 0} className={`absolute inset-0 h-full w-full object-cover ${heroFraming(s.image)}`} />
          </div>
          {/* Phones: photo on top, text on the dark bottom. Desktop: text on the dark left side. */}
          <div className="absolute inset-0 bg-gradient-to-t from-obsidian from-25% via-obsidian/75 via-50% to-transparent to-80% lg:bg-gradient-to-r lg:from-obsidian lg:from-0% lg:via-obsidian/60 lg:to-obsidian/10 lg:to-100%" />
          <div className="container-page relative flex h-full items-end pb-14 lg:items-center lg:pb-0">
            <div className={`max-w-xl text-white ${i === index ? 'animate-slide-up' : ''}`}>
              <span className="badge mb-3 bg-primary text-white lg:mb-4 lg:bg-primary-light/20 lg:text-primary-light">
                <i className="fa-solid fa-wand-magic-sparkles" /> Nouvelle collection
              </span>
              <h1 className="text-3xl font-extrabold leading-tight sm:text-5xl lg:text-6xl">{s.title}</h1>
              {s.subtitle && <p className="mt-2 text-sm text-white/80 sm:mt-4 sm:text-lg">{s.subtitle}</p>}
              <div className="mt-5 flex flex-wrap gap-2 sm:mt-8 sm:gap-3">
                <Link to={s.ctaLink || '/shop'} className="btn-primary min-h-12 !px-3.5 !text-[13px] sm:!px-6 sm:!text-base" tabIndex={i === index ? 0 : -1}>
                  {s.ctaText || 'Acheter maintenant'} <i className="fa-solid fa-arrow-right" />
                </Link>
                <Link to="/shop" className="btn min-h-12 !px-3.5 !text-[13px] sm:!px-6 sm:!text-base border border-white/30 text-white hover:bg-white hover:text-obsidian" tabIndex={i === index ? 0 : -1}>
                  <span className="sm:hidden">La boutique</span>
                  <span className="hidden sm:inline">Explorer la boutique</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      ))}
      {slides.length > 1 && (
        <>
          {/* Arrows sit bottom-right, clear of the slide title at every width. */}
          <div className="container-page pointer-events-none absolute inset-x-0 bottom-6 z-10 flex justify-end gap-3 *:pointer-events-auto">
            <button onClick={() => go(index - 1)} className="hidden h-12 w-12 items-center justify-center rounded-full bg-obsidian/60 text-white backdrop-blur hover:bg-primary lg:flex" aria-label="Diapositive précédente">
              <i className="fa-solid fa-chevron-left" />
            </button>
            <button onClick={() => go(index + 1)} className="hidden h-12 w-12 items-center justify-center rounded-full bg-obsidian/60 text-white backdrop-blur hover:bg-primary lg:flex" aria-label="Diapositive suivante">
              <i className="fa-solid fa-chevron-right" />
            </button>
          </div>
          <div className="absolute inset-x-0 bottom-6 flex justify-center gap-2">
            {/* The active dot doubles as a progress bar for the autoplay delay. */}
            {slides.map((s, i) => (
              <button
                key={s._id}
                onClick={() => go(i)}
                className={`h-2 overflow-hidden rounded-full transition-all duration-300 ${i === index ? 'w-12 bg-white/30' : 'w-2 bg-white/50 hover:bg-white'}`}
                aria-label={`Aller à la diapositive ${i + 1}`}
                aria-current={i === index}
              >
                {i === index && autoplay && (
                  <span
                    key={index}
                    className="block h-full origin-left rounded-full bg-primary-light animate-fill"
                    style={{ animationDuration: `${AUTOPLAY_MS}ms`, animationPlayState: paused ? 'paused' : 'running' }}
                    onAnimationEnd={() => go(index + 1)}
                  />
                )}
                {i === index && !autoplay && <span className="block h-full bg-primary-light" />}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function SectionHeader({ title, icon, subtitle, to, linkLabel = 'Tout voir' }) {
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

function CategoryGrid() {
  const { data } = useCategoriesQuery();
  if (!data?.categories.length) return null;
  return (
    <section className="container-page mt-14">
      <SectionHeader title="Nos univers" subtitle="Notre boutique est organisée en plusieurs rayons, entre beauté et esthétique." />
      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        {data.categories.map((c, i) => (
          <Reveal key={c._id} delay={i * 90}>
          <Link to={`/shop?category=${c.slug}`} className="group relative block aspect-[4/5] overflow-hidden rounded-2xl bg-obsidian transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-primary/20 sm:aspect-square">
            <Img src={c.image} alt={c.name} className="absolute inset-0 h-full w-full object-cover opacity-80 transition duration-500 group-hover:scale-110 group-hover:opacity-60" />
            <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-obsidian/20 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-4 text-white sm:p-5">
              <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-primary transition group-hover:bg-primary-light">
                <i className={`fa-solid ${c.icon}`} />
              </span>
              <h3 className="text-lg font-bold sm:text-xl">{c.name}</h3>
              <p className="text-xs text-white/70">{c.productCount} produits</p>
            </div>
          </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

const MARQUEE_SPEED = 45; // px per second

/**
 * Endless row of products that drifts on its own. `direction`: where the photos travel, right | left.
 * It is a real scroll area (swipe, arrows, keyboard); the list is repeated and the position jumps back
 * by exactly one list, which is invisible. Pauses while the visitor points at, touches or focuses it.
 */
function ProductMarquee({ title, subtitle, params, to, direction = 'left' }) {
  const { data, isLoading } = useProductsQuery(params);
  const products = data?.products || [];
  const count = products.length;
  const track = useRef(null);
  const paused = useRef(false);
  const resumeAt = useRef(0);
  // Enough repeats to fill a very wide screen beyond the first list.
  const copies = count ? 1 + Math.ceil(9 / count) : 0;

  /** Keeps the position inside [0, one list) and returns the list width. */
  const wrap = (el) => {
    const loop = el.children[1].offsetLeft - el.children[0].offsetLeft;
    if (el.scrollLeft >= loop) el.scrollLeft -= loop;
    return loop;
  };

  useEffect(() => {
    const el = track.current;
    if (!el || !count) return undefined;
    // Repeated cards are for the eye and the mouse only: keyboard and screen readers get one list.
    [...el.children].slice(1).forEach((copy) => copy.querySelectorAll('a, button').forEach((n) => n.setAttribute('tabindex', '-1')));
    if (reducedMotion()) return undefined;

    let frame;
    let last = 0;
    let position = el.scrollLeft;
    const tick = (now) => {
      const dt = Math.min(now - last, 500) / 1000;
      last = now;
      if (!paused.current && now > resumeAt.current) {
        const loop = wrap(el);
        // scrollLeft may be rounded by the browser: keep our own position unless the visitor moved the row.
        if (Math.abs(el.scrollLeft - position) > 2) position = el.scrollLeft;
        position += (direction === 'right' ? -1 : 1) * MARQUEE_SPEED * dt;
        position = ((position % loop) + loop) % loop;
        el.scrollLeft = position;
      }
      frame = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (!entry.isIntersecting) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [count, copies, direction]);

  if (!isLoading && !count) return null;

  const hold = (ms) => { resumeAt.current = performance.now() + ms; };
  const step = (dir) => {
    const el = track.current;
    if (!el?.children[1]) return;
    hold(1200);
    const loop = wrap(el);
    const distance = Math.min(el.clientWidth * 0.8, loop * 0.8);
    if (dir < 0 && el.scrollLeft < distance) el.scrollLeft += loop;
    el.scrollBy({ left: dir * distance, behavior: 'smooth' });
  };
  const item = 'w-44 shrink-0 sm:w-60 lg:w-72';

  return (
    <section className="mt-14">
      <div className="container-page flex items-end justify-between gap-4">
        <div className="flex-1">
          <SectionHeader title={title} subtitle={subtitle} to={to} />
        </div>
        <div className="mb-6 hidden gap-2 sm:flex">
          <button onClick={() => step(-1)} className="btn-outline h-10 w-10 !p-0" aria-label="Précédent">
            <i className="fa-solid fa-chevron-left" />
          </button>
          <button onClick={() => step(1)} className="btn-outline h-10 w-10 !p-0" aria-label="Suivant">
            <i className="fa-solid fa-chevron-right" />
          </button>
        </div>
      </div>
      <Reveal>
        <div
          ref={track}
          className="no-scrollbar relative flex overflow-x-auto pb-6 pt-2"
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') paused.current = true; }}
          onPointerLeave={() => { paused.current = false; }}
          onTouchStart={() => { paused.current = true; }}
          onTouchEnd={() => { paused.current = false; hold(2500); }}
          onTouchCancel={() => { paused.current = false; hold(2500); }}
          onFocus={(e) => { if (e.target.matches(':focus-visible')) paused.current = true; }}
          onBlur={() => { paused.current = false; }}
        >
          {isLoading ? (
            <div className="flex gap-4 px-4">
              {Array.from({ length: 6 }).map((_, i) => <div key={i} className={item}><ProductCardSkeleton /></div>)}
            </div>
          ) : (
            Array.from({ length: copies }).map((_, copy) => (
              <div key={copy} className="flex shrink-0 gap-4 pr-4" aria-hidden={copy > 0}>
                {products.map((p) => (
                  <div key={p._id} className={item}><ProductCard product={p} className="h-full" /></div>
                ))}
              </div>
            ))
          )}
        </div>
      </Reveal>
    </section>
  );
}

function CountdownUnit({ value, label }) {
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

function DealCard({ deal }) {
  const t = useCountdown(deal.endsAt);
  if (deal.endsAt && t.done) return null;
  return (
    <Link to={deal.ctaLink || '/shop'} className="group relative flex min-h-72 w-full overflow-hidden rounded-2xl bg-primary text-white transition duration-300 hover:-translate-y-1 hover:shadow-2xl hover:shadow-primary/30">
      <Img src={deal.image} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40 mix-blend-luminosity transition duration-500 group-hover:scale-105" />
      <div className="absolute inset-0 bg-gradient-to-br from-primary/90 via-primary/70 to-obsidian/80" />
      <div className="relative flex flex-1 flex-col p-6">
        {deal.discountLabel && <span className="badge w-fit bg-white text-primary text-sm">{deal.discountLabel}</span>}
        <h3 className="mt-3 text-2xl font-bold">{deal.title}</h3>
        {deal.subtitle && <p className="mt-1 text-sm text-white/80">{deal.subtitle}</p>}
        {deal.endsAt && (
          <div className="mt-auto pt-6">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-white/70">
              <i className="fa-solid fa-bolt" /> Se termine dans
            </p>
            <div className="flex gap-2" aria-label="Compte à rebours">
              <CountdownUnit value={t.days} label="jours" />
              <CountdownUnit value={t.hours} label="h" />
              <CountdownUnit value={t.minutes} label="min" />
              <CountdownUnit value={t.seconds} label="s" />
            </div>
          </div>
        )}
        <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold">
          {deal.ctaText || 'J’en profite'} <i className="fa-solid fa-arrow-right transition group-hover:translate-x-1" />
        </span>
      </div>
    </Link>
  );
}

function DealCards() {
  const { data } = useBannersQuery({ placement: 'deal' });
  if (!data?.banners.length) return null;
  return (
    <section className="container-page mt-14">
      <SectionHeader title="Ventes flash" icon="fa-bolt" subtitle="Des offres à durée limitée, ne les manquez pas." to="/shop?onSale=true" linkLabel="Toutes les promos" />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {data.banners.map((d, i) => (
          <Reveal key={d._id} delay={i * 120} className="flex">
            <DealCard deal={d} />
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/** Phones, signed-out visitors: sign-up and sign-in right under the hero. */
function JoinCard() {
  const { user, initialized } = useAuth();
  if (!initialized || user) return null;
  return (
    <section className="container-page mt-5 md:hidden">
      <div className="rounded-2xl border border-primary-100 bg-primary-50 p-4">
        <p className="font-bold">Bienvenue chez MeShop</p>
        <p className="mt-0.5 text-xs text-muted">-10 % sur votre commande avec le code BIENVENUE10.</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Link to="/register" className="btn-primary min-h-11 !px-2">S’inscrire</Link>
          <Link to="/login" className="btn-outline min-h-11 !px-2">Se connecter</Link>
        </div>
      </div>
    </section>
  );
}

const TRUST = [
  { icon: 'fa-truck-fast', title: 'Livraison offerte', text: 'Dès 30 000 FCFA d’achat, partout dans le monde' },
  { icon: 'fa-shield-halved', title: 'Paiement sécurisé', text: 'Transactions chiffrées Stripe & Razorpay' },
  { icon: 'fa-headset', title: 'Support 24/7', text: 'Une équipe à votre écoute à tout moment' },
  { icon: 'fa-rotate-left', title: 'Satisfait ou remboursé', text: '30 jours pour changer d’avis' },
];

function TrustBadges() {
  return (
    <section className="container-page mt-8">
      <div className="grid grid-cols-2 gap-3 rounded-2xl bg-gradient-to-r from-primary-100 via-primary-50 to-primary-100 p-4 sm:gap-6 sm:p-6 lg:grid-cols-4">
        {TRUST.map((t, i) => (
          <Reveal key={t.title} delay={i * 100} className="group flex items-center gap-3 rounded-xl sm:p-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white sm:h-14 sm:w-14 sm:rounded-2xl sm:text-xl transition group-hover:scale-110 group-hover:bg-primary-light">
              <i className={`fa-solid ${t.icon}`} />
            </span>
            <div>
              <h3 className="text-xs font-bold sm:text-sm">{t.title}</h3>
              <p className="hidden text-xs text-muted sm:block">{t.text}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function Testimonials() {
  const { data } = useTestimonialsQuery();
  const reviews = data?.reviews || [];
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (reviews.length < 2) return undefined;
    const t = setInterval(() => setIndex((i) => (i + 1) % reviews.length), 5000);
    return () => clearInterval(t);
  }, [reviews.length]);
  if (!reviews.length) return null;

  // Show 1 card on mobile, 3 on desktop, sliding window.
  const visible = [0, 1, 2].map((o) => reviews[(index + o) % reviews.length]).filter((r, i, arr) => arr.indexOf(r) === i);

  return (
    <section className="relative -mb-16 mt-16 overflow-hidden border-b border-white/10 bg-obsidian py-14 text-white">
      <Arcs className="-left-28 -top-10 h-64 w-64 text-primary-light/60 sm:h-80 sm:w-80" />
      <Arcs className="-bottom-16 -right-28 h-64 w-64 text-primary-light/60 sm:h-80 sm:w-80" />
      <div className="container-page relative">
        <Reveal className="mb-8 text-center">
          <h2 className="section-title">Elles ont craqué pour MeShop</h2>
          <p className="mt-1 text-sm text-white/60">Avis vérifiés de nos clientes</p>
        </Reveal>
        <div className="grid gap-4 md:grid-cols-3">
          {visible.map((r, i) => (
            <figure
              key={`${r._id}-${index}`}
              className={`flex flex-col rounded-2xl bg-white/5 p-6 ring-1 ring-white/10 transition hover:bg-white/10 animate-slide-up ${i > 0 ? 'hidden md:flex' : 'flex'}`}
              style={{ animationDelay: `${i * 80}ms`, animationFillMode: 'both' }}
            >
              <Stars value={r.rating} />
              <blockquote className="mt-3 flex-1 text-sm leading-relaxed text-white/85">“{r.comment}”</blockquote>
              <figcaption className="mt-5 flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary font-semibold">{r.name?.[0]}</span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">
                    {r.name}
                    {r.verified && (
                      <span className="ml-2 text-xs font-normal text-emerald-400">
                        <i className="fa-solid fa-circle-check" /> Achat vérifié
                      </span>
                    )}
                  </p>
                  {r.product && (
                    <Link to={`/product/${r.product.slug}`} className="block truncate text-xs text-primary-light hover:underline">
                      {r.product.title}
                    </Link>
                  )}
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
        <div className="mt-6 flex justify-center gap-2">
          {reviews.map((r, i) => (
            <button key={r._id} onClick={() => setIndex(i)} className={`h-2 rounded-full transition-all ${i === index ? 'w-6 bg-primary-light' : 'w-2 bg-white/30'}`} aria-label={`Avis ${i + 1}`} />
          ))}
        </div>
      </div>
    </section>
  );
}

const MARQUEE = ['Vêtements', 'Beauté', 'Bijoux', 'Accessoires', 'Livraison offerte dès 30 000 FCFA', 'Nouvelle collection'];

/** Slanted purple ribbon with scrolling words. Decorative: hidden from screen readers. */
function MarqueeBand() {
  return (
    <div className="marquee-band relative mt-12 overflow-hidden py-5" aria-hidden>
      <div className="-mx-4 -rotate-[1.5deg] bg-gradient-to-r from-primary via-primary-light to-primary py-3 text-white shadow-lg shadow-primary/30">
        <div className="marquee">
          {/* Two identical halves: moving by 50 % loops without a jump. */}
          {[0, 1].map((half) => (
            <div key={half} className="flex shrink-0">
              {[...MARQUEE, ...MARQUEE].map((word, i) => (
                <span key={i} className="flex items-center whitespace-nowrap text-sm font-bold uppercase tracking-widest sm:text-lg">
                  <span className="px-5 sm:px-8">{word}</span>
                  <i className="fa-solid fa-heart text-xs text-white/60 sm:text-sm" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------- What sets MeShop apart: each card shows the feature it talks about ---------- */

const LOOK = ['robe-emeraude', 'collier-rubis', 'rouge-a-levres', 'sac-meshop'];

function LookDemo() {
  return (
    <div className="flex -space-x-4">
      {LOOK.map((name) => (
        <Img key={name} src={`/uploads/seed/${name}.webp`} alt="" className="h-16 w-16 rounded-full border-4 border-white bg-cloud object-cover shadow-md" />
      ))}
    </div>
  );
}

function SizesDemo() {
  return (
    <div className="flex gap-2 text-sm font-semibold">
      <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-white/15">S</span>
      <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-white text-primary">M</span>
      <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-white/15">L</span>
      <span className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/30 text-white/60 line-through">XL</span>
    </div>
  );
}

function ReviewDemo() {
  return (
    <div className="rounded-xl bg-primary-50 p-3">
      <Stars value={5} />
      <p className="mt-1.5 text-xs font-semibold text-emerald-700">
        <i className="fa-solid fa-circle-check" /> Achat vérifié
      </p>
    </div>
  );
}

function PriceDemo() {
  const { config, money } = useStore();
  return (
    <ul className="space-y-1.5 text-sm font-medium">
      <li className="flex items-baseline gap-2"><i className="fa-solid fa-check text-white/70" />TVA incluse</li>
      <li className="flex items-baseline gap-2"><i className="fa-solid fa-check text-white/70" /><span>Livraison standard offerte dès {money(config?.freeShippingThreshold ?? 30000)}</span></li>
    </ul>
  );
}

function CartDemo() {
  return (
    <div className="flex items-center gap-3 text-2xl text-primary">
      <i className="fa-solid fa-mobile-screen-button" />
      <span className="h-0.5 w-8 rounded bg-primary-100" />
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-lg text-white"><i className="fa-solid fa-bag-shopping" /></span>
      <span className="h-0.5 w-8 rounded bg-primary-100" />
      <i className="fa-solid fa-laptop" />
    </div>
  );
}

function TrackingDemo() {
  const steps = [['fa-box-open', 'Préparée'], ['fa-truck-fast', 'Expédiée'], ['fa-house', 'Livrée']];
  return (
    <ol className="flex justify-between gap-2 text-center text-xs font-medium">
      {steps.map(([icon, label]) => (
        <li key={label} className="flex-1">
          <span className="mx-auto mb-1.5 flex h-10 w-10 items-center justify-center rounded-full bg-white/15"><i className={`fa-solid ${icon}`} /></span>
          {label}
        </li>
      ))}
    </ol>
  );
}

const DIFFERENCES = [
  { title: 'Un look complet, un seul panier', text: 'Robe, bijoux, maquillage et sac : composez toute votre tenue au même endroit.', Demo: LookDemo },
  { title: 'Le stock, taille par taille', text: 'Une taille épuisée se voit avant la commande, pas après.', Demo: SizesDemo },
  { title: 'Des avis qui comptent', text: 'Le badge « Achat vérifié » distingue les clientes qui ont vraiment commandé.', Demo: ReviewDemo },
  { title: 'Des prix sans surprise', text: 'Le total complet s’affiche avant le paiement, livraison comprise.', Demo: PriceDemo },
  { title: 'Un panier qui vous suit', text: 'Commencez sur téléphone, terminez sur ordinateur : votre compte garde tout.', Demo: CartDemo },
  { title: 'Une commande suivie', text: 'Chaque étape est visible dans votre compte, avec votre facture.', Demo: TrackingDemo },
];
// Per card: side it flies in from, resting tilt. The middle desktop column sits lower.
const FLIGHT = [['left', -3], ['below', 2], ['right', 3], ['left', 2.5], ['below', -2], ['right', -3]];

function Differences() {
  return (
    <section className="slanted relative mt-16 overflow-hidden bg-obsidian py-24 text-white sm:py-28">
      <span className="glow -left-24 top-10 h-80 w-80 bg-primary/60" aria-hidden />
      <span className="glow -right-20 bottom-10 h-96 w-96 bg-primary-light/40 [animation-delay:-8s]" aria-hidden />
      <Arcs className="-right-28 top-8 h-64 w-64 text-primary-light/70 sm:-right-36 sm:h-96 sm:w-96" />
      <Arcs className="-left-32 bottom-6 h-64 w-64 text-primary-light/70 sm:-left-40 sm:h-96 sm:w-96" />
      <div className="container-page relative">
        <Reveal className="mx-auto max-w-2xl text-center">
          <h2 className="text-balance text-3xl font-extrabold tracking-tight sm:text-5xl">
            Ce qui rend <span className="text-primary-light">MeShop</span> différent
          </h2>
          <p className="text-balance mt-3 text-sm text-white/70 sm:text-base">Plus qu’une boutique de vêtements : tout est pensé pour celles qui composent leur style.</p>
        </Reveal>
        <div className="mt-12 grid gap-7 px-2 sm:grid-cols-2 sm:gap-8 lg:mt-16 lg:grid-cols-3 lg:gap-10 lg:px-6 lg:pb-14">
          {DIFFERENCES.map(({ title, text, Demo }, i) => {
            const [from, tilt] = FLIGHT[i];
            return (
              <ObliqueReveal key={title} from={from} tilt={tilt} delay={(i % 3) * 110} className={i % 3 === 1 ? 'lg:translate-y-14' : ''}>
                <article className={`flex h-full min-h-60 flex-col rounded-3xl p-6 shadow-2xl shadow-ink/40 ${i % 2 ? 'bg-gradient-to-br from-primary-light to-primary text-white' : 'bg-white text-obsidian'}`}>
                  <h3 className="text-xl font-bold leading-snug">{title}</h3>
                  <p className={`mt-2 text-sm ${i % 2 ? 'text-white/85' : 'text-muted'}`}>{text}</p>
                  <div className="mt-auto pt-6"><Demo /></div>
                </article>
              </ObliqueReveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/** Soft purple halo behind a light section. */
function Tinted({ children, side = 'left' }) {
  return (
    <div className="relative">
      <span className={`glow top-4 h-72 w-72 bg-primary-light/25 ${side === 'left' ? '-left-32' : '-right-32 [animation-delay:-6s]'}`} aria-hidden />
      <Arcs className={`top-0 h-56 w-56 text-primary-light/50 sm:h-80 sm:w-80 ${side === 'left' ? '-left-28 sm:-left-40' : '-right-28 sm:-right-40'}`} />
      <div className="relative">{children}</div>
    </div>
  );
}

export default function Home() {
  useDocumentTitle();
  return (
    <div className="overflow-x-clip">
      <Snow />
      <HeroCarousel />
      <JoinCard />
      <TrustBadges />
      <MarqueeBand />
      <Tinted side="right">
        <CategoryGrid />
      </Tinted>
      <Tinted>
        <ProductMarquee direction="right" title="Tendances du moment" subtitle="Nos pièces coup de cœur" params={{ featured: 'true', sort: 'popularity', limit: 10 }} to="/shop?featured=true" />
      </Tinted>
      <Differences />
      <DealCards />
      <Tinted side="right">
        <ProductMarquee direction="left" title="Nouveautés" subtitle="Fraîchement arrivées en boutique" params={{ sort: 'newest', limit: 10 }} to="/shop?sort=newest" />
      </Tinted>
      <Testimonials />
    </div>
  );
}
