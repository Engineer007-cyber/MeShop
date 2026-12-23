import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  api,
  errorMessage,
  useCartQuery,
  useConfigQuery,
  useLogoutMutation,
  useQuoteQuery,
  useRemoveCartItemMutation,
  useUpsertCartItemMutation,
} from '../app/api';
import { guestAdd, guestRemove, guestSet, toast } from '../app/store';
import { formatMoney } from '../utils/format';

export const useAuth = () => useSelector((s) => s.auth);

export function useToast() {
  const dispatch = useDispatch();
  return useMemo(
    () => ({
      success: (m) => dispatch(toast(m, 'success')),
      error: (m) => dispatch(toast(m, 'error')),
      info: (m) => dispatch(toast(m, 'info')),
    }),
    [dispatch]
  );
}

/** Store configuration (currency, gateways...) and a bound money formatter. */
export function useStore() {
  const { data } = useConfigQuery();
  const currency = data?.currency || 'XAF';
  const money = useCallback((n) => formatMoney(n, currency), [currency]);
  return { config: data, currency, money };
}

const EMPTY_CART = { lines: [], issues: [], itemsCount: 0, itemsPrice: 0, discountPrice: 0, shippingPrice: 0, taxPrice: 0, totalPrice: 0 };

/**
 * Unified cart: server cart for logged-in customers, localStorage cart priced
 * by the API for guests. Exposes the same shape and actions in both cases.
 */
export function useCart() {
  const dispatch = useDispatch();
  const notify = useToast();
  const { user } = useAuth();
  const guestItems = useSelector((s) => s.guestCart.items);

  const server = useCartQuery(undefined, { skip: !user });
  const guest = useQuoteQuery({ items: guestItems }, { skip: Boolean(user) || guestItems.length === 0 });
  const [upsert, upsertState] = useUpsertCartItemMutation();
  const [removeItem] = useRemoveCartItemMutation();

  const cart = user ? server.data || EMPTY_CART : guestItems.length ? guest.data || EMPTY_CART : EMPTY_CART;
  const count = user ? cart.itemsCount : guestItems.reduce((s, i) => s + i.quantity, 0);

  const add = useCallback(
    async ({ productId, variantSku = null, quantity = 1, max = 99, title }) => {
      try {
        if (user) await upsert({ productId, variantSku, quantity, mode: 'add' }).unwrap();
        else dispatch(guestAdd({ productId, variantSku, quantity, max }));
        notify.success(`${title || 'Article'} ajouté au panier`);
        return true;
      } catch (err) {
        notify.error(errorMessage(err));
        return false;
      }
    },
    [user, upsert, dispatch, notify]
  );

  const setQuantity = useCallback(
    async (line, quantity) => {
      try {
        if (user) await upsert({ productId: line.productId, variantSku: line.variantSku, quantity, mode: 'set' }).unwrap();
        else dispatch(guestSet({ productId: line.productId, variantSku: line.variantSku, quantity }));
      } catch (err) {
        notify.error(errorMessage(err));
      }
    },
    [user, upsert, dispatch, notify]
  );

  const remove = useCallback(
    async (line) => {
      if (user) await removeItem({ productId: line.productId, variantSku: line.variantSku });
      else dispatch(guestRemove({ productId: line.productId, variantSku: line.variantSku }));
    },
    [user, removeItem, dispatch]
  );

  return {
    cart,
    count,
    isLoading: user ? server.isLoading : guest.isLoading,
    isUpdating: upsertState.isLoading || (user ? server.isFetching : guest.isFetching),
    add,
    setQuantity,
    remove,
  };
}

export function useLogout() {
  const dispatch = useDispatch();
  const [logout] = useLogoutMutation();
  return useCallback(async () => {
    await logout();
    // Drop every cached private query (cart, orders, admin data).
    dispatch(api.util.resetApiState());
  }, [logout, dispatch]);
}

export function useDebounce(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

/** Remaining time until a date, refreshed every second. */
export function useCountdown(target) {
  const end = target ? new Date(target).getTime() : 0;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!end) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [end]);
  const diff = Math.max(0, end - now);
  return {
    done: diff === 0,
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff / 3600000) % 24),
    minutes: Math.floor((diff / 60000) % 60),
    seconds: Math.floor((diff / 1000) % 60),
  };
}

export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | MeShop` : 'MeShop — Tombez amoureux du shopping';
  }, [title]);
}
