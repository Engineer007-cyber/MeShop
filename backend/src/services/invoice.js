import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import PDFDocument from 'pdfkit';
import { env } from '../config/env.js';
import { formatMoney, SHIPPING_METHODS } from './pricing.js';

const PURPLE = '#6B46C1';
const DARK = '#111827';
const GRAY = '#6B7280';

// Brand font (Poppins) embedded in the PDF; falls back to Helvetica if the files are missing.
const require = createRequire(import.meta.url);
const fontFile = (weight) => {
  try {
    return require.resolve(`@fontsource/poppins/files/poppins-latin-${weight}-normal.woff`);
  } catch {
    return null;
  }
};
const POPPINS = { regular: fontFile(400), bold: fontFile(700) };
const FONT = POPPINS.regular ? 'Poppins' : 'Helvetica';
const FONT_BOLD = POPPINS.bold ? 'Poppins-Bold' : 'Helvetica-Bold';

/** FR-4.3: generates and stores a PDF invoice for a paid order. Returns the file path. */
export async function generateInvoice(order, user) {
  fs.mkdirSync(env.paths.invoices, { recursive: true });
  const invoiceNumber = order.invoiceNumber || `FAC-${new Date().getFullYear()}-${order.orderNumber.slice(3)}`;
  const filePath = path.join(env.paths.invoices, `${invoiceNumber}.pdf`);
  // The PDF font has no narrow no-break space (thousands separator).
  const money = (n) => formatMoney(n, order.currency).replaceAll('\u202f', '\u00a0');

  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    if (POPPINS.regular) doc.registerFont('Poppins', POPPINS.regular);
    if (POPPINS.bold) doc.registerFont('Poppins-Bold', POPPINS.bold);
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);
    stream.on('finish', resolve);
    stream.on('error', reject);

    doc.rect(0, 0, doc.page.width, 90).fill(DARK);
    doc.fillColor('#FFFFFF').fontSize(28).font(FONT_BOLD).text('MeShop', 50, 30, { continued: true });
    doc.fillColor('#8B5CF6').text('.');
    doc.fillColor('#FFFFFF').fontSize(10).font(FONT).text('FACTURE', 400, 40, { align: 'right', width: 145 });

    doc.fillColor(DARK).fontSize(10).font(FONT);
    doc.text(`Facture n° ${invoiceNumber}`, 50, 120);
    doc.text(`Commande : ${order.orderNumber}`);
    doc.text(`Date : ${new Date(order.paidAt || Date.now()).toLocaleDateString('fr-FR')}`);
    doc.text(`Paiement : ${order.paymentMethod} (${order.paymentResult?.id || '—'})`);

    const a = order.shippingAddress || {};
    doc.font(FONT_BOLD).text('Facturé à', 330, 120);
    doc.font(FONT).text(a.fullName || user.name, 330).text(user.email, 330);
    doc.text(a.street || '', 330).text(`${a.postalCode || ''} ${a.city || ''}`, 330).text(a.country || '', 330);

    let y = 230;
    doc.rect(50, y, 495, 22).fill(PURPLE);
    doc.fillColor('#FFFFFF').font(FONT_BOLD);
    doc.text('Article', 58, y + 6).text('Qté', 330, y + 6).text('Prix unit.', 380, y + 6).text('Total', 470, y + 6);
    y += 30;
    doc.fillColor(DARK).font(FONT);
    for (const item of order.orderItems) {
      const label = item.variantName ? `${item.title} (${item.variantName})` : item.title;
      doc.text(label, 58, y, { width: 260 });
      doc.text(String(item.quantity), 330, y).text(money(item.price), 380, y).text(money(item.price * item.quantity), 470, y);
      y += Math.max(20, doc.heightOfString(label, { width: 260 }) + 6);
      if (y > 700) {
        doc.addPage();
        y = 60;
      }
    }

    y += 10;
    doc.moveTo(330, y).lineTo(545, y).strokeColor('#F3F4F6').stroke();
    y += 10;
    const row = (label, value, bold = false) => {
      doc.font(bold ? FONT_BOLD : FONT).fillColor(bold ? DARK : GRAY);
      doc.text(label, 330, y).text(value, 450, y, { width: 95, align: 'right' });
      y += 18;
    };
    row('Sous-total', money(order.itemsPrice));
    if (order.discountPrice) row(`Remise${order.couponCode ? ` (${order.couponCode})` : ''}`, `- ${money(order.discountPrice)}`);
    row(`Livraison ${SHIPPING_METHODS[order.shippingMethod]?.label || ''}`, money(order.shippingPrice));
    const taxRate = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 2 }).format(env.taxRate).replaceAll('\u202f', '\u00a0');
    row(`dont TVA (${taxRate})`, money(order.taxPrice));
    row('Total TTC', money(order.totalPrice), true);

    doc.fillColor(GRAY).fontSize(9).text('Merci pour votre achat sur MeShop !', 50, 760, { align: 'center', width: 495 });
    doc.end();
  });

  return { invoiceNumber, filePath };
}
