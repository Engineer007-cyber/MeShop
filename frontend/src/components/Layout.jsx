import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { errorMessage, useCategoriesQuery, useSubscribeMutation } from '../app/api';
import { dismissToast, setMobileNav } from '../app/store';
import { useAuth, useCart, useLogout, useToast } from '../hooks';
import SearchBar from './SearchBar';
import { LoadingButton, TopProgress } from './motion';
import { LogoImage } from './ui';

export function Logo({ className, tagline }) {
  return (
    <Link to="/" className="inline-block shrink-0" aria-label="MeShop — accueil">
      <LogoImage className={className} tagline={tagline} />
    </Link>
  );
}

const NAV = [
  { to: '/', label: 'Accueil', end: true },
  { to: '/shop', label: 'Boutique' },
  { to: '/shop?onSale=true', label: 'Promos' },
];

function AccountMenu() {
  const { user } = useAuth();
  const logout = useLogout();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const location = useLocation();

  useEffect(() => { setOpen(false); }, [location.pathname]);
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  if (!user) {
    return (
      <>
        {/* Phones get a visible pill (icon only on very narrow screens). */}
        <Link to="/login" className="flex h-10 items-center gap-2 whitespace-nowrap rounded-full bg-primary px-3.5 text-xs font-semibold text-white transition hover:bg-primary-light md:bg-transparent md:px-3 md:text-sm md:font-medium md:text-white/90 md:hover:bg-white/10" aria-label="Connexion">
          <i className="fa-regular fa-user" /> <span className="max-[359px]:hidden">Connexion</span>
        </Link>
        <Link to="/register" className="hidden h-10 items-center whitespace-nowrap rounded-full bg-primary px-4 text-sm font-semibold text-white transition hover:bg-primary-light xl:flex">
          S’inscrire
        </Link>
      </>
    );
  }

  return (
    <>
    <Link to="/account" className="flex h-11 w-11 items-center justify-center md:hidden" aria-label="Mon compte">
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-sm font-semibold">{user.name?.[0]?.toUpperCase()}</span>
    </Link>
    <div ref={ref} className="relative hidden md:block">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3 text-sm text-white hover:bg-white/10"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary font-semibold">
          {user.name?.[0]?.toUpperCase()}
        </span>
        <span className="max-w-28 truncate">{user.name.split(' ')[0]}</span>
        <i className="fa-solid fa-chevron-down text-[10px]" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full mt-2 w-56 overflow-hidden rounded-xl border border-cloud bg-white py-2 text-sm text-obsidian shadow-2xl animate-fade-in">
          <div className="border-b border-cloud px-4 pb-2 text-xs text-muted">{user.email}</div>
          <Link to="/account" className="flex items-center gap-3 px-4 py-2 hover:bg-primary-50">
            <i className="fa-regular fa-user w-4 text-primary" /> Mon compte
          </Link>
          <Link to="/account/orders" className="flex items-center gap-3 px-4 py-2 hover:bg-primary-50">
            <i className="fa-solid fa-box w-4 text-primary" /> Mes commandes
          </Link>
          {user.role === 'admin' && (
            <Link to="/admin" className="flex items-center gap-3 px-4 py-2 hover:bg-primary-50">
              <i className="fa-solid fa-gauge-high w-4 text-primary" /> Administration
            </Link>
          )}
          <button onClick={logout} className="flex w-full items-center gap-3 px-4 py-2 text-left text-red-600 hover:bg-red-50">
            <i className="fa-solid fa-arrow-right-from-bracket w-4" /> Déconnexion
          </button>
        </div>
      )}
    </div>
    </>
  );
}

