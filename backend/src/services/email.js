import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { formatMoney } from './pricing.js';

let transporter;

function getTransporter() {
  if (transporter) return transporter;
  transporter = env.mail.host
    ? nodemailer.createTransport({
        host: env.mail.host,
        port: env.mail.port,
        secure: env.mail.port === 465,
        auth: env.mail.user ? { user: env.mail.user, pass: env.mail.pass } : undefined,
      })
    : // No SMTP configured (dev): render the message as JSON and log it instead of sending.
      nodemailer.createTransport({ jsonTransport: true });
  return transporter;
}

const layout = (title, body) => `
<div style="font-family:Poppins,Arial,sans-serif;background:#F3F4F6;padding:24px">
  <div style="max-width:560px;margin:auto;background:#fff;border-radius:12px;overflow:hidden">
    <div style="background:#111827;padding:20px 24px;color:#fff;font-size:24px;font-weight:800">
      MeShop<span style="color:#8B5CF6">.</span>
    </div>
    <div style="padding:24px;color:#111827">
      <h2 style="margin-top:0;color:#6B46C1">${title}</h2>
      ${body}
    </div>
    <div style="padding:16px 24px;color:#6B7280;font-size:12px;border-top:1px solid #F3F4F6">
      © ${new Date().getFullYear()} MeShop — Tous droits réservés.
    </div>
  </div>
</div>`;

const button = (href, label) =>
  `<p><a href="${href}" style="display:inline-block;background:#6B46C1;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${label}</a></p>`;

export async function sendMail({ to, subject, html, attachments }) {
  try {
    const info = await getTransporter().sendMail({ from: env.mail.from, to, subject, html, attachments });
    if (!env.mail.host) console.log(`[mail:dev] → ${to} | ${subject}`);
    return info;
  } catch (err) {
    // Email failures must not break the business flow (order, status update...).
    console.error('[mail] send failed:', err.message);
    return null;
  }
}

export const sendWelcomeEmail = (user) =>
  sendMail({
    to: user.email,
    subject: 'Bienvenue sur MeShop',
    html: layout(`Bienvenue ${user.name} !`, `<p>Votre compte a bien été créé.</p>${button(`${env.clientUrl}/shop`, 'Découvrir la boutique')}`),
  });

export const sendPasswordResetEmail = (user, token) => {
  const url = `${env.clientUrl}/reset-password/${token}`;
  if (!env.mail.host) console.log(`[mail:dev] Lien de réinitialisation : ${url}`);
  return sendMail({
    to: user.email,
    subject: 'Réinitialisation de votre mot de passe',
    html: layout(
      'Mot de passe oublié ?',
      `<p>Cliquez sur le bouton ci-dessous pour choisir un nouveau mot de passe. Ce lien expire dans 30 minutes.</p>${button(url, 'Réinitialiser')}<p style="color:#6B7280;font-size:13px">Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.</p>`
    ),
  });
};

const itemsTable = (order) => `
<table style="width:100%;border-collapse:collapse;font-size:14px">
  ${order.orderItems
    .map(
      (i) => `<tr><td style="padding:6px 0;border-bottom:1px solid #F3F4F6">${i.title}${i.variantName ? ` <span style="color:#6B7280">(${i.variantName})</span>` : ''} × ${i.quantity}</td>
      <td style="padding:6px 0;border-bottom:1px solid #F3F4F6;text-align:right">${formatMoney(i.price * i.quantity, order.currency)}</td></tr>`
    )
    .join('')}
  <tr><td style="padding-top:10px;font-weight:700">Total</td><td style="padding-top:10px;text-align:right;font-weight:700">${formatMoney(order.totalPrice, order.currency)}</td></tr>
</table>`;

const STATUS_COPY = {
  Pending: 'Votre commande a été enregistrée et attend le paiement.',
  Processing: 'Votre paiement est confirmé, nous préparons votre commande.',
  Shipped: 'Bonne nouvelle : votre commande a été expédiée !',
  Delivered: 'Votre commande a été livrée. Merci pour votre confiance !',
  Cancelled: 'Votre commande a été annulée.',
};

export const STATUS_LABELS = {
  Pending: 'En attente',
  Processing: 'En préparation',
  Shipped: 'Expédiée',
  Delivered: 'Livrée',
  Cancelled: 'Annulée',
};

// FR-5.2: automated notifications on order status updates.
export function sendOrderStatusEmail(order, user, { invoicePath } = {}) {
  const tracking =
    order.orderStatus === 'Shipped' && order.trackingNumber
      ? `<p>Transporteur : <b>${order.carrier || '—'}</b><br/>Numéro de suivi : <b>${order.trackingNumber}</b></p>`
      : '';
  return sendMail({
    to: user.email,
    subject: `Commande ${order.orderNumber} — ${STATUS_LABELS[order.orderStatus]}`,
    html: layout(
      `Commande ${order.orderNumber}`,
      `<p>Bonjour ${user.name},</p><p>${STATUS_COPY[order.orderStatus]}</p>${tracking}${itemsTable(order)}${button(`${env.clientUrl}/orders/${order._id}`, 'Suivre ma commande')}`
    ),
    attachments: invoicePath ? [{ filename: `facture-${order.orderNumber}.pdf`, path: invoicePath }] : undefined,
  });
}
