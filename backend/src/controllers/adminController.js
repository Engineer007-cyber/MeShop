import { z } from 'zod';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Coupon, Order, ORDER_STATUSES, Product, Subscriber, User } from '../models/index.js';
import { changeOrderStatus } from '../services/orders.js';
import { storeImage } from '../services/images.js';
import { ApiError, asyncHandler, escapeRegex, parsePagination } from '../utils/http.js';

const PAID_REVENUE = { isPaid: true, orderStatus: { $ne: 'Cancelled' } };

// FR-6.2: metrics overview.
export const analytics = asyncHandler(async (_req, res) => {
  const now = new Date();
  const yearAgo = new Date(now.getFullYear(), now.getMonth() - 11, 1);
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const prevMonthAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);

  const [revenueAgg, totalOrders, totalCustomers, activeUsers, monthly, statusBreakdown, lowStock, recentOrders, topProducts, periodAgg] =
    await Promise.all([
      Order.aggregate([{ $match: PAID_REVENUE }, { $group: { _id: null, total: { $sum: '$totalPrice' }, count: { $sum: 1 } } }]),
      Order.countDocuments(),
      User.countDocuments({ role: 'customer' }),
      // Active = customers who signed up or logged in during the last 30 days.
      User.countDocuments({ role: 'customer', lastLoginAt: { $gte: monthAgo } }),
      Order.aggregate([
        { $match: { ...PAID_REVENUE, paidAt: { $gte: yearAgo } } },
        { $group: { _id: { y: { $year: '$paidAt' }, m: { $month: '$paidAt' } }, revenue: { $sum: '$totalPrice' }, orders: { $sum: 1 } } },
      ]),
      Order.aggregate([{ $group: { _id: '$orderStatus', count: { $sum: 1 } } }]),
      Product.find({ isActive: true, stockSKU: { $lte: env.lowStockThreshold } })
        .select('title slug stockSKU images variants.name variants.stock')
        .sort({ stockSKU: 1 })
        .limit(10),
      Order.find().sort({ createdAt: -1 }).limit(6).populate('user', 'name email').select('orderNumber totalPrice orderStatus isPaid createdAt user currency'),
      Product.find({ isActive: true }).sort({ sold: -1 }).limit(5).select('title slug sold images effectivePrice'),
      Order.aggregate([
        { $match: { ...PAID_REVENUE, paidAt: { $gte: prevMonthAgo } } },
        {
          $group: {
            _id: { $cond: [{ $gte: ['$paidAt', monthAgo] }, 'current', 'previous'] },
            revenue: { $sum: '$totalPrice' },
            orders: { $sum: 1 },
          },
        },
      ]),
    ]);

  // Fill the last 12 months, including months without sales.
  const byKey = new Map(monthly.map((m) => [`${m._id.y}-${m._id.m}`, m]));
  const monthlySales = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
    const hit = byKey.get(`${d.getFullYear()}-${d.getMonth() + 1}`);
    return {
      month: d.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' }),
      revenue: Math.round((hit?.revenue || 0) * 100) / 100,
      orders: hit?.orders || 0,
    };
  });

  const period = Object.fromEntries(periodAgg.map((p) => [p._id, p]));
  const pct = (cur, prev) => (prev ? Math.round(((cur - prev) / prev) * 1000) / 10 : null);

  res.json({
    currency: env.currency,
    totals: {
      revenue: Math.round((revenueAgg[0]?.total || 0) * 100) / 100,
      paidOrders: revenueAgg[0]?.count || 0,
      orders: totalOrders,
      customers: totalCustomers,
      activeUsers,
      revenueTrend: pct(period.current?.revenue || 0, period.previous?.revenue || 0),
      ordersTrend: pct(period.current?.orders || 0, period.previous?.orders || 0),
    },
    monthlySales,
    statusBreakdown: ORDER_STATUSES.map((s) => ({ status: s, count: statusBreakdown.find((b) => b._id === s)?.count || 0 })),
    lowStock,
    lowStockThreshold: env.lowStockThreshold,
    recentOrders,
    topProducts,
  });
});

/* ---------- Orders (FR-5.3) ---------- */

export const listOrders = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 20 });
  const filter = {};
  if (ORDER_STATUSES.includes(req.query.status)) filter.orderStatus = req.query.status;
  if (req.query.paid === 'true') filter.isPaid = true;
  if (req.query.paid === 'false') filter.isPaid = false;
  if (req.query.q) {
    const rx = { $regex: escapeRegex(req.query.q), $options: 'i' };
    const users = await User.find({ $or: [{ email: rx }, { name: rx }] }).select('_id').limit(50);
    filter.$or = [{ orderNumber: rx }, { trackingNumber: rx }, { user: { $in: users.map((u) => u._id) } }];
  }
  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('user', 'name email').select('-invoicePath'),
    Order.countDocuments(filter),
  ]);
  res.json({ orders, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

export const statusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  note: z.string().max(300).optional(),
  carrier: z.string().trim().max(60).optional(),
  trackingNumber: z.string().trim().max(80).optional(),
});

export const updateOrderStatus = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw ApiError.notFound('Commande introuvable');
  const { status, ...rest } = req.body;
  await changeOrderStatus(order, status, rest);
  res.json({ order });
});

export const trackingSchema = z.object({
  carrier: z.string().trim().min(1, 'Transporteur requis').max(60),
  trackingNumber: z.string().trim().min(3, 'Numéro de suivi requis').max(80),
  markShipped: z.boolean().optional(),
});