function Header() {
  const dispatch = useDispatch();
  const { count } = useCart();
  const { data } = useCategoriesQuery();

  return (
    <header className="sticky top-0 z-40 bg-obsidian text-white shadow-lg shadow-ink/20">
      <div className="container-page flex h-16 items-center gap-3 lg:h-[72px] lg:gap-6">
        <button
          className="-ml-2 flex h-11 w-11 items-center justify-center rounded-lg hover:bg-white/10 lg:hidden"
          onClick={() => dispatch(setMobileNav(true))}
          aria-label="Ouvrir le menu"
        >
          <i className="fa-solid fa-bars text-lg" />
        </button>
        <Logo className="h-6 lg:h-7" />

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Navigation principale">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `rounded-full px-3 py-2 text-sm font-medium transition ${isActive && !n.to.includes('?') ? 'bg-primary text-white' : 'text-white/80 hover:text-white'}`
              }
            >
              {n.label}
            </NavLink>
          ))}
          <div className="group relative">
            <button className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-white/80 hover:text-white">
              Catégories <i className="fa-solid fa-chevron-down text-[10px]" />
            </button>
            <div className="invisible absolute left-0 top-full w-56 translate-y-2 rounded-xl border border-cloud bg-white py-2 text-obsidian opacity-0 shadow-2xl transition group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
              {data?.categories.map((c) => (
                <Link key={c._id} to={`/shop?category=${c.slug}`} className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-primary-50 hover:text-primary">
                  <i className={`fa-solid ${c.icon} w-4 text-primary`} /> {c.name}
                  <span className="ml-auto text-xs text-muted">{c.productCount}</span>
                </Link>
              ))}
            </div>
          </div>
        </nav>

        <div className="ml-auto hidden max-w-md flex-1 md:block">
          <SearchBar />
        </div>

        <div className="ml-auto flex items-center gap-1 md:ml-0">
          <AccountMenu />
          <Link to="/cart" className="relative flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10" aria-label={`Panier (${count} articles)`}>
            <i className="fa-solid fa-bag-shopping text-lg" />
            {count > 0 && (
              // Keyed on the count so the bump animation replays each time an item is added.
              <span key={count} className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-light px-1 text-[11px] font-bold animate-bump">
                {count > 99 ? '99+' : count}
              </span>
            )}
          </Link>
        </div>
      </div>
      <div className="container-page pb-3 md:hidden">
        <SearchBar />
      </div>
    </header>
  );
}

/** SRS §3.2: touch-optimized slide-out drawer with category accordion and quick search. */
function MobileDrawer() {
  const dispatch = useDispatch();
  const open = useSelector((s) => s.ui.mobileNav);
  const { user } = useAuth();
  const logout = useLogout();
  const { data } = useCategoriesQuery();
  const [catsOpen, setCatsOpen] = useState(true);
  const location = useLocation();
  const close = () => dispatch(setMobileNav(false));

  useEffect(() => {
    dispatch(setMobileNav(false));
  }, [location.pathname, location.search, dispatch]);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
  }, [open]);

  if (!open) return null;
  const item = 'flex min-h-12 items-center gap-3 rounded-lg px-3 text-base font-medium hover:bg-primary-50 hover:text-primary';

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <div className="absolute inset-0 bg-ink/60 animate-fade-in" onClick={close} />
      <aside className="absolute inset-y-0 left-0 flex w-[86%] max-w-sm flex-col bg-white shadow-2xl animate-slide-in" aria-label="Menu mobile">
        <div className="flex h-16 items-center justify-between bg-obsidian px-4">
          <Logo />
          <button onClick={close} className="flex h-11 w-11 items-center justify-center rounded-lg text-white hover:bg-white/10" aria-label="Fermer le menu">
            <i className="fa-solid fa-xmark text-xl" />
          </button>
        </div>
        <div className="border-b border-cloud p-4">
          <SearchBar dark={false} onDone={close} />
        </div>
        <nav className="flex-1 overflow-y-auto p-3">
          <Link to="/" className={item}>
            <i className="fa-solid fa-house w-5 text-primary" /> Accueil
          </Link>
          <Link to="/shop" className={item}>
            <i className="fa-solid fa-store w-5 text-primary" /> Toute la boutique
          </Link>
          <Link to="/shop?onSale=true" className={item}>
            <i className="fa-solid fa-percent w-5 text-primary" /> Promotions
          </Link>
          <button className={`${item} w-full justify-between`} onClick={() => setCatsOpen((o) => !o)} aria-expanded={catsOpen}>
            <span className="flex items-center gap-3">
              <i className="fa-solid fa-layer-group w-5 text-primary" /> Catégories
            </span>
            <i className={`fa-solid fa-chevron-down text-xs transition ${catsOpen ? 'rotate-180' : ''}`} />
          </button>
          {catsOpen && (
            <div className="ml-8 border-l-2 border-primary-100 pl-2">
              {data?.categories.map((c) => (
                <Link key={c._id} to={`/shop?category=${c.slug}`} className="flex min-h-11 items-center justify-between rounded-lg px-3 text-sm hover:bg-primary-50">
                  {c.name} <span className="text-xs text-muted">{c.productCount}</span>
                </Link>
              ))}
            </div>
          )}
          <div className="my-3 border-t border-cloud" />
          {user ? (
            <>
              <Link to="/account" className={item}>
                <i className="fa-regular fa-user w-5 text-primary" /> Mon compte
              </Link>
              <Link to="/account/orders" className={item}>
                <i className="fa-solid fa-box w-5 text-primary" /> Mes commandes
              </Link>
              {user.role === 'admin' && (
                <Link to="/admin" className={item}>
                  <i className="fa-solid fa-gauge-high w-5 text-primary" /> Administration
                </Link>
              )}
              <button onClick={logout} className={`${item} w-full text-red-600`}>
                <i className="fa-solid fa-arrow-right-from-bracket w-5" /> Déconnexion
              </button>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-2 px-1">
              <Link to="/login" className="btn-outline">
                Connexion
              </Link>
              <Link to="/register" className="btn-primary">
                Inscription
              </Link>
            </div>
          )}
        </nav>
      </aside>
    </div>
  );
}

