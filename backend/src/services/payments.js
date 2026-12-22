import crypto from 'node:crypto';
import Stripe from 'stripe';
import Razorpay from 'razorpay';
import { env } from '../config/env.js';
import { ApiError } from '../utils/http.js';

export const stripe = env.stripe.secretKey ? new Stripe(env.stripe.secretKey) : null;
export const razorpay =
  env.razorpay.keyId && env.razorpay.keySecret
    ? new Razorpay({ key_id: env.razorpay.keyId, key_secret: env.razorpay.keySecret })
    : null;

export const availableGateways = () => ({
  Stripe: Boolean(stripe),
  Razorpay: Boolean(razorpay),
  Mock: env.mockPayments,
});

const ZERO_DECIMAL = new Set(['BIF', 'CLP', 'DJF', 'GNF', 'JPY', 'KMF', 'KRW', 'MGA', 'PYG', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF']);
export const toMinorUnits = (amount, currency) =>
  ZERO_DECIMAL.has(currency) ? Math.round(amount) : Math.round(amount * 100);

/**
 * Initializes a payment for an order on the chosen gateway (NFR-2.4: card data
 * never touches MeShop — Stripe Checkout and Razorpay Checkout are hosted).
 */
export async function initPayment(order, user) {
  const currency = order.currency;

  if (order.paymentMethod === 'Stripe') {
    if (!stripe) throw ApiError.badRequest('Stripe n’est pas configuré');
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: user.email,
      client_reference_id: order._id.toString(),
      metadata: { orderId: order._id.toString(), orderNumber: order.orderNumber },
      payment_intent_data: { metadata: { orderId: order._id.toString() } },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: currency.toLowerCase(),
            unit_amount: toMinorUnits(order.totalPrice, currency),
            product_data: {
              name: `Commande ${order.orderNumber}`,
              description: order.orderItems.map((i) => `${i.quantity}× ${i.title}`).join(', ').slice(0, 500),
            },
          },
        },
      ],
      success_url: `${env.clientUrl}/checkout/success?order=${order._id}`,
      cancel_url: `${env.clientUrl}/checkout/cancel?order=${order._id}`,
      expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
    });
    return { gatewayRef: session.id, client: { type: 'redirect', url: session.url } };
  }

  if (order.paymentMethod === 'Razorpay') {
    if (!razorpay) throw ApiError.badRequest('Razorpay n’est pas configuré');
    const rzpOrder = await razorpay.orders.create({
      amount: toMinorUnits(order.totalPrice, currency),
      currency,
      receipt: order.orderNumber,
      notes: { orderId: order._id.toString() },
    });
    return {
      gatewayRef: rzpOrder.id,
      client: {
        type: 'razorpay',
        keyId: env.razorpay.keyId,
        razorpayOrderId: rzpOrder.id,
        amount: rzpOrder.amount,
        currency,
        name: 'MeShop',
        prefill: { name: user.name, email: user.email },
      },
    };
  }

  if (order.paymentMethod === 'Mock') {
    if (!env.mockPayments) throw ApiError.badRequest('Paiement de test désactivé');
    return { gatewayRef: `mock_${order._id}`, client: { type: 'redirect', url: `${env.clientUrl}/checkout/mock/${order._id}` } };
  }

  throw ApiError.badRequest('Moyen de paiement non supporté');
}

const safeEqual = (a, b) => {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
};

/** Verifies the signature returned by Razorpay Checkout to the browser. */
export function verifyRazorpayPayment({ razorpayOrderId, razorpayPaymentId, razorpaySignature }) {
  const expected = crypto
    .createHmac('sha256', env.razorpay.keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');
  return safeEqual(expected, razorpaySignature);
}

/** Verifies a Razorpay webhook body signature (x-razorpay-signature). */
export function verifyRazorpayWebhook(rawBody, signature) {
  if (!env.razorpay.webhookSecret || !signature) return false;
  const expected = crypto.createHmac('sha256', env.razorpay.webhookSecret).update(rawBody).digest('hex');
  return safeEqual(expected, signature);
}
