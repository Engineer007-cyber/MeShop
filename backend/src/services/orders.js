import { Cart, Coupon, Order, Product, User } from '../models/index.js';
import { invalidateCatalog } from '../config/cache.js';
import { ApiError } from '../utils/http.js';
import { generateInvoice } from './invoice.js';
import { sendOrderStatusEmail } from './email.js';

async function decrementLine(item) {
  const q = item.quantity;
  const res = item.variantSku
    ? await Product.updateOne(
        { _id: item.product, variants: { $elemMatch: { sku: item.variantSku, stock: { $gte: q } } } },
        { $inc: { 'variants.$.stock': -q, stockSKU: -q } }
      )
    : await Product.updateOne({ _id: item.product, stockSKU: { $gte: q } }, { $inc: { stockSKU: -q } });
  return res.modifiedCount === 1;
}

async function incrementLine(item) {
  const q = item.quantity;
  if (item.variantSku) {
    await Product.updateOne(
      { _id: item.product, 'variants.sku': item.variantSku },
      { $inc: { 'variants.$.stock': q, stockSKU: q } }
    );
  } else {
    await Product.updateOne({ _id: item.product }, { $inc: { stockSKU: q } });
  }
}

/**
 * FR-2.3: reserves stock for every order line using atomic conditional updates
 * (never below zero). If any line fails, already reserved lines are rolled back.
 */
export async function reserveStock(orderItems) {
  const done = [];
  for (const item of orderItems) {
    if (await decrementLine(item)) {
      done.push(item);
    } else {
      await Promise.all(done.map(incrementLine));
      throw ApiError.conflict(`Stock insuffisant pour « ${item.title} »`);
    }
  }
  await invalidateCatalog();
}

/** Puts items back in stock (used when no order document could be persisted). */
export async function restockItems(items) {
  await Promise.all(items.map(incrementLine));
  await invalidateCatalog();
}

/** Returns reserved stock to inventory once (idempotent via order.stockReleased). */
export async function releaseStock(order) {
  const claimed = await Order.findOneAndUpdate(
    { _id: order._id, stockReleased: false },
    { $set: { stockReleased: true } }
  );
  if (!claimed) return;
  await Promise.all(order.orderItems.map(incrementLine));
  await invalidateCatalog();
}

/**
 * Marks an order as paid exactly once (webhooks may be delivered several times),
 * then generates the invoice, updates sales counters, clears the cart and emails the customer.
 */
export async function markOrderPaid(orderId, paymentResult) {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, isPaid: false, orderStatus: { $ne: 'Cancelled' } },
    {
      $set: { isPaid: true, paidAt: new Date(), paymentResult, orderStatus: 'Processing' },
      $push: { statusHistory: { status: 'Processing', note: 'Paiement confirmé' } },
    },
    { returnDocument: 'after' }
  );
  if (!order) return Order.findById(orderId);

  const user = await User.findById(order.user);
  await Promise.all([
    ...order.orderItems.map((i) => Product.updateOne({ _id: i.product }, { $inc: { sold: i.quantity } })),
    order.couponCode ? Coupon.updateOne({ code: order.couponCode }, { $inc: { usedCount: 1 } }) : null,
    Cart.updateOne({ user: order.user }, { $set: { items: [] } }),
  ]);

  let invoicePath;
  try {
    const { invoiceNumber, filePath } = await generateInvoice(order, user);
    order.invoiceNumber = invoiceNumber;
    order.invoicePath = filePath;
    invoicePath = filePath;
    await order.save();
  } catch (err) {
    console.error('[invoice] generation failed:', err.message);
  }
  if (user) await sendOrderStatusEmail(order, user, { invoicePath });
  return order;
}

/** Cancels an unpaid order after a failed/expired payment and restocks it. */
export async function failOrderPayment(orderId, reason = 'Paiement échoué') {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, isPaid: false, orderStatus: 'Pending' },
    { $set: { orderStatus: 'Cancelled' }, $push: { statusHistory: { status: 'Cancelled', note: reason } } },
    { returnDocument: 'after' }
  );
  if (order) await releaseStock(order);
  return order;
}

const TRANSITIONS = {
  Pending: ['Processing', 'Cancelled'],
  Processing: ['Shipped', 'Cancelled'],
  Shipped: ['Delivered'],
  Delivered: [],
  Cancelled: [],
};

/** Admin/customer status change with transition rules, restock on cancel and email notification. */
export async function changeOrderStatus(order, status, { note, carrier, trackingNumber, force = false } = {}) {
  if (order.orderStatus === status) return order;
  if (!force && !TRANSITIONS[order.orderStatus].includes(status)) {
    throw ApiError.badRequest(`Transition impossible : ${order.orderStatus} → ${status}`);
  }
  order.orderStatus = status;
  if (carrier !== undefined) order.carrier = carrier;
  if (trackingNumber !== undefined) order.trackingNumber = trackingNumber;
  if (status === 'Delivered') order.deliveredAt = new Date();
  order.statusHistory.push({ status, note });
  await order.save();

  if (status === 'Cancelled') await releaseStock(order);

  const user = await User.findById(order.user);
  if (user) await sendOrderStatusEmail(order, user);
  return order;
}
