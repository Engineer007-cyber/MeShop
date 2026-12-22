import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { protect, optionalAuth, adminOnly } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ApiError } from '../utils/http.js';
import { availableGateways } from '../services/payments.js';
import { SHIPPING_METHODS } from '../services/pricing.js';
import * as auth from '../controllers/authController.js';
import * as catalog from '../controllers/catalogController.js';
import * as cart from '../controllers/cartController.js';
import * as orders from '../controllers/orderController.js';
import * as payments from '../controllers/paymentController.js';
import * as admin from '../controllers/adminController.js';

const router = Router();

// Stricter limiter for credential endpoints (brute-force protection).
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.isProd ? 20 : 200,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Trop de tentatives, réessayez plus tard.' },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 8 },
  fileFilter: (_req, file, cb) =>
    /^image\/(jpeg|png|webp|gif|avif)$/.test(file.mimetype) ? cb(null, true) : cb(ApiError.badRequest('Format d’image non supporté')),
});

/* Public store configuration for the SPA */
router.get('/config', (_req, res) =>
  res.json({
    currency: env.currency,
    taxRate: env.taxRate,
    freeShippingThreshold: env.freeShippingThreshold,
    shippingMethods: Object.entries(SHIPPING_METHODS).map(([id, m]) => ({ id, label: m.label, price: m.price() })),
    gateways: availableGateways(),
    googleClientId: env.googleClientId || null,
    lowStockThreshold: env.lowStockThreshold,
  })
);
router.get('/health', (_req, res) => res.json({ status: 'ok', uptime: process.uptime() }));

/* Auth & profile */
router.post('/auth/register', authLimiter, validate(auth.schemas.register), auth.register);
router.post('/auth/login', authLimiter, validate(auth.schemas.login), auth.login);
router.post('/auth/google', authLimiter, validate(auth.schemas.google), auth.googleLogin);
router.post('/auth/logout', auth.logout);
router.post('/auth/forgot-password', authLimiter, validate(auth.schemas.forgot), auth.forgotPassword);
router.post('/auth/reset-password/:token', authLimiter, validate(auth.schemas.reset), auth.resetPassword);
router.get('/auth/me', optionalAuth, auth.me); // { user: null } for guests
router.put('/users/me', protect, validate(auth.schemas.profile), auth.updateProfile);
router.put('/users/me/password', protect, validate(auth.schemas.changePassword), auth.changePassword);
router.post('/users/me/addresses', protect, validate(auth.schemas.address), auth.addAddress);
router.put('/users/me/addresses/:addressId', protect, validate(auth.schemas.address), auth.updateAddress);
router.delete('/users/me/addresses/:addressId', protect, auth.deleteAddress);

/* Catalog */
router.get('/products', catalog.listProducts);
router.get('/products/suggest', catalog.suggest);
router.get('/products/:slug', catalog.getProduct);
router.post('/products', protect, adminOnly, validate(catalog.productSchema), catalog.createProduct);
router.put('/products/:id', protect, adminOnly, validate(catalog.productSchema), catalog.updateProduct);
router.delete('/products/:id', protect, adminOnly, catalog.deleteProduct);

router.get('/products/:id/reviews', catalog.listReviews);
router.post('/products/:id/reviews', protect, validate(catalog.reviewSchema), catalog.upsertReview);
router.delete('/reviews/:reviewId', protect, catalog.deleteReview);
router.get('/reviews/testimonials', catalog.testimonials);

router.get('/categories', optionalAuth, catalog.listCategories);
router.post('/categories', protect, adminOnly, validate(catalog.categorySchema), catalog.createCategory);
router.put('/categories/:id', protect, adminOnly, validate(catalog.categorySchema), catalog.updateCategory);
router.delete('/categories/:id', protect, adminOnly, catalog.deleteCategory);

router.get('/banners', optionalAuth, catalog.listBanners);
router.post('/banners', protect, adminOnly, validate(catalog.bannerSchema), catalog.createBanner);
router.put('/banners/:id', protect, adminOnly, validate(catalog.bannerSchema), catalog.updateBanner);
router.delete('/banners/:id', protect, adminOnly, catalog.deleteBanner);

router.post('/newsletter', validate(admin.subscribeSchema), admin.subscribe);

/* Cart */
router.get('/cart', protect, cart.getCart);
router.post('/cart', protect, validate(cart.schemas.item), cart.upsertItem);
router.delete('/cart', protect, cart.clearCart);
router.delete('/cart/items/:productId', protect, cart.removeItem);
router.post('/cart/merge', protect, validate(cart.schemas.merge), cart.mergeCart);
router.post('/cart/quote', optionalAuth, validate(cart.schemas.quote), cart.quote);

/* Orders & payments */
router.post('/orders', protect, validate(orders.createOrderSchema), orders.createOrder);
router.get('/orders/mine', protect, orders.myOrders);
router.get('/orders/:id', protect, orders.getOrder);
router.get('/orders/:id/invoice', protect, orders.downloadInvoice);
router.post('/orders/:id/cancel', protect, orders.cancelMyOrder);
router.post('/orders/:id/pay', protect, orders.retryPayment);
router.post('/payments/mock/:id/confirm', protect, orders.confirmMockPayment);
router.post('/payments/razorpay/verify', protect, validate(payments.razorpayVerifySchema), payments.verifyRazorpay);
// POST /api/payments/webhook is mounted in app.js with a raw body parser.

/* Admin (FR-6) */
const adminRouter = Router();
adminRouter.use(protect, adminOnly);
adminRouter.get('/analytics', admin.analytics);
adminRouter.get('/products', catalog.adminListProducts);
adminRouter.get('/products/:id', catalog.adminGetProduct);
adminRouter.get('/orders', admin.listOrders);
adminRouter.patch('/orders/batch-status', validate(admin.batchSchema), admin.batchUpdateStatus);
adminRouter.patch('/orders/:id/status', validate(admin.statusSchema), admin.updateOrderStatus);
adminRouter.patch('/orders/:id/tracking', validate(admin.trackingSchema), admin.assignTracking);
adminRouter.get('/users', admin.listUsers);
adminRouter.patch('/users/:id', validate(admin.userUpdateSchema), admin.updateUser);
adminRouter.delete('/users/:id', admin.deleteUser);
adminRouter.get('/coupons', admin.listCoupons);
adminRouter.post('/coupons', validate(admin.couponSchema), admin.createCoupon);
adminRouter.put('/coupons/:id', validate(admin.couponSchema), admin.updateCoupon);
adminRouter.delete('/coupons/:id', admin.deleteCoupon);
adminRouter.get('/subscribers', admin.listSubscribers);
adminRouter.post('/uploads', upload.array('images', 8), admin.uploadImages);
router.use('/admin', adminRouter);

export default router;