export const assignTracking = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw ApiError.notFound('Commande introuvable');
  const { carrier, trackingNumber, markShipped } = req.body;
  if (markShipped && order.orderStatus === 'Processing') {
    await changeOrderStatus(order, 'Shipped', { carrier, trackingNumber, note: `Expédiée via ${carrier}` });
  } else {
    order.carrier = carrier;
    order.trackingNumber = trackingNumber;
    await order.save();
  }
  res.json({ order });
});

export const batchSchema = z.object({
  ids: z.array(z.string().refine((v) => mongoose.isValidObjectId(v))).min(1).max(200),
  status: z.enum(ORDER_STATUSES),
});

export const batchUpdateStatus = asyncHandler(async (req, res) => {
  const orders = await Order.find({ _id: { $in: req.body.ids } });
  const results = { updated: 0, failed: [] };
  for (const order of orders) {
    try {
      await changeOrderStatus(order, req.body.status, { note: 'Mise à jour groupée' });
      results.updated += 1;
    } catch (err) {
      results.failed.push({ id: order._id, orderNumber: order.orderNumber, reason: err.message });
    }
  }
  res.json(results);
});

/* ---------- Customers (FR-6.3) ---------- */

export const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 20 });
  const filter = {};
  if (req.query.q) {
    const rx = { $regex: escapeRegex(req.query.q), $options: 'i' };
    filter.$or = [{ name: rx }, { email: rx }];
  }
  if (['customer', 'admin'].includes(req.query.role)) filter.role = req.query.role;
  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);
  const stats = await Order.aggregate([
    { $match: { user: { $in: users.map((u) => u._id) }, ...PAID_REVENUE } },
    { $group: { _id: '$user', orders: { $sum: 1 }, spent: { $sum: '$totalPrice' } } },
  ]);
  const byUser = new Map(stats.map((s) => [String(s._id), s]));
  res.json({
    users: users.map((u) => ({ ...u.toJSON(), orders: byUser.get(String(u._id))?.orders || 0, spent: byUser.get(String(u._id))?.spent || 0 })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
});

export const userUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  role: z.enum(['customer', 'admin']).optional(),
  isActive: z.boolean().optional(),
});

export const updateUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('Utilisateur introuvable');
  if (user._id.equals(req.user._id) && (req.body.role === 'customer' || req.body.isActive === false)) {
    throw ApiError.badRequest('Vous ne pouvez pas retirer vos propres droits');
  }
  user.set(req.body);
  await user.save();
  res.json({ user });
});

export const deleteUser = asyncHandler(async (req, res) => {
  if (req.params.id === String(req.user._id)) throw ApiError.badRequest('Impossible de supprimer votre propre compte');
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('Utilisateur introuvable');
  // Keep order history consistent: customers with orders are deactivated instead of deleted.
  if (await Order.exists({ user: user._id })) {
    user.isActive = false;
    await user.save();
    return res.json({ message: 'Compte désactivé (commandes existantes)' });
  }
  await user.deleteOne();
  res.json({ message: 'Utilisateur supprimé' });
});

/* ---------- Coupons ---------- */

export const couponSchema = z.object({
  code: z.string().trim().min(3).max(40),
  type: z.enum(['percent', 'fixed']),
  value: z.coerce.number().min(0),
  minAmount: z.coerce.number().min(0).optional(),
  expiresAt: z.coerce.date().optional().nullable(),
  usageLimit: z.coerce.number().int().min(1).optional().nullable(),
  isActive: z.boolean().optional(),
});

export const listCoupons = asyncHandler(async (_req, res) => {
  res.json({ coupons: await Coupon.find().sort({ createdAt: -1 }) });
});

export const createCoupon = asyncHandler(async (req, res) => {
  if (req.body.type === 'percent' && req.body.value > 100) throw ApiError.badRequest('Pourcentage maximum : 100');
  const coupon = await Coupon.create({ ...req.body, expiresAt: req.body.expiresAt || undefined, usageLimit: req.body.usageLimit || undefined });
  res.status(201).json({ coupon });
});

export const updateCoupon = asyncHandler(async (req, res) => {
  if (req.body.type === 'percent' && req.body.value > 100) throw ApiError.badRequest('Pourcentage maximum : 100');
  const coupon = await Coupon.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after', runValidators: true });
  if (!coupon) throw ApiError.notFound('Coupon introuvable');
  res.json({ coupon });
});

export const deleteCoupon = asyncHandler(async (req, res) => {
  await Coupon.findByIdAndDelete(req.params.id);
  res.json({ message: 'Coupon supprimé' });
});

/* ---------- Uploads ---------- */

export const uploadImages = asyncHandler(async (req, res) => {
  if (!req.files?.length) throw ApiError.badRequest('Aucune image reçue');
  const folder = ['products', 'banners', 'categories'].includes(req.query.folder) ? req.query.folder : 'products';
  const urls = await Promise.all(req.files.map((f) => storeImage(f.buffer, { folder })));
  res.status(201).json({ urls });
});

/* ---------- Newsletter (public) ---------- */

export const subscribeSchema = z.object({ email: z.string().trim().toLowerCase().email('Email invalide') });

export const subscribe = asyncHandler(async (req, res) => {
  await Subscriber.updateOne({ email: req.body.email }, { $setOnInsert: { email: req.body.email } }, { upsert: true });
  res.status(201).json({ message: 'Merci ! Vous êtes inscrit(e) à la newsletter.' });
});

export const listSubscribers = asyncHandler(async (_req, res) => {
  res.json({ subscribers: await Subscriber.find().sort({ createdAt: -1 }).limit(500) });
});
