import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useMeQuery, useMergeCartMutation } from './app/api';
import { guestClear } from './app/store';
import Layout, { Toasts } from './components/Layout';
import { LoadingLogo, PageLoader } from './components/ui';
import { useAuth } from './hooks';
import Home from './pages/Home';
import Shop from './pages/Shop';
import ProductDetail from './pages/ProductDetail';
import Cart from './pages/Cart';
import { AuthSwitcher, ForgotPassword, ResetPassword } from './pages/Auth';
import StaticPage, { NotFound } from './pages/StaticPage';

// Checkout, account and admin are split into separate chunks (NFR-1.2 load time).
const Checkout = lazy(() => import('./pages/Checkout'));
const CheckoutPages = lazy(() => import('./pages/CheckoutResult').then((m) => ({ default: m.CheckoutRouter })));
const Account = lazy(() => import('./pages/Account').then((m) => ({ default: m.AccountRouter })));
const OrderDetail = lazy(() => import('./pages/Account').then((m) => ({ default: m.OrderDetail })));
const Admin = lazy(() => import('./pages/admin/AdminRouter'));

/** Restores the session from the HttpOnly cookie and merges the guest cart at login (FR-3.1). */
function SessionSync() {
  useMeQuery();
  const { user } = useAuth();
  const guestItems = useSelector((s) => s.guestCart.items);
  const [merge] = useMergeCartMutation();
  const dispatch = useDispatch();
  const merging = useRef(false);

  useEffect(() => {
    if (!user || !guestItems.length || merging.current) return;
    merging.current = true;
    merge(guestItems.map(({ productId, variantSku, quantity }) => ({ productId, variantSku, quantity })))
      .unwrap()
      .catch(() => {})
      .finally(() => {
        // Cleared even on failure so the checkout never waits on a merge that will not happen.
        dispatch(guestClear());
        merging.current = false;
      });
  }, [user, guestItems, merge, dispatch]);
  return null;
}

const SPLASH_MIN_MS = 2000;
const VISITED_KEY = 'meshop_visited';
function isFirstVisit() {
  try {
    return !localStorage.getItem(VISITED_KEY);
  } catch {
    return false; // storage blocked: never slow the visitor down
  }
}

/**
 * Covers the page while the session is being restored; pages load underneath.
 * On the very first visit it stays at least SPLASH_MIN_MS so the logo can be seen.
 */
function SplashScreen() {
  const { initialized } = useAuth();
  const [holding, setHolding] = useState(isFirstVisit);
  useEffect(() => {
    if (!holding) return undefined;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(VISITED_KEY, '1');
      } catch { /* storage blocked */ }
      setHolding(false);
    }, SPLASH_MIN_MS);
    return () => clearTimeout(timer);
  }, [holding]);
  if (initialized && !holding) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-obsidian" role="status" aria-label="Chargement de MeShop">
      <LoadingLogo className="h-64 w-64" />
    </div>
  );
}

function RequireAuth({ admin = false }) {
  const { user, initialized } = useAuth();
  const location = useLocation();
  if (!initialized) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (admin && user.role !== 'admin') return <Navigate to="/" replace />;
  return <Outlet />;
}

function ProductRoute() {
  const { slug } = useParams();
  return <ProductDetail key={slug} />;
}

export default function App() {
  return (
    <>
      <SessionSync />
      <SplashScreen />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Auth screens stand alone: no shop header, search bar or footer. */}
          {/* One shared element: it survives the login <-> register change, which lets the panel slide. */}
          <Route element={<AuthSwitcher />}>
            <Route path="login" element={null} />
            <Route path="register" element={null} />
          </Route>
          <Route path="forgot-password" element={<ForgotPassword />} />
          <Route path="reset-password/:token" element={<ResetPassword />} />
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="shop" element={<Shop />} />
            <Route path="product/:slug" element={<ProductRoute />} />
            <Route path="cart" element={<Cart />} />
            <Route path="page/:slug" element={<StaticPage />} />
            <Route element={<RequireAuth />}>
              <Route path="checkout" element={<Checkout />} />
              <Route path="checkout/*" element={<CheckoutPages />} />
              <Route path="account/*" element={<Account />} />
              <Route path="orders/:id" element={<OrderDetail />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route element={<RequireAuth admin />}>
            <Route path="admin/*" element={<Admin />} />
          </Route>
        </Routes>
      </Suspense>
      <Toasts />
    </>
  );
}
