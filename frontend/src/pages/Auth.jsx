import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google';
import {
  errorMessage,
  useForgotPasswordMutation,
  useGoogleLoginMutation,
  useLoginMutation,
  useRegisterMutation,
  useResetPasswordMutation,
} from '../app/api';
import { Field, LogoImage } from '../components/ui';
import { Arcs, LoadingButton, ProgressBar } from '../components/motion';
import { useAuth, useDocumentTitle, useStore, useToast } from '../hooks';

const BENEFITS = [
  ['fa-truck-fast', 'Livraison offerte dès 30 000 FCFA'],
  ['fa-rotate-left', '30 jours pour changer d’avis'],
  ['fa-lock', 'Paiement 100 % sécurisé'],
];

/** Phones: Connexion / Inscription switch whose white pill slides under the active label. */
function AuthTabs({ mode, state }) {
  return (
    <nav className="relative mx-auto grid w-full max-w-md grid-cols-2 rounded-xl bg-cloud p-1 text-sm font-semibold lg:hidden" aria-label="Connexion ou inscription">
      <span className={`auth-pill absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-lg bg-white shadow-sm ${mode === 'register' ? 'translate-x-full' : ''}`} aria-hidden />
      {[
        ['/login', 'Connexion', 'login'],
        ['/register', 'Inscription', 'register'],
      ].map(([to, label, id]) => (
        <Link
          key={to}
          to={to}
          state={state}
          replace
          aria-current={mode === id ? 'page' : undefined}
          className={`relative flex min-h-11 items-center justify-center rounded-lg transition-colors duration-300 ${mode === id ? 'text-primary' : 'text-muted hover:text-obsidian'}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

function LegalLinks({ className = '' }) {
  return (
    <p className={`text-center text-xs text-muted ${className}`}>
      <Link to="/page/cgv" className="hover:text-primary">Conditions générales</Link>
      <span className="mx-2">·</span>
      <Link to="/page/confidentialite" className="hover:text-primary">Confidentialité</Link>
      <span className="mx-2">·</span>
      <Link to="/page/contact" className="hover:text-primary">Aide</Link>
    </p>
  );
}

/** Panel photo of each mode: the register one is the second slide of the home page. */
const PANEL_PHOTOS = {
  login: ['/uploads/seed/hero-shopping.webp', 'object-[50%_75%] lg:object-center'],
  register: ['/uploads/seed/hero-soiree.webp', 'object-[0%_18%] max-lg:w-[200%] max-lg:max-w-none lg:object-[4%_center]'],
};

const PANEL_COPY = {
  login: {
    title: <>Tombez amoureux du shopping avec <span className="text-primary-light">MeShop</span></>,
    points: BENEFITS,
  },
  register: {
    title: <>Rejoignez l’univers <span className="text-primary-light">MeShop</span></>,
    points: [
      ['fa-tag', '-10 % avec le code BIENVENUE10'],
      ['fa-box', 'Suivi de vos commandes en temps réel'],
      ['fa-bag-shopping', 'Votre panier retrouvé sur tous vos appareils'],
    ],
  },
};

/** One form of the switcher. The idle one stays mounted (so it can animate) but is inert. */
function AuthPane({ id, mode, title, subtitle, state, children }) {
  const active = mode === id;
  const heading = useRef(null);
  const wasActive = useRef(active);
  useEffect(() => {
    // After a switch the clicked link is gone: move keyboard / screen reader focus to the new form.
    if (active && !wasActive.current) heading.current?.focus({ preventScroll: true });
    wasActive.current = active;
  }, [active]);
  const isLogin = id === 'login';
  return (
    <section
      inert={!active}
      data-active={active}
      className={`auth-pane auth-pane-${id} flex flex-col px-5 pb-8 pt-7 sm:px-8 lg:row-start-1 lg:min-h-dvh lg:py-10 ${isLogin ? 'lg:col-start-2' : 'lg:col-start-1'}`}
    >
      <Link to="/" className="hidden min-h-11 items-center gap-2 self-start text-sm font-medium text-muted transition hover:text-primary lg:inline-flex">
        <i className="fa-solid fa-arrow-left" /> Retour à la boutique
      </Link>
      <div className="auth-stagger mx-auto w-full max-w-md lg:my-auto">
        <div>
          <h1 ref={heading} tabIndex={-1} className="text-2xl font-bold outline-none sm:text-3xl">{title}</h1>
          <p className="mt-2 text-sm text-muted">{subtitle}</p>
        </div>
        <div className="mt-6">{children}</div>
        <p className="mt-6 text-center text-sm text-muted">
          {isLogin ? 'Pas de compte ?' : 'J’ai déjà un compte.'}{' '}
          <Link to={isLogin ? '/register' : '/login'} state={state} replace className="link inline-flex min-h-11 items-center gap-1.5 font-semibold">
            {isLogin ? 'S’inscrire' : 'Se connecter'} <i className={`fa-solid ${isLogin ? 'fa-arrow-right' : 'fa-arrow-left'} text-xs`} />
          </Link>
        </p>
      </div>
      <LegalLinks className="pt-6" />
    </section>
  );
}

/**
 * Shared screen of /login and /register: it stays mounted when the route changes, so the switch is animated.
 * Desktop: the photo panel slides over to the other half. Phone: the forms slide sideways under the banner.
 */
export function AuthSwitcher() {
  const { pathname } = useLocation();
  const mode = pathname.startsWith('/register') ? 'register' : 'login';
  // Entrance effects play on a switch only: on first load the form is there at once.
  const [previousMode, setPreviousMode] = useState(mode);
  const [switched, setSwitched] = useState(false);
  if (mode !== previousMode) {
    setPreviousMode(mode);
    setSwitched(true);
  }
  const { user } = useAuth();
  const target = useRedirectTarget();
  useDocumentTitle(mode === 'register' ? 'Créer un compte' : 'Connexion');
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [mode]);
  // Also covers a successful login / sign-up: the session appears and the visitor goes back where they were.
  if (user) return <Navigate to={target} replace />;
  const state = { from: target };

  return (
    <main data-mode={mode} data-switched={switched} className="auth-switch relative isolate flex min-h-dvh flex-col overflow-clip bg-obsidian lg:grid lg:grid-cols-2 lg:bg-white">
      <div className="auth-panel relative overflow-hidden bg-obsidian text-white lg:absolute lg:inset-y-0 lg:left-0 lg:z-20 lg:w-1/2">
        {/* Both photos stay mounted: they cross-fade while the panel travels. */}
        <div className="absolute inset-0 opacity-40 lg:opacity-70">
          {Object.entries(PANEL_PHOTOS).map(([id, [src, framing]]) => (
            <img key={id} src={src} alt="" data-active={mode === id} className={`auth-photo absolute inset-0 h-full w-full object-cover ${framing}`} />
          ))}
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-obsidian/60 to-primary/30 lg:via-obsidian/40" />
        <Arcs className="-right-20 -top-16 h-48 w-48 text-primary-light lg:-right-32 lg:top-1/4 lg:h-80 lg:w-80" />
        <Arcs className="-left-24 top-10 h-48 w-48 text-primary-light lg:-left-64 lg:top-1/3 lg:h-80 lg:w-80" />
        {/* Keeps the logo readable on both photos. */}
        <div className="absolute inset-x-0 top-0 hidden h-48 bg-gradient-to-b from-obsidian/70 to-transparent lg:block" />
        <div className="relative flex h-full flex-col px-4 pb-14 pt-4 sm:px-8 lg:max-h-dvh lg:p-12">
          <Link to="/" className="-ml-2 inline-flex min-h-11 items-center gap-2 self-start rounded-lg px-2 text-sm font-medium text-white/80 transition hover:text-white lg:hidden">
            <i className="fa-solid fa-arrow-left" /> Retour à la boutique
          </Link>
          <Link to="/" className="mt-4 self-center lg:mt-0 lg:self-start" aria-label="MeShop — accueil">
            <LogoImage className="h-16 lg:h-14" tagline />
          </Link>
          <div className="mt-auto hidden lg:grid">
            {Object.entries(PANEL_COPY).map(([id, copy]) => (
              <div key={id} data-active={mode === id} aria-hidden={mode !== id} className="auth-copy col-start-1 row-start-1 self-end">
                <p className="text-4xl font-extrabold leading-tight">{copy.title}</p>
                <ul className="mt-6 space-y-3 text-sm text-white/85">
                  {copy.points.map(([icon, label]) => (
                    <li key={icon} className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10">
                        <i className={`fa-solid ${icon}`} />
                      </span>
                      {label}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="relative isolate -mt-8 flex-1 overflow-clip rounded-t-3xl bg-white lg:contents">
        {/* Behind the forms; on desktop the photo panel covers the arcs of the side it is on. */}
        <Arcs className="-left-32 bottom-8 -z-10 h-56 w-56 text-primary-light/50 lg:-left-56 lg:bottom-auto lg:top-1/2 lg:h-80 lg:w-80" />
        <Arcs className="-right-32 top-24 -z-10 h-56 w-56 text-primary-light/50 lg:-right-52 lg:top-16 lg:h-80 lg:w-80" />
        <div className="px-5 pt-8 sm:px-8 lg:hidden">
          <AuthTabs mode={mode} state={state} />
        </div>
        <div className="relative lg:contents">
          <AuthPane id="login" mode={mode} state={state} title="Bon retour parmi nous" subtitle="Connectez-vous pour retrouver votre panier et vos commandes.">
            <LoginForm active={mode === 'login'} />
          </AuthPane>
          <AuthPane id="register" mode={mode} state={state} title="Créer mon compte" subtitle="Rejoignez MeShop et profitez de -10 % avec le code BIENVENUE10.">
            <RegisterForm active={mode === 'register'} />
          </AuthPane>
        </div>
      </div>
    </main>
  );
}

/**
 * Standalone screen for the password pages (no shop header, search or footer).
 * Phone: branded banner with the logo, then the form in a rounded sheet. Desktop: photo panel + form.
 */
function AuthShell({ title, subtitle, children }) {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  return (
    <main className="flex min-h-dvh flex-col bg-obsidian lg:grid lg:grid-cols-2 lg:bg-white">
      <div className="relative overflow-hidden bg-obsidian text-white lg:sticky lg:top-0 lg:h-dvh">
        <img src="/uploads/seed/hero-shopping.webp" alt="" className="absolute inset-0 h-full w-full object-cover object-[50%_75%] opacity-40 lg:object-center lg:opacity-70" />
        <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-obsidian/60 to-primary/30 lg:via-obsidian/40" />
        <Arcs className="-right-20 -top-16 h-48 w-48 text-primary-light lg:-right-32 lg:top-1/4 lg:h-80 lg:w-80" />
        <Arcs className="-left-24 top-10 h-48 w-48 text-primary-light lg:-left-64 lg:top-1/3 lg:h-80 lg:w-80" />
        <div className="relative flex h-full flex-col px-4 pb-14 pt-4 sm:px-8 lg:p-12">
          <Link to="/" className="-ml-2 inline-flex min-h-11 items-center gap-2 self-start rounded-lg px-2 text-sm font-medium text-white/80 transition hover:text-white lg:hidden">
            <i className="fa-solid fa-arrow-left" /> Retour à la boutique
          </Link>
          <Link to="/" className="mt-4 self-center lg:mt-0 lg:self-start" aria-label="MeShop — accueil">
            <LogoImage className="h-16 lg:h-14" tagline />
          </Link>
          <div className="mt-auto hidden lg:block">
            <p className="text-4xl font-extrabold leading-tight">
              Tombez amoureux du shopping avec <span className="text-primary-light">MeShop</span>
            </p>
            <ul className="mt-6 space-y-3 text-sm text-white/85">
              {BENEFITS.map(([icon, label]) => (
                <li key={icon} className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10">
                    <i className={`fa-solid ${icon}`} />
                  </span>
                  {label}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <div className="relative isolate -mt-8 flex flex-1 flex-col overflow-clip rounded-t-3xl bg-white px-5 pb-8 pt-8 sm:px-8 lg:mt-0 lg:rounded-none lg:py-12">
        <Arcs className="-right-32 top-24 -z-10 h-56 w-56 text-primary-light/50 lg:-right-52 lg:h-80 lg:w-80" />
        <Link to="/" className="mb-6 hidden min-h-11 items-center gap-2 self-start text-sm font-medium text-muted transition hover:text-primary lg:inline-flex">
          <i className="fa-solid fa-arrow-left" /> Retour à la boutique
        </Link>
        <div className="mx-auto w-full max-w-md lg:my-auto">
          <div className="animate-slide-up">
            <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
            {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
            <div className="mt-6">{children}</div>
          </div>
        </div>
        <LegalLinks className="mx-auto mt-auto pt-10 lg:mt-0" />
      </div>
    </main>
  );
}

/** Text input with a leading icon. */
function IconInput({ icon, className = '', ...rest }) {
  return (
    <span className="relative block">
      <i className={`fa-solid ${icon} pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-muted`} />
      <input className={`input h-[52px] !pl-11 ${className}`} required {...rest} />
    </span>
  );
}

function FormError({ error }) {
  if (!error) return null;
  return (
    <p className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
      <i className="fa-solid fa-circle-exclamation mt-0.5" /> {errorMessage(error)}
    </p>
  );
}

function PasswordInput({ value, onChange, autoComplete = 'current-password', ...rest }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <IconInput icon="fa-lock" type={show ? 'text' : 'password'} className="!pr-12" value={value} onChange={onChange} autoComplete={autoComplete} {...rest} />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 w-12 text-muted hover:text-primary" aria-label={show ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}>
        <i className={`fa-regular ${show ? 'fa-eye-slash' : 'fa-eye'}`} />
      </button>
    </div>
  );
}

function GoogleButton() {
  const { config } = useStore();
  const [googleLogin] = useGoogleLoginMutation();
  const notify = useToast();
  if (!config?.googleClientId) return null;
  return (
    <>
      <div className="my-6 flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-cloud" /> ou <span className="h-px flex-1 bg-cloud" />
      </div>
      <GoogleOAuthProvider clientId={config.googleClientId}>
        <div className="flex justify-center">
          <GoogleLogin
            locale="fr"
            width="360"
            text="continue_with"
            shape="pill"
            onSuccess={async ({ credential }) => {
              try {
                await googleLogin({ credential }).unwrap();
              } catch (err) {
                notify.error(errorMessage(err));
              }
            }}
            onError={() => notify.error('Connexion Google impossible')}
          />
        </div>
      </GoogleOAuthProvider>
    </>
  );
}

const useRedirectTarget = () => {
  const location = useLocation();
  return location.state?.from || '/';
};

function LoginForm({ active }) {
  const [form, setForm] = useState({ email: '', password: '' });
  const [login, { isLoading, error }] = useLoginMutation();

  const submit = async (e) => {
    e.preventDefault();
    try {
      await login(form).unwrap();
    } catch {
      /* error rendered below */
    }
  };

  return (
    <>
      <form onSubmit={submit} className="space-y-4">
        <FormError error={error} />
        <Field label="Email">
          <IconInput icon="fa-envelope" type="email" placeholder="vous@exemple.com" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </Field>
        <Field label="Mot de passe">
          <PasswordInput value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </Field>
        <div className="text-right">
          <Link to="/forgot-password" className="link text-sm">
            Mot de passe oublié ?
          </Link>
        </div>
        <LoadingButton className="btn-primary btn-lg w-full" loading={isLoading} loadingText="Connexion…" icon="fa-arrow-right-to-bracket">
          Se connecter
        </LoadingButton>
      </form>
      {active && <GoogleButton />}
    </>
  );
}

const PASSWORD_RULES = [
  [(p) => p.length >= 8, '8 caractères minimum'],
  [(p) => /[A-Za-z]/.test(p), 'Une lettre'],
  [(p) => /\d/.test(p), 'Un chiffre'],
];

// Extra criteria that only raise the strength score (not required to submit).
const BONUS_RULES = [(p) => p.length >= 12, (p) => /[A-Z]/.test(p) && /[a-z]/.test(p), (p) => /[^A-Za-z0-9]/.test(p)];
const STRENGTH = [
  { label: 'Trop faible', tone: 'danger' },
  { label: 'Faible', tone: 'danger' },
  { label: 'Moyen', tone: 'warning' },
  { label: 'Bon', tone: 'primary' },
  { label: 'Fort', tone: 'success' },
  { label: 'Excellent', tone: 'success' },
];

/** Password strength meter: required rules checklist + a bar scored on 6 criteria. */
function PasswordStrength({ password }) {
  const required = PASSWORD_RULES.filter(([test]) => test(password)).length;
  const bonus = required === PASSWORD_RULES.length ? BONUS_RULES.filter((t) => t(password)).length : 0;
  const score = password ? Math.min(5, required + bonus - (required < PASSWORD_RULES.length ? 1 : 0)) : 0;
  const level = STRENGTH[Math.max(0, score)];
  return (
    <div className="space-y-2" aria-live="polite">
      <ProgressBar value={password ? ((score + 1) / STRENGTH.length) * 100 : 0} tone={level.tone} size="sm" label="Robustesse du mot de passe" />
      {password && <p className="text-xs font-semibold">{level.label}</p>}
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {PASSWORD_RULES.map(([test, label]) => (
          <li key={label} className={`transition-colors ${test(password) ? 'text-emerald-700' : 'text-muted'}`}>
            <i key={String(test(password))} className={`fa-solid ${test(password) ? 'fa-circle-check animate-pop' : 'fa-circle'} mr-1`} />
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}

function RegisterForm({ active }) {
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [register, { isLoading, error }] = useRegisterMutation();
  const valid = PASSWORD_RULES.every(([test]) => test(form.password));

  const submit = async (e) => {
    e.preventDefault();
    try {
      await register(form).unwrap();
    } catch {
      /* error rendered below */
    }
  };

  return (
    <>
      <form onSubmit={submit} className="space-y-4">
        <FormError error={error} />
        <Field label="Nom complet">
          <IconInput icon="fa-user" placeholder="Prénom et nom" minLength={2} autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <Field label="Email">
          <IconInput icon="fa-envelope" type="email" placeholder="vous@exemple.com" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </Field>
        <Field label="Mot de passe">
          <PasswordInput autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </Field>
        <PasswordStrength password={form.password} />
        <LoadingButton className="btn-primary btn-lg w-full" loading={isLoading} loadingText="Création du compte…" disabled={!valid} icon="fa-user-plus">
          Créer mon compte
        </LoadingButton>
      </form>
      {active && <GoogleButton />}
    </>
  );
}

export function ForgotPassword() {
  useDocumentTitle('Mot de passe oublié');
  const [email, setEmail] = useState('');
  const [forgot, { isLoading, data, error }] = useForgotPasswordMutation();
  return (
    <AuthShell title="Mot de passe oublié" subtitle="Indiquez votre email, nous vous enverrons un lien de réinitialisation.">
      {data ? (
        <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800 animate-slide-up">
          <i className="fa-solid fa-envelope-circle-check mr-2 animate-pop" />
          {data.message}
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            forgot({ email });
          }}
          className="space-y-4"
        >
          <FormError error={error} />
          <Field label="Email">
            <IconInput icon="fa-envelope" type="email" placeholder="vous@exemple.com" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <LoadingButton className="btn-primary btn-lg w-full" loading={isLoading} loadingText="Envoi…" icon="fa-paper-plane">
            Envoyer le lien
          </LoadingButton>
        </form>
      )}
      <p className="mt-8 text-center text-sm">
        <Link to="/login" className="link">
          <i className="fa-solid fa-arrow-left" /> Retour à la connexion
        </Link>
      </p>
    </AuthShell>
  );
}

export function ResetPassword() {
  useDocumentTitle('Nouveau mot de passe');
  const { token } = useParams();
  const [password, setPassword] = useState('');
  const [reset, { isLoading, error }] = useResetPasswordMutation();
  const navigate = useNavigate();
  const notify = useToast();
  const valid = PASSWORD_RULES.every(([test]) => test(password));
  return (
    <AuthShell title="Choisir un nouveau mot de passe">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await reset({ token, password }).unwrap();
            notify.success('Mot de passe modifié, vous êtes connecté(e).');
            navigate('/account');
          } catch {
            /* error rendered below */
          }
        }}
        className="space-y-4"
      >
        <FormError error={error} />
        <Field label="Nouveau mot de passe" hint="8 caractères minimum, avec au moins une lettre et un chiffre.">
          <PasswordInput autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <PasswordStrength password={password} />
        <LoadingButton className="btn-primary btn-lg w-full" loading={isLoading} loadingText="Enregistrement…" disabled={!valid} icon="fa-key">
          Valider
        </LoadingButton>
      </form>
    </AuthShell>
  );
}
