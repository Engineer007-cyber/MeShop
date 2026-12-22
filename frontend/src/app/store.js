import { configureStore, createSlice, nanoid } from '@reduxjs/toolkit';
import { api } from './api';

/* ---------- Auth ---------- */
const authSlice = createSlice({
  name: 'auth',
  initialState: { user: null, initialized: false },
  reducers: {
    loggedOut: (state) => {
      state.user = null;
    },
  },
  extraReducers: (builder) => {
    const setUser = (state, { payload }) => {
      if (payload?.user) state.user = payload.user;
      state.initialized = true;
    };
    builder
      .addMatcher(api.endpoints.me.matchFulfilled, (state, { payload }) => {
        state.user = payload?.user ?? null;
        state.initialized = true;
      })
      .addMatcher(api.endpoints.me.matchRejected, (state) => {
        state.user = null;
        state.initialized = true;
      })
      .addMatcher(api.endpoints.login.matchFulfilled, setUser)
      .addMatcher(api.endpoints.register.matchFulfilled, setUser)
      .addMatcher(api.endpoints.googleLogin.matchFulfilled, setUser)
      .addMatcher(api.endpoints.resetPassword.matchFulfilled, setUser)
      .addMatcher(api.endpoints.updateProfile.matchFulfilled, setUser)
      .addMatcher(api.endpoints.changePassword.matchFulfilled, setUser)
      .addMatcher(api.endpoints.logout.matchFulfilled, (state) => {
        state.user = null;
      })
      .addMatcher(
        (action) =>
          api.endpoints.addAddress.matchFulfilled(action) ||
          api.endpoints.updateAddress.matchFulfilled(action) ||
          api.endpoints.deleteAddress.matchFulfilled(action),
        (state, { payload }) => {
          if (state.user) state.user.addresses = payload.addresses;
        }
      );
  },
});

/* ---------- Guest cart (FR-3.1: kept in localStorage until login) ---------- */
const GUEST_CART_KEY = 'meshop_guest_cart';

const loadGuestCart = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(GUEST_CART_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const sameLine = (a, productId, variantSku) => a.productId === productId && (a.variantSku || null) === (variantSku || null);

const guestCartSlice = createSlice({
  name: 'guestCart',
  initialState: { items: loadGuestCart() },
  reducers: {
    guestAdd: (state, { payload }) => {
      const { productId, variantSku = null, quantity = 1, max = 99 } = payload;
      const line = state.items.find((l) => sameLine(l, productId, variantSku));
      if (line) line.quantity = Math.min(max, line.quantity + quantity);
      else state.items.push({ productId, variantSku, quantity: Math.min(max, quantity) });
    },
    guestSet: (state, { payload }) => {
      const { productId, variantSku = null, quantity } = payload;
      const line = state.items.find((l) => sameLine(l, productId, variantSku));
      if (!line) return;
      if (quantity <= 0) state.items = state.items.filter((l) => l !== line);
      else line.quantity = quantity;
    },
    guestRemove: (state, { payload }) => {
      state.items = state.items.filter((l) => !sameLine(l, payload.productId, payload.variantSku));
    },
    guestClear: (state) => {
      state.items = [];
    },
  },
});

/* ---------- UI: toasts & drawers ---------- */
const uiSlice = createSlice({
  name: 'ui',
  initialState: { toasts: [], mobileNav: false, cartDrawer: false },
  reducers: {
    toast: {
      reducer: (state, { payload }) => {
        state.toasts.push(payload);
      },
      prepare: (message, type = 'success') => ({ payload: { id: nanoid(), message, type } }),
    },
    dismissToast: (state, { payload }) => {
      state.toasts = state.toasts.filter((t) => t.id !== payload);
    },
    setMobileNav: (state, { payload }) => {
      state.mobileNav = payload;
    },
    setCartDrawer: (state, { payload }) => {
      state.cartDrawer = payload;
    },
  },
});

export const { loggedOut } = authSlice.actions;
export const { guestAdd, guestSet, guestRemove, guestClear } = guestCartSlice.actions;
export const { toast, dismissToast, setMobileNav, setCartDrawer } = uiSlice.actions;

export const store = configureStore({
  reducer: {
    [api.reducerPath]: api.reducer,
    auth: authSlice.reducer,
    guestCart: guestCartSlice.reducer,
    ui: uiSlice.reducer,
  },
  middleware: (getDefault) => getDefault().concat(api.middleware),
});

store.subscribe(() => {
  try {
    localStorage.setItem(GUEST_CART_KEY, JSON.stringify(store.getState().guestCart.items));
  } catch {
    /* storage unavailable (private mode) */
  }
});
