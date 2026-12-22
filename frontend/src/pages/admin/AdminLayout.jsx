import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { LogoImage } from '../../components/ui';
import { useAuth, useLogout } from '../../hooks';

const NAV = [
  { to: '/admin', label: 'Tableau de bord', icon: 'fa-gauge-high', end: true },
  { to: '/admin/orders', label: 'Commandes', icon: 'fa-receipt' },
  { to: '/admin/products', label: 'Produits', icon: 'fa-shirt' },
  { to: '/admin/categories', label: 'Catégories', icon: 'fa-layer-group' },
  { to: '/admin/banners', label: 'Bannières', icon: 'fa-image' },
  { to: '/admin/coupons', label: 'Codes promo', icon: 'fa-ticket' },
  { to: '/admin/users', label: 'Clients', icon: 'fa-users' },
];

/** FR-6.1: admin portal shell (route guarded by AdminRoute). */
export default function AdminLayout() {
  const { user } = useAuth();
  const logout = useLogout();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const current = NAV.find((n) => (n.end ? pathname === n.to : pathname.startsWith(n.to)));

  const nav = (
    <nav className="flex flex-col gap-1 p-3" aria-label="Administration">
      {NAV.map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          end={n.end}
          onClick={() => setOpen(false)}
          className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition ${isActive ? 'bg-primary text-white' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
        >
          <i className={`fa-solid ${n.icon} w-5 text-center`} /> {n.label}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-cloud">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-obsidian lg:flex">
        <Link to="/" className="flex h-16 items-center px-6">
          <LogoImage className="h-6" />
          <span className="badge ml-2 bg-primary text-[10px] text-white">ADMIN</span>
        </Link>
        <div className="flex-1 overflow-y-auto">{nav}</div>
        <div className="border-t border-white/10 p-4 text-sm text-white/70">
          <p className="truncate font-medium text-white">{user.name}</p>
          <div className="mt-2 flex gap-3">
            <Link to="/" className="hover:text-white">
              <i className="fa-solid fa-store" /> Boutique
            </Link>
            <button onClick={logout} className="hover:text-white">
              <i className="fa-solid fa-arrow-right-from-bracket" /> Quitter
            </button>
          </div>
        </div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink/60" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-obsidian animate-slide-in">
            <div className="flex h-16 items-center justify-between px-4 text-white">
              <span className="flex items-center">
                <LogoImage className="h-6" />
                <span className="badge ml-2 bg-primary text-[10px] text-white">ADMIN</span>
              </span>
              <button onClick={() => setOpen(false)} className="h-11 w-11" aria-label="Fermer">
                <i className="fa-solid fa-xmark text-xl" />
              </button>
            </div>
            {nav}
            <Link to="/" className="mx-6 mt-4 block text-sm text-white/70">
              <i className="fa-solid fa-store" /> Retour à la boutique
            </Link>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-cloud bg-white px-4 lg:px-8">
          <button className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-cloud lg:hidden" onClick={() => setOpen(true)} aria-label="Menu">
            <i className="fa-solid fa-bars" />
          </button>
          <h1 className="text-lg font-bold">{current?.label || 'Administration'}</h1>
        </header>
        <main className="flex-1 p-4 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
