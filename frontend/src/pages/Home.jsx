import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useBannersQuery, useCategoriesQuery, useProductsQuery, useTestimonialsQuery } from '../app/api';
import ProductCard, { ProductCardSkeleton } from '../components/ProductCard';
import { Img, Stars } from '../components/ui';
import { Reveal, Skeleton } from '../components/motion';
import { useAuth, useCountdown, useDocumentTitle } from '../hooks';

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

function ProductCarousel({ title, subtitle, params, to }) {
  const { data, isLoading } = useProductsQuery(params);
  const track = useRef(null);
  const scroll = (dir) => track.current?.scrollBy({ left: dir * track.current.clientWidth * 0.8, behavior: 'smooth' });
  const products = data?.products || [];
  if (!isLoading && !products.length) return null;

  return (
    <section className="container-page mt-14">
      <div className="flex items-end justify-between gap-4">
        <div className="flex-1">
          <SectionHeader title={title} subtitle={subtitle} to={to} />
        </div>
        <div className="mb-6 hidden gap-2 sm:flex">
          <button onClick={() => scroll(-1)} className="btn-outline h-10 w-10 !p-0" aria-label="Précédent">
            <i className="fa-solid fa-chevron-left" />
          </button>
          <button onClick={() => scroll(1)} className="btn-outline h-10 w-10 !p-0" aria-label="Suivant">
            <i className="fa-solid fa-chevron-right" />
          </button>
        </div>
      </div>
      <div ref={track} className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
        {(isLoading ? Array.from({ length: 4 }) : products).map((p, i) => (
          <Reveal key={p?._id || i} delay={Math.min(i, 4) * 80} className="w-[46%] shrink-0 snap-start sm:w-[31%] lg:w-[23.5%]">
            {p ? <ProductCard product={p} className="h-full" /> : <ProductCardSkeleton />}
          </Reveal>
        ))}
      </div>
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
  { icon: 'fa-truck-fast', title: 'Livraison offerte', text: 'Dès 50 € d’achat, partout dans le monde' },
  { icon: 'fa-shield-halved', title: 'Paiement sécurisé', text: 'Transactions chiffrées Stripe & Razorpay' },
  { icon: 'fa-headset', title: 'Support 24/7', text: 'Une équipe à votre écoute à tout moment' },
  { icon: 'fa-rotate-left', title: 'Satisfait ou remboursé', text: '30 jours pour changer d’avis' },
];

function TrustBadges() {
  return (
    <section className="container-page mt-8">
      <div className="grid grid-cols-2 gap-3 rounded-2xl bg-cloud p-4 sm:gap-6 sm:p-6 lg:grid-cols-4">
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
    <section className="-mb-16 mt-16 border-b border-white/10 bg-obsidian py-14 text-white">
      <div className="container-page">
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

function WhyMeShop() {
  const items = [
    { icon: 'fa-gem', title: 'La qualité de nos produits', text: 'Chaque pièce est sélectionnée et contrôlée par notre équipe.' },
    { icon: 'fa-truck', title: 'Une livraison soignée', text: 'Emballage premium et suivi en temps réel de votre colis.' },
    { icon: 'fa-eye', title: 'Disponibilité et fiabilité', text: 'Stocks mis à jour en temps réel, aucune mauvaise surprise.' },
  ];
  return (
    <section className="container-page mt-14">
      <Reveal className="rounded-3xl bg-primary-50 px-5 py-10 sm:px-10">
        <h2 className="section-title text-center">
          Pourquoi choisir <span className="text-primary">MeShop</span> ?
        </h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {items.map((it, i) => (
            <Reveal key={it.title} delay={150 + i * 120} className="group rounded-2xl bg-white p-6 text-center shadow-sm transition duration-300 hover:-translate-y-1 hover:bg-primary hover:text-white hover:shadow-xl hover:shadow-primary/20">
              <i className={`fa-solid ${it.icon} text-4xl text-primary transition duration-300 group-hover:scale-125 group-hover:text-white`} />
              <h3 className="mt-4 text-lg font-bold">{it.title}</h3>
              <p className="mt-1 text-sm text-muted group-hover:text-white/80">{it.text}</p>
            </Reveal>
          ))}
        </div>
      </Reveal>
    </section>
  );
}

export default function Home() {
  useDocumentTitle();
  return (
    <>
      <HeroCarousel />
      <JoinCard />
      <TrustBadges />
      <CategoryGrid />
      <ProductCarousel title="Tendances du moment" subtitle="Nos pièces coup de cœur" params={{ featured: 'true', sort: 'popularity', limit: 10 }} to="/shop?featured=true" />
      <DealCards />
      <ProductCarousel title="Nouveautés" subtitle="Fraîchement arrivées en boutique" params={{ sort: 'newest', limit: 10 }} to="/shop?sort=newest" />
      <WhyMeShop />
      <Testimonials />
    </>
  );
}