const PAYMENT_ICONS = ['fa-cc-visa', 'fa-cc-mastercard', 'fa-cc-amex', 'fa-cc-stripe', 'fa-cc-apple-pay', 'fa-google-pay'];
const SOCIALS = [
  ['fa-instagram', 'Instagram'],
  ['fa-tiktok', 'TikTok'],
  ['fa-youtube', 'YouTube'],
  ['fa-pinterest-p', 'Pinterest'],
  ['fa-facebook-f', 'Facebook'],
];

function Newsletter() {
  const [email, setEmail] = useState('');
  const [subscribe, { isLoading }] = useSubscribeMutation();
  const notify = useToast();
  const submit = async (e) => {
    e.preventDefault();
    try {
      const res = await subscribe({ email }).unwrap();
      notify.success(res.message);
      setEmail('');
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };
  return (
    <form onSubmit={submit} className="flex w-full max-w-md flex-col gap-2 sm:flex-row">
      <input
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="Votre adresse email"
        aria-label="Adresse email pour la newsletter"
        className="h-12 w-full rounded-lg bg-white/10 sm:flex-1 px-4 text-sm text-white placeholder:text-white/50 outline-none focus:ring-2 focus:ring-primary-light"
      />
      <LoadingButton className="btn-primary h-12" loading={isLoading} icon="fa-paper-plane">
        S’inscrire
      </LoadingButton>
    </form>
  );
}

function Footer() {
  const { data } = useCategoriesQuery();
  const col = 'mb-3 text-sm font-bold uppercase tracking-wider text-white';
  const lnk = 'text-sm text-white/60 transition hover:text-primary-light';
  return (
    <footer className="mt-16 bg-obsidian text-white">
      <div className="border-b border-white/10">
        <div className="container-page flex flex-col items-start justify-between gap-6 py-10 lg:flex-row lg:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold">
              <i className="fa-solid fa-heart text-primary-light" /> Rejoignez la communauté MeShop
            </h2>
            <p className="mt-1 text-sm text-white/60">Nouveautés, ventes flash et -10 % sur votre première commande.</p>
          </div>
          <Newsletter />
        </div>
      </div>
      <div className="container-page grid grid-cols-2 gap-8 py-12 md:grid-cols-4">
        <div className="col-span-2 md:col-span-1">
          <Logo className="h-14" tagline />
          <p className="mt-3 text-sm text-white/60">Mode, beauté et bijoux sélectionnés avec amour. Fall in love with shopping.</p>
          <div className="mt-4 flex gap-2">
            {SOCIALS.map(([icon, label]) => (
              <a key={icon} href="#" aria-label={label} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-primary">
                <i className={`fa-brands ${icon}`} />
              </a>
            ))}
          </div>
        </div>
        <div>
          <h3 className={col}>Boutique</h3>
          <ul className="space-y-2">
            {data?.categories.map((c) => (
              <li key={c._id}>
                <Link to={`/shop?category=${c.slug}`} className={lnk}>
                  {c.name}
                </Link>
              </li>
            ))}
            <li>
              <Link to="/shop?onSale=true" className={lnk}>
                Promotions
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <h3 className={col}>Service client</h3>
          <ul className="space-y-2">
            <li><Link to="/account/orders" className={lnk}>Suivi de commande</Link></li>
            <li><Link to="/page/livraison" className={lnk}>Livraison & retours</Link></li>
            <li><Link to="/page/contact" className={lnk}>Nous contacter</Link></li>
            <li><Link to="/page/faq" className={lnk}>FAQ</Link></li>
          </ul>
        </div>
        <div>
          <h3 className={col}>Informations</h3>
          <ul className="space-y-2">
            <li><Link to="/page/cgv" className={lnk}>Conditions générales de vente</Link></li>
            <li><Link to="/page/confidentialite" className={lnk}>Politique de confidentialité</Link></li>
            <li><Link to="/page/mentions-legales" className={lnk}>Mentions légales</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-col items-center justify-between gap-4 py-6 sm:flex-row">
          <p className="text-xs text-white/50">© {new Date().getFullYear()} MeShop. Tous droits réservés.</p>
          <div className="flex gap-3 text-2xl text-white/60" aria-label="Moyens de paiement acceptés">
            {PAYMENT_ICONS.map((i) => (
              <i key={i} className={`fa-brands ${i}`} />
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}

const TOAST_MS = 3500;
const TOAST_STYLES = {
  success: ['fa-circle-check', 'text-emerald-400', 'bg-emerald-400'],
  error: ['fa-circle-exclamation', 'text-red-400', 'bg-red-400'],
  info: ['fa-circle-info', 'text-primary-light', 'bg-primary-light'],
};

/** One toast with its own timer and a bar showing the time left before it closes. */
function Toast({ toast: t }) {
  const dispatch = useDispatch();
  useEffect(() => {
    const timer = setTimeout(() => dispatch(dismissToast(t.id)), TOAST_MS);
    return () => clearTimeout(timer);
  }, [t.id, dispatch]);
  const [icon, color, bar] = TOAST_STYLES[t.type];
  return (
    <div className="pointer-events-auto relative w-full max-w-sm overflow-hidden rounded-xl bg-obsidian text-sm text-white shadow-2xl animate-slide-up" role="status">
      <div className="flex items-center gap-3 px-4 py-3">
        <i className={`fa-solid ${icon} ${color} animate-pop`} />
        <span className="flex-1">{t.message}</span>
        <button onClick={() => dispatch(dismissToast(t.id))} aria-label="Fermer" className="text-white/50 hover:text-white">
          <i className="fa-solid fa-xmark" />
        </button>
      </div>
      <div className="h-1 bg-white/10">
        <div className={`h-full origin-left animate-fill ${bar}`} style={{ animationDuration: `${TOAST_MS}ms`, animationDirection: 'reverse' }} />
      </div>
    </div>
  );
}

export function Toasts() {
  const toasts = useSelector((s) => s.ui.toasts);
  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-4 sm:items-end" aria-live="polite">
      {toasts.slice(-3).map((t) => (
        <Toast key={t.id} toast={t} />
      ))}
    </div>
  );
}

export default function Layout() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded focus:bg-white focus:px-4 focus:py-2">
        Aller au contenu
      </a>
      <TopProgress />
      <Header />
      <MobileDrawer />
      {/* Keyed on the path: each page change replays the entrance animation. */}
      <main id="main" key={pathname} className="flex-1 animate-page-in">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
