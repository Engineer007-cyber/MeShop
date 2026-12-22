import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';

// Showcase build (npm run build:vitrine): built-in demo data instead of the API.
const baseQuery =
  import.meta.env.VITE_DEMO === 'true'
    ? async (args) => (await import('../demo')).demoBaseQuery(args)
    : fetchBaseQuery({ baseUrl: '/api', credentials: 'include' });

const clean = (params = {}) =>
  Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));

/** Single RTK Query API slice for the whole MeShop REST API (SRS §6). */
export const api = createApi({
  reducerPath: 'api',
  baseQuery,
  tagTypes: ['Me', 'Product', 'Category', 'Banner', 'Cart', 'Order', 'Review', 'User', 'Coupon', 'Analytics'],
  endpoints: (b) => ({
    config: b.query({ query: () => '/config', keepUnusedDataFor: 3600 }),

    /* ---------- Auth ---------- */
    me: b.query({ query: () => '/auth/me', providesTags: ['Me'] }),
    login: b.mutation({ query: (body) => ({ url: '/auth/login', method: 'POST', body }) }),
    register: b.mutation({ query: (body) => ({ url: '/auth/register', method: 'POST', body }) }),
    googleLogin: b.mutation({ query: (body) => ({ url: '/auth/google', method: 'POST', body }) }),
    logout: b.mutation({ query: () => ({ url: '/auth/logout', method: 'POST' }) }),
    forgotPassword: b.mutation({ query: (body) => ({ url: '/auth/forgot-password', method: 'POST', body }) }),
    resetPassword: b.mutation({ query: ({ token, ...body }) => ({ url: `/auth/reset-password/${token}`, method: 'POST', body }) }),
    updateProfile: b.mutation({ query: (body) => ({ url: '/users/me', method: 'PUT', body }) }),
    changePassword: b.mutation({ query: (body) => ({ url: '/users/me/password', method: 'PUT', body }) }),
    addAddress: b.mutation({ query: (body) => ({ url: '/users/me/addresses', method: 'POST', body }) }),
    updateAddress: b.mutation({ query: ({ id, ...body }) => ({ url: `/users/me/addresses/${id}`, method: 'PUT', body }) }),
    deleteAddress: b.mutation({ query: (id) => ({ url: `/users/me/addresses/${id}`, method: 'DELETE' }) }),

    /* ---------- Catalog ---------- */
    products: b.query({ query: (params) => ({ url: '/products', params: clean(params) }), providesTags: ['Product'] }),
    suggest: b.query({ query: (q) => ({ url: '/products/suggest', params: { q } }) }),
    product: b.query({ query: (slug) => `/products/${slug}`, providesTags: ['Product'] }),
    reviews: b.query({ query: ({ id, page = 1 }) => ({ url: `/products/${id}/reviews`, params: { page } }), providesTags: ['Review'] }),
    addReview: b.mutation({
      query: ({ id, ...body }) => ({ url: `/products/${id}/reviews`, method: 'POST', body }),
      invalidatesTags: ['Review', 'Product'],
    }),
    deleteReview: b.mutation({ query: (id) => ({ url: `/reviews/${id}`, method: 'DELETE' }), invalidatesTags: ['Review', 'Product'] }),
    testimonials: b.query({ query: () => '/reviews/testimonials', providesTags: ['Review'] }),
    categories: b.query({ query: (params) => ({ url: '/categories', params: clean(params) }), providesTags: ['Category'] }),
    banners: b.query({ query: (params) => ({ url: '/banners', params: clean(params) }), providesTags: ['Banner'] }),
    subscribe: b.mutation({ query: (body) => ({ url: '/newsletter', method: 'POST', body }) }),

    /* ---------- Cart ---------- */
    cart: b.query({ query: () => '/cart', providesTags: ['Cart'] }),
    upsertCartItem: b.mutation({
      query: (body) => ({ url: '/cart', method: 'POST', body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled;
        dispatch(api.util.upsertQueryData('cart', undefined, data));
      },
    }),
    removeCartItem: b.mutation({
      query: ({ productId, variantSku }) => ({ url: `/cart/items/${productId}`, method: 'DELETE', params: clean({ variantSku }) }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled;
        dispatch(api.util.upsertQueryData('cart', undefined, data));
      },
    }),
    mergeCart: b.mutation({ query: (items) => ({ url: '/cart/merge', method: 'POST', body: { items } }), invalidatesTags: ['Cart'] }),
    // POST used as a query: real-time totals for guest carts and checkout options.
    quote: b.query({ query: (body) => ({ url: '/cart/quote', method: 'POST', body }), providesTags: ['Cart'] }),

    /* ---------- Orders & payments ---------- */
    createOrder: b.mutation({ query: (body) => ({ url: '/orders', method: 'POST', body }), invalidatesTags: ['Order', 'Product'] }),
    myOrders: b.query({ query: (params) => ({ url: '/orders/mine', params: clean(params) }), providesTags: ['Order'] }),
    order: b.query({ query: (id) => `/orders/${id}`, providesTags: ['Order'] }),
    cancelOrder: b.mutation({ query: (id) => ({ url: `/orders/${id}/cancel`, method: 'POST' }), invalidatesTags: ['Order', 'Product'] }),
    retryPayment: b.mutation({ query: (id) => ({ url: `/orders/${id}/pay`, method: 'POST' }) }),
    confirmMockPayment: b.mutation({ query: (id) => ({ url: `/payments/mock/${id}/confirm`, method: 'POST' }), invalidatesTags: ['Order', 'Cart'] }),
    verifyRazorpay: b.mutation({ query: (body) => ({ url: '/payments/razorpay/verify', method: 'POST', body }), invalidatesTags: ['Order', 'Cart'] }),

    /* ---------- Admin ---------- */
    analytics: b.query({ query: () => '/admin/analytics', providesTags: ['Analytics', 'Order', 'Product'] }),
    adminProducts: b.query({ query: (params) => ({ url: '/admin/products', params: clean(params) }), providesTags: ['Product'] }),
    adminProduct: b.query({ query: (id) => `/admin/products/${id}`, providesTags: ['Product'] }),
    createProduct: b.mutation({ query: (body) => ({ url: '/products', method: 'POST', body }), invalidatesTags: ['Product', 'Category'] }),
    updateProduct: b.mutation({ query: ({ id, ...body }) => ({ url: `/products/${id}`, method: 'PUT', body }), invalidatesTags: ['Product', 'Category'] }),
    deleteProduct: b.mutation({ query: (id) => ({ url: `/products/${id}`, method: 'DELETE' }), invalidatesTags: ['Product', 'Category'] }),
    createCategory: b.mutation({ query: (body) => ({ url: '/categories', method: 'POST', body }), invalidatesTags: ['Category'] }),
    updateCategory: b.mutation({ query: ({ id, ...body }) => ({ url: `/categories/${id}`, method: 'PUT', body }), invalidatesTags: ['Category'] }),
    deleteCategory: b.mutation({ query: (id) => ({ url: `/categories/${id}`, method: 'DELETE' }), invalidatesTags: ['Category'] }),
    createBanner: b.mutation({ query: (body) => ({ url: '/banners', method: 'POST', body }), invalidatesTags: ['Banner'] }),
    updateBanner: b.mutation({ query: ({ id, ...body }) => ({ url: `/banners/${id}`, method: 'PUT', body }), invalidatesTags: ['Banner'] }),
    deleteBanner: b.mutation({ query: (id) => ({ url: `/banners/${id}`, method: 'DELETE' }), invalidatesTags: ['Banner'] }),
    adminOrders: b.query({ query: (params) => ({ url: '/admin/orders', params: clean(params) }), providesTags: ['Order'] }),
    updateOrderStatus: b.mutation({
      query: ({ id, ...body }) => ({ url: `/admin/orders/${id}/status`, method: 'PATCH', body }),
      invalidatesTags: ['Order', 'Product'],
    }),
    assignTracking: b.mutation({ query: ({ id, ...body }) => ({ url: `/admin/orders/${id}/tracking`, method: 'PATCH', body }), invalidatesTags: ['Order'] }),
    batchOrderStatus: b.mutation({ query: (body) => ({ url: '/admin/orders/batch-status', method: 'PATCH', body }), invalidatesTags: ['Order', 'Product'] }),
    adminUsers: b.query({ query: (params) => ({ url: '/admin/users', params: clean(params) }), providesTags: ['User'] }),
    updateUser: b.mutation({ query: ({ id, ...body }) => ({ url: `/admin/users/${id}`, method: 'PATCH', body }), invalidatesTags: ['User'] }),
    deleteUser: b.mutation({ query: (id) => ({ url: `/admin/users/${id}`, method: 'DELETE' }), invalidatesTags: ['User'] }),
    coupons: b.query({ query: () => '/admin/coupons', providesTags: ['Coupon'] }),
    createCoupon: b.mutation({ query: (body) => ({ url: '/admin/coupons', method: 'POST', body }), invalidatesTags: ['Coupon'] }),
    updateCoupon: b.mutation({ query: ({ id, ...body }) => ({ url: `/admin/coupons/${id}`, method: 'PUT', body }), invalidatesTags: ['Coupon'] }),
    deleteCoupon: b.mutation({ query: (id) => ({ url: `/admin/coupons/${id}`, method: 'DELETE' }), invalidatesTags: ['Coupon'] }),
    uploadImages: b.mutation({
      query: ({ files, folder = 'products' }) => {
        const form = new FormData();
        [...files].forEach((f) => form.append('images', f));
        return { url: '/admin/uploads', method: 'POST', params: { folder }, body: form };
      },
    }),
  }),
});

export const {
  useConfigQuery,
  useMeQuery,
  useLoginMutation,
  useRegisterMutation,
  useGoogleLoginMutation,
  useLogoutMutation,
  useForgotPasswordMutation,
  useResetPasswordMutation,
  useUpdateProfileMutation,
  useChangePasswordMutation,
  useAddAddressMutation,
  useUpdateAddressMutation,
  useDeleteAddressMutation,
  useProductsQuery,
  useSuggestQuery,
  useProductQuery,
  useReviewsQuery,
  useAddReviewMutation,
  useDeleteReviewMutation,
  useTestimonialsQuery,
  useCategoriesQuery,
  useBannersQuery,
  useSubscribeMutation,
  useCartQuery,
  useUpsertCartItemMutation,
  useRemoveCartItemMutation,
  useMergeCartMutation,
  useQuoteQuery,
  useCreateOrderMutation,
  useMyOrdersQuery,
  useOrderQuery,
  useCancelOrderMutation,
  useRetryPaymentMutation,
  useConfirmMockPaymentMutation,
  useVerifyRazorpayMutation,
  useAnalyticsQuery,
  useAdminProductsQuery,
  useAdminProductQuery,
  useCreateProductMutation,
  useUpdateProductMutation,
  useDeleteProductMutation,
  useCreateCategoryMutation,
  useUpdateCategoryMutation,
  useDeleteCategoryMutation,
  useCreateBannerMutation,
  useUpdateBannerMutation,
  useDeleteBannerMutation,
  useAdminOrdersQuery,
  useUpdateOrderStatusMutation,
  useAssignTrackingMutation,
  useBatchOrderStatusMutation,
  useAdminUsersQuery,
  useUpdateUserMutation,
  useDeleteUserMutation,
  useCouponsQuery,
  useCreateCouponMutation,
  useUpdateCouponMutation,
  useDeleteCouponMutation,
  useUploadImagesMutation,
} = api;

/** Extracts a user-facing message from an RTK Query error. */
export const errorMessage = (err, fallback = 'Une erreur est survenue') =>
  err?.data?.message || (err?.status === 'FETCH_ERROR' ? 'Serveur injoignable' : fallback);
