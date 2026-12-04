import PDFDocument from 'pdfkit';
import { PrintFormat } from '../constants/domain.js';
import { InvoiceAttrs } from '../models/Invoice.js';
import { ShopAttrs } from '../models/Shop.js';

function formatInrPlain(amount: number): string {
  return `INR ${amount.toFixed(2)}`;
}

export async function generateInvoicePdfBuffer(
  invoice: InvoiceAttrs,
  shop: ShopAttrs,
  format: PrintFormat = 'a4'
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const isThermal = format === 'thermal80';
    const doc = new PDFDocument({
      size: isThermal ? [226.77, 650] : 'A4',
      margin: isThermal ? 14 : 40,
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const { settings } = shop;

    if (invoice.status === 'voided') {
      doc
        .fontSize(isThermal ? 9 : 11)
        .fillColor('#991B1B')
        .text(`VOIDED INVOICE — REVERSED (${invoice.voidReason || 'Cancelled'})`, {
          align: 'center',
        });
      doc.moveDown(0.5);
    }

    doc
      .fillColor('#0F172A')
      .fontSize(isThermal ? 11 : 16)
      .text(settings.shopName, { align: 'center' });
    doc
      .fontSize(isThermal ? 7.5 : 9.5)
      .fillColor('#475569')
      .text([settings.address, settings.city].filter(Boolean).join(', '), { align: 'center' });
    doc.text(
      `Ph: ${settings.phone}${settings.gstin ? ` | GSTIN: ${settings.gstin}` : ''}`,
      { align: 'center' }
    );

    doc.moveDown(0.6);
    doc.moveTo(doc.page.margins.left, doc.y).lineTo(doc.page.width - doc.page.margins.right, doc.y).stroke('#CBD5E1');
    doc.moveDown(0.5);

    doc.fillColor('#0F172A').fontSize(isThermal ? 8 : 10);
    doc.text(`Invoice No: ${invoice.invoiceNo}`);
    doc.text(`Date: ${new Date(invoice.createdAt).toLocaleString('en-IN', { timeZone: settings.timezone || 'Asia/Kolkata' })}`);
    doc.text(`Customer: ${invoice.customerNameSnapshot}${invoice.customerPhoneSnapshot ? ` (${invoice.customerPhoneSnapshot})` : ''}`);
    doc.text(`Cashier: ${invoice.cashierName}`);

    doc.moveDown(0.5);
    doc.moveTo(doc.page.margins.left, doc.y).lineTo(doc.page.width - doc.page.margins.right, doc.y).stroke('#CBD5E1');
    doc.moveDown(0.4);

    for (const line of invoice.lines) {
      doc
        .fontSize(isThermal ? 8 : 10)
        .fillColor('#0F172A')
        .text(`${line.productNameSnapshot} (${line.qty} x ${line.unitPriceSnapshot.toFixed(2)}) — ${formatInrPlain(line.lineTotal)}`);
      doc
        .fontSize(isThermal ? 6.5 : 8)
        .fillColor('#64748B')
        .text(`  ${line.productCodeSnapshot} | ${line.unitSnapshot} | GST ${line.taxSlabSnapshot}%`);
    }

    doc.moveDown(0.5);
    doc.moveTo(doc.page.margins.left, doc.y).lineTo(doc.page.width - doc.page.margins.right, doc.y).stroke('#CBD5E1');
    doc.moveDown(0.5);

    doc.fillColor('#0F172A').fontSize(isThermal ? 8 : 10);
    doc.text(`Item Gross Total: ${formatInrPlain(invoice.subtotal)}`);
    if (invoice.discountAmount > 0) {
      doc.text(`Discount (${invoice.discountPercent}%): -${formatInrPlain(invoice.discountAmount)}`);
    }
    doc.text(
      `CGST + SGST (${invoice.taxModeSnapshot}): ${formatInrPlain(invoice.cgstAmount)} + ${formatInrPlain(invoice.sgstAmount)}`
    );
    doc.fontSize(isThermal ? 9.5 : 12).text(`Grand Total: ${formatInrPlain(invoice.grandTotal)}`);
    doc
      .fontSize(isThermal ? 8 : 10)
      .text(`Paid (${invoice.paymentMethod.toUpperCase()}): ${formatInrPlain(invoice.paidAmount)}`);
    if (invoice.creditAmount > 0) {
      doc.text(`Added to Udhaar Ledger: ${formatInrPlain(invoice.creditAmount)}`);
    }

    doc.moveDown(0.8);
    doc
      .fontSize(isThermal ? 7 : 8.5)
      .fillColor('#64748B')
      .text('Thank you for shopping with us!', { align: 'center' });

    doc.end();
  });
}
