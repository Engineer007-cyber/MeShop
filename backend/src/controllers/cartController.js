import mongoose from 'mongoose';
import { z } from 'zod';
import { Cart, Product } from '../models/index.js';
import { quoteCart } from '../services/pricing.js';
import { ApiError, asyncHandler } from '../utils/http.js';

const objectId = z.string().refine((v) => mongoose.isValidObjectId(v), 'Produit invalide');

export const schemas = {
  item: z.object({
    productId: objectId,
    variantSku: z.string().trim().max(60).nullable().optional(),
    quantity: z.coerce.number().int().min(0).max(99),
    mode: z.enum(['add', 'set']).default('add'),
  }),
  merge: z.object({
    items: z
      .array(z.object({ productId: objectId, variantSku: z.string().max(60).nullable().optional(), quantity: z.coerce.number().int().min(1).max(99) }))
      .max(100),
  }),
  quote: z.object({
    items: z
      .array(z.object({ productId: z.string(), variantSku: z.string().max(60).nullable().optional(), quantity: z.coerce.number().int().min(1).max(99) }))
      .max(100)
      .optional(),
    couponCode: z.string().trim().max(40).optional().nullable(),
    shippingMethod: z.enum(['standard', 'express']).optional(),
  }),
};

const sameLine = (line, productId, variantSku) =>
  line.product.toString() === String(productId) && (line.variantSku || null) === (variantSku || null);

const getOrCreateCart = async (userId) =>
  (await Cart.findOne({ user: userId })) || Cart.create({ user: userId, items: [] });

export const toRawItems = (cart) =>
  cart.items.map((i) => ({ productId: i.product.toString(), variantSku: i.variantSku, quantity: i.quantity }));

async function respond(res, cart, opts = {}) {
  const quote = await quoteCart(toRawItems(cart), opts);
  delete quote.coupon;
  res.json(quote);
}

export const getCart = asyncHandler(async (req, res) => {
  const cart = await getOrCreateCart(req.user._id);
  await respond(res, cart, { couponCode: req.query.coupon, shippingMethod: req.query.shipping });
});

// POST /api/cart — add or update an item (quantity 0 with mode=set removes it).
export const upsertItem = asyncHandler(async (req, res) => {
  const { productId, variantSku, quantity, mode } = req.body;
  const product = await Product.findOne({ _id: productId, isActive: true });
  if (!product) throw ApiError.notFound('Produit introuvable');
  const resolved = product.resolveVariant(variantSku || null);
  if (!resolved) throw ApiError.badRequest('Veuillez choisir une variante');
  if (resolved.stock <= 0 && quantity > 0) throw ApiError.conflict('Produit en rupture de stock');

  const cart = await getOrCreateCart(req.user._id);
  const sku = resolved.variant?.sku || null;
  const line = cart.items.find((l) => sameLine(l, productId, sku));
  const next = mode === 'set' ? quantity : (line?.quantity || 0) + quantity;
  const capped = Math.min(next, resolved.stock, 99);

  if (line) {
    if (capped <= 0) line.deleteOne();
    else line.quantity = capped;
  } else if (capped > 0) {
    cart.items.push({ product: productId, variantSku: sku, quantity: capped });
  }
  await cart.save();
  await respond(res, cart);
});

export const removeItem = asyncHandler(async (req, res) => {
  const cart = await getOrCreateCart(req.user._id);
  cart.items = cart.items.filter((l) => !sameLine(l, req.params.productId, req.query.variantSku || null));
  await cart.save();
  await respond(res, cart);
});

export const clearCart = asyncHandler(async (req, res) => {
  await Cart.updateOne({ user: req.user._id }, { $set: { items: [] } }, { upsert: true });
  res.json({ lines: [], issues: [], itemsCount: 0, itemsPrice: 0, totalPrice: 0 });
});

// FR-3.1: merges the guest (localStorage) cart into the account cart at login.
export const mergeCart = asyncHandler(async (req, res) => {
  const cart = await getOrCreateCart(req.user._id);
  for (const item of req.body.items) {
    const line = cart.items.find((l) => sameLine(l, item.productId, item.variantSku || null));
    if (line) line.quantity = Math.min(99, Math.max(line.quantity, item.quantity));
    else cart.items.push({ product: item.productId, variantSku: item.variantSku || null, quantity: item.quantity });
  }
  // Drop lines pointing to deleted products / variants and cap quantities to stock.
  const quote = await quoteCart(toRawItems(cart));
  cart.items = quote.lines
    .filter((l) => l.quantity > 0)
    .map((l) => ({ product: l.productId, variantSku: l.variantSku, quantity: l.quantity }));
  await cart.save();
  await respond(res, cart);
});

/**
 * FR-3.2: real-time totals. Works for guests (items in body) and for logged-in
 * users (server cart) with coupon and shipping method.
 */
export const quote = asyncHandler(async (req, res) => {
  let items = req.body.items;
  if (!items && req.user) items = toRawItems(await getOrCreateCart(req.user._id));
  const result = await quoteCart(items || [], { couponCode: req.body.couponCode, shippingMethod: req.body.shippingMethod });
  delete result.coupon;
  res.json(result);
});
