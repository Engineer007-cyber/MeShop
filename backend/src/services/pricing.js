import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Coupon, Product } from '../models/index.js';
import { ApiError } from '../utils/http.js';

export const SHIPPING_METHODS = {
  standard: { label: 'Standard (3-5 jours)', price: () => env.standardShipping },
  express: { label: 'Express (24-48h)', price: () => env.expressShipping },
};

export const formatMoney = (amount, currency = env.currency) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).format(amount || 0);

/** Rounds to the smallest unit of the store currency: whole francs in XAF, cents in EUR. */
const DIGITS = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: env.currency }).resolvedOptions().maximumFractionDigits;
export const roundMoney = (n) => Math.round((Number(n) + Number.EPSILON) * 10 ** DIGITS) / 10 ** DIGITS;

async function loadCoupon(code, itemsPrice) {
  if (!code) return { coupon: null, discount: 0 };
  const coupon = await Coupon.findOne({ code: String(code).toUpperCase().trim(), isActive: true });
  const fail = (message) => ({ coupon: null, discount: 0, couponError: message });
  if (!coupon) return fail('Code promo invalide');
  if (coupon.startsAt && coupon.startsAt > new Date())
    return fail(`Code promo valable à partir du ${coupon.startsAt.toLocaleDateString('fr-FR', { timeZone: 'Africa/Douala' })}`);
  if (coupon.expiresAt && coupon.expiresAt < new Date()) return fail('Code promo expiré');
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) return fail('Code promo épuisé');
  if (itemsPrice < coupon.minAmount) return fail(`Minimum d'achat de ${formatMoney(coupon.minAmount)} requis`);
  const raw = coupon.type === 'percent' ? (itemsPrice * coupon.value) / 100 : coupon.value;
  return { coupon, discount: roundMoney(Math.min(raw, itemsPrice)) };
}

/**
 * FR-3.2: authoritative server-side price computation. Given raw cart lines
 * ({ productId, variantSku, quantity }) it returns resolved lines with current
 * prices/stock and the subtotal, discount, tax, shipping and total.
 * Prices are tax-inclusive (EU style); taxPrice is the included VAT amount.
 */
export async function quoteCart(rawItems, { couponCode, shippingMethod = 'standard', strict = false } = {}) {
  const ids = [...new Set(rawItems.map((i) => String(i.productId)).filter((id) => mongoose.isValidObjectId(id)))];
  const products = await Product.find({ _id: { $in: ids }, isActive: true });
  const byId = new Map(products.map((p) => [p._id.toString(), p]));

  const lines = [];
  const issues = [];
  for (const raw of rawItems) {
    const product = byId.get(String(raw.productId));
    if (!product) {
      issues.push({ productId: raw.productId, message: 'Produit indisponible' });
      continue;
    }
    const resolved = product.resolveVariant(raw.variantSku || null);
    if (!resolved) {
      issues.push({ productId: raw.productId, message: `Variante indisponible pour ${product.title}` });
      continue;
    }
    const requested = Math.max(1, parseInt(raw.quantity, 10) || 1);
    const quantity = Math.min(requested, resolved.stock);
    if (resolved.stock <= 0) issues.push({ productId: raw.productId, message: `${product.title} est en rupture de stock` });
    else if (quantity < requested)
      issues.push({ productId: raw.productId, message: `Stock limité pour ${product.title} (${resolved.stock} disponible(s))` });

    lines.push({
      productId: product._id.toString(),
      slug: product.slug,
      title: product.title,
      image: product.images?.[0] || null,
      variantSku: resolved.variant?.sku || null,
      variantName: resolved.variant?.name || null,
      unitPrice: resolved.unitPrice,
      compareAtPrice: resolved.variant?.price ?? product.price,
      stock: resolved.stock,
      requestedQuantity: requested,
      quantity,
      lineTotal: roundMoney(resolved.unitPrice * quantity),
    });
  }

  if (strict && issues.length) throw ApiError.conflict(issues[0].message);

  const purchasable = lines.filter((l) => l.quantity > 0);
  const itemsPrice = roundMoney(purchasable.reduce((s, l) => s + l.lineTotal, 0));
  const { coupon, discount, couponError } = await loadCoupon(couponCode, itemsPrice);
  if (strict && couponCode && couponError) throw ApiError.badRequest(couponError);

  const afterDiscount = roundMoney(itemsPrice - discount);
  const method = SHIPPING_METHODS[shippingMethod] ? shippingMethod : 'standard';
  let shippingPrice = 0;
  if (purchasable.length) {
    shippingPrice = SHIPPING_METHODS[method].price();
    if (method === 'standard' && afterDiscount >= env.freeShippingThreshold) shippingPrice = 0;
  }
  const taxPrice = roundMoney(afterDiscount - afterDiscount / (1 + env.taxRate));
  const totalPrice = roundMoney(afterDiscount + shippingPrice);

  return {
    lines,
    issues,
    currency: env.currency,
    itemsCount: purchasable.reduce((s, l) => s + l.quantity, 0),
    itemsPrice,
    discountPrice: discount,
    couponCode: coupon?.code || null,
    couponError: couponError || null,
    shippingMethod: method,
    shippingPrice: roundMoney(shippingPrice),
    taxRate: env.taxRate,
    taxPrice,
    totalPrice,
    freeShippingThreshold: env.freeShippingThreshold,
    coupon,
  };
}
