import { z } from 'zod';
import { env } from '../config/env.js';
import { Order } from '../models/index.js';
import { markOrderPaid, failOrderPayment } from '../services/orders.js';
import { stripe, verifyRazorpayPayment, verifyRazorpayWebhook } from '../services/payments.js';
import { ApiError, asyncHandler } from '../utils/http.js';

/**
 * POST /api/payments/webhook — FR-4.2: asynchronous Stripe / Razorpay events.
 * Mounted with express.raw() so the exact payload can be signature-verified.
 */
export const webhook = asyncHandler(async (req, res) => {
  const rawBody = req.body;

  if (req.get('stripe-signature')) {
    if (!stripe || !env.stripe.webhookSecret) throw ApiError.badRequest('Stripe webhook non configuré');
    let event;
    try {
      event = stripe.webhooks.constructEvent(rawBody, req.get('stripe-signature'), env.stripe.webhookSecret);
    } catch (err) {
      throw ApiError.badRequest(`Signature Stripe invalide : ${err.message}`);
    }
    const session = event.data.object;
    const orderId = session.metadata?.orderId || session.client_reference_id;

    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded':
        if (session.payment_status === 'paid' && orderId) {
          await markOrderPaid(orderId, {
            id: session.payment_intent || session.id,
            status: session.payment_status,
            updateTime: new Date(event.created * 1000).toISOString(),
            email: session.customer_details?.email || session.customer_email,
          });
        }
        break;
      case 'checkout.session.expired':
      case 'checkout.session.async_payment_failed':
        if (orderId) await failOrderPayment(orderId, 'Paiement Stripe échoué ou expiré');
        break;
      default:
        break;
    }
    return res.json({ received: true });
  }

  if (req.get('x-razorpay-signature')) {
    if (!verifyRazorpayWebhook(rawBody, req.get('x-razorpay-signature'))) {
      throw ApiError.badRequest('Signature Razorpay invalide');
    }
    const event = JSON.parse(rawBody.toString('utf8'));
    const payment = event.payload?.payment?.entity;
    const order = payment?.order_id ? await Order.findOne({ gatewayRef: payment.order_id }) : null;
    if (order) {
      if (event.event === 'payment.captured' || event.event === 'order.paid') {
        await markOrderPaid(order._id, {
          id: payment.id,
          status: payment.status,
          updateTime: new Date((payment.created_at || Date.now() / 1000) * 1000).toISOString(),
          email: payment.email,
        });
      } else if (event.event === 'payment.failed') {
        await failOrderPayment(order._id, 'Paiement Razorpay échoué');
      }
    }
    return res.json({ received: true });
  }

  throw ApiError.badRequest('Webhook non reconnu');
});

export const razorpayVerifySchema = z.object({
  orderId: z.string(),
  razorpayOrderId: z.string(),
  razorpayPaymentId: z.string(),
  razorpaySignature: z.string(),
});

/** Client-side confirmation after Razorpay Checkout (signature verified server-side). */
export const verifyRazorpay = asyncHandler(async (req, res) => {
  const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;
  const order = await Order.findOne({ _id: orderId, user: req.user._id, gatewayRef: razorpayOrderId });
  if (!order) throw ApiError.notFound('Commande introuvable');
  if (!verifyRazorpayPayment({ razorpayOrderId, razorpayPaymentId, razorpaySignature })) {
    throw ApiError.badRequest('Signature de paiement invalide');
  }
  const updated = await markOrderPaid(order._id, {
    id: razorpayPaymentId,
    status: 'captured',
    updateTime: new Date().toISOString(),
    email: req.user.email,
  });
  res.json({ order: updated });
});
