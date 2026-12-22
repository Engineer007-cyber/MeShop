import fs from 'node:fs';
import { z } from 'zod';
import { Cart, Order } from '../models/index.js';
import { quoteCart } from '../services/pricing.js';
import { reserveStock, releaseStock, restockItems, changeOrderStatus, markOrderPaid } from '../services/orders.js';
import { availableGateways, initPayment } from '../services/payments.js';
import { generateInvoice } from '../services/invoice.js';
import { ApiError, asyncHandler, parsePagination } from '../utils/http.js';
import { toRawItems } from './cartController.js';

export const createOrderSchema = z.object({
  addressId: z.string().optional(),
  shippingAddress: z
    .object({
      fullName: z.string().trim().min(2, 'Nom requis').max(80),
      phone: z.string().trim().max(30).optional(),
      street: z.string().trim().min(3, 'Adresse requise').max(200),
      city: z.string().trim().min(1, 'Ville requise').max(80),
      state: z.string().trim().max(80).optional(),
      postalCode: z.string().trim().min(2, 'Code postal requis').max(20),
      country: z.string().trim().min(2, 'Pays requis').max(80),
    })
    .optional(),
  saveAddress: z.boolean().optional(),
  shippingMethod: z.enum(['standard', 'express']).default('standard'),
  paymentMethod: z.enum(['Stripe', 'Razorpay', 'Mock']),
  couponCode: z.string().trim().max(40).optional().nullable(),
});

/**
 * POST /api/orders — FR-3.3: validates address, shipping and payment choice,
 * prices the server-side cart, reserves stock and initializes the payment.
 */
export const createOrder = asyncHandler(async (req, res) => {
  const { addressId, shippingMethod, paymentMethod, couponCode, saveAddress } = req.body;
  if (!availableGateways()[paymentMethod]) throw ApiError.badRequest('Moyen de paiement indisponible');

  let address = req.body.shippingAddress;
  if (addressId) {
    const saved = req.user.addresses.id(addressId);
    if (!saved) throw ApiError.badRequest('Adresse introuvable');
    address = { ...saved.toObject(), fullName: saved.fullName || req.user.name };
    delete address._id;
    delete address.isDefault;
  }
  if (!address) throw ApiError.badRequest('Adresse de livraison requise');

  const cart = await Cart.findOne({ user: req.user._id });
  if (!cart?.items.length) throw ApiError.badRequest('Votre panier est vide');

  const quote = await quoteCart(toRawItems(cart), { couponCode, shippingMethod, strict: true });
  const orderItems = quote.lines.map((l) => ({
    product: l.productId,
    title: l.title,
    slug: l.slug,
    variantSku: l.variantSku,
    variantName: l.variantName,
    quantity: l.quantity,
    price: l.unitPrice,
    image: l.image,
  }));

  await reserveStock(orderItems);

  const order = new Order({
    user: req.user._id,
    orderItems,
    shippingAddress: address,
    shippingMethod: quote.shippingMethod,
    paymentMethod,
    currency: quote.currency,
    itemsPrice: quote.itemsPrice,
    discountPrice: quote.discountPrice,
    couponCode: quote.couponCode || undefined,
    taxPrice: quote.taxPrice,
    shippingPrice: quote.shippingPrice,
    totalPrice: quote.totalPrice,
    statusHistory: [{ status: 'Pending', note: 'Commande créée' }],
  });

  try {
    await order.save();
    const { gatewayRef, client } = await initPayment(order, req.user);
    order.gatewayRef = gatewayRef;
    await order.save();

    if (saveAddress && req.body.shippingAddress) {
      const exists = req.user.addresses.some((a) => a.street === address.street && a.postalCode === address.postalCode);
      if (!exists && req.user.addresses.length < 10) {
        req.user.addresses.push({ ...address, isDefault: req.user.addresses.length === 0 });
        await req.user.save();
      }
    }

    res.status(201).json({ order, payment: client });
  } catch (err) {
    // Order save or payment initialization failed: undo the reservation so stock isn't locked.
    if (!order.isNew) {
      order.orderStatus = 'Cancelled';
      order.statusHistory.push({ status: 'Cancelled', note: 'Initialisation du paiement échouée' });
      await order.save().catch(() => {});
      await releaseStock(order);
    } else {
      await restockItems(orderItems);
    }
    throw err;
  }
});

export const myOrders = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 10 });
  const filter = { user: req.user._id };
  if (req.query.status === 'active') filter.orderStatus = { $in: ['Pending', 'Processing', 'Shipped'] };
  if (req.query.status === 'past') filter.orderStatus = { $in: ['Delivered', 'Cancelled'] };
  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).select('-invoicePath'),
    Order.countDocuments(filter),
  ]);
  res.json({ orders, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

async function loadOwnedOrder(req) {
  const order = await Order.findById(req.params.id).populate('user', 'name email');
  if (!order) throw ApiError.notFound('Commande introuvable');
  if (!order.user._id.equals(req.user._id) && req.user.role !== 'admin') throw ApiError.notFound('Commande introuvable');
  return order;
}

export const getOrder = asyncHandler(async (req, res) => {
  const order = await loadOwnedOrder(req);
  const json = order.toObject();
  delete json.invoicePath;
  res.json({ order: json, hasInvoice: Boolean(order.invoiceNumber) });
});

export const downloadInvoice = asyncHandler(async (req, res) => {
  const order = await loadOwnedOrder(req);
  if (!order.isPaid) throw ApiError.badRequest('Facture disponible après paiement');
  if (!order.invoicePath || !fs.existsSync(order.invoicePath)) {
    const { invoiceNumber, filePath } = await generateInvoice(order, order.user);
    order.invoiceNumber = invoiceNumber;
    order.invoicePath = filePath;
    await order.save();
  }
  res.download(order.invoicePath, `${order.invoiceNumber}.pdf`);
});

// Customers may cancel their own order until it ships.
export const cancelMyOrder = asyncHandler(async (req, res) => {
  const order = await loadOwnedOrder(req);
  if (!['Pending', 'Processing'].includes(order.orderStatus)) {
    throw ApiError.badRequest('Cette commande ne peut plus être annulée');
  }
  await changeOrderStatus(order, 'Cancelled', { note: 'Annulée par le client' });
  res.json({ order });
});

/** Re-initializes payment for a still-pending order (e.g. after cancelling Stripe Checkout). */
export const retryPayment = asyncHandler(async (req, res) => {
  const order = await loadOwnedOrder(req);
  if (order.isPaid || order.orderStatus !== 'Pending') throw ApiError.badRequest('Commande non payable');
  const { gatewayRef, client } = await initPayment(order, req.user);
  order.gatewayRef = gatewayRef;
  await order.save();
  res.json({ payment: client });
});

// Development-only simulated gateway confirmation.
export const confirmMockPayment = asyncHandler(async (req, res) => {
  const order = await loadOwnedOrder(req);
  if (order.paymentMethod !== 'Mock' || !availableGateways().Mock) throw ApiError.badRequest('Non disponible');
  const updated = await markOrderPaid(order._id, {
    id: `mock_pay_${Date.now()}`,
    status: 'succeeded',
    updateTime: new Date().toISOString(),
    email: req.user.email,
  });
  res.json({ order: updated });
});
