import React, { useState } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  MessageSquare,
  Printer,
  RefreshCw,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Invoice, PrintFormat } from '../types/domain';
import { buildWhatsAppShareUrl, formatDateTime, formatINR } from '../utils/format';

interface ReceiptModalProps {
  invoice: Invoice;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ invoice, onClose }) => {
  const { activeShop, markWhatsAppShare, voidInvoice, can } = useStore();
  const [format, setFormat] = useState<PrintFormat>(
    activeShop?.settings.printFormat || 'thermal80'
  );
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [voidError, setVoidError] = useState<string | null>(null);

  if (!activeShop) return null;
  const { settings } = activeShop;

  const handlePrint = () => {
    window.print();
  };

  const handleWhatsAppShare = () => {
    const linesText = invoice.lines
      .map(
        (l) =>
          `• ${l.productNameSnapshot} (${l.qty} × ${formatINR(l.unitPriceSnapshot)}) = ${formatINR(l.lineTotal)}`
      )
      .join('\n');

    const msg = [
      `*${settings.shopName}*`,
      `Invoice: ${invoice.invoiceNo}`,
      `Date: ${formatDateTime(invoice.createdAt, settings.timezone)}`,
      `Customer: ${invoice.customerNameSnapshot}`,
      `---`,
      linesText,
      `---`,
      invoice.discountAmount > 0 ? `Discount: -${formatINR(invoice.discountAmount)}` : '',
      `Tax (${invoice.taxModeSnapshot}): ${formatINR(invoice.taxTotal)}`,
      `*Grand Total: ${formatINR(invoice.grandTotal)}*`,
      `Paid: ${formatINR(invoice.paidAmount)} | Udhaar Due: ${formatINR(invoice.creditAmount)}`,
      `Thank you for shopping with us!`,
    ]
      .filter(Boolean)
      .join('\n');

    const url = buildWhatsAppShareUrl(invoice.customerPhoneSnapshot, msg);
    const opened = window.open(url, '_blank', 'noopener,noreferrer');
    if (opened) {
      markWhatsAppShare(invoice.id, 'share_opened');
      setShareNote(
        'WhatsApp share window opened. Note: Opening the share target does not guarantee message delivery; the invoice remains safely stored.'
      );
    } else {
      markWhatsAppShare(invoice.id, 'share_cancelled');
      setShareNote(
        'Pop-up blocked or share target unavailable. Your invoice remains saved—you can retry sharing or print/save PDF.'
      );
    }
  };

  const handleConfirmVoid = (e: React.FormEvent) => {
    e.preventDefault();
    setVoidError(null);
    const res = voidInvoice(invoice.id, voidReason);
    if (!res.ok) {
      setVoidError(res.error || 'Unable to void invoice.');
    } else {
      setVoidOpen(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header (non-print) */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4 no-print">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 truncate">
              Invoice {invoice.invoiceNo}
            </h2>
            <p className="text-xs text-slate-500">
              {invoice.status === 'voided'
                ? `Voided by ${invoice.voidedBy} · Stock & credit reversed`
                : `Persisted immutable snapshot · Cashier: ${invoice.cashierName}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Toolbar (non-print) */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setFormat('thermal80')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                format === 'thermal80'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              80mm Receipt
            </button>
            <button
              type="button"
              onClick={() => setFormat('a4')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                format === 'a4'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              A4 Tax Invoice
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>

            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="h-9 px-3.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>
                {invoice.whatsappShareStatus === 'share_opened'
                  ? 'Reshare WhatsApp'
                  : 'Share WhatsApp'}
              </span>
            </button>

            {invoice.status === 'completed' && can('invoice:void') && (
              <button
                type="button"
                onClick={() => setVoidOpen((v) => !v)}
                className="h-9 px-3 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Void / Reverse</span>
              </button>
            )}
          </div>
        </div>

        {shareNote && (
          <div className="mx-5 mt-3 p-3 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700 flex items-start justify-between gap-3 no-print">
            <span className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
              <span>{shareNote}</span>
            </span>
            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="text-teal-700 font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Retry
            </button>
          </div>
        )}

        {voidOpen && (
          <form
            onSubmit={handleConfirmVoid}
            className="mx-5 mt-3 p-4 rounded-lg bg-red-50 border border-red-200 space-y-3 no-print"
          >
            <div className="text-xs font-semibold text-red-900">
              Controlled Invoice Void & Reversal (Audited)
            </div>
            <p className="text-xs text-red-800">
              Voiding does not delete this invoice. It restores product stock and reverses any customer udhaar charge.
            </p>
            {voidError && <div className="text-xs text-red-700 font-medium">{voidError}</div>}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                required
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Reason for void/reversal (required)"
                className="flex-1 h-9 px-3 rounded-lg border border-red-300 bg-white text-xs text-slate-900"
              />
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                Confirm Reversal
              </button>
            </div>
          </form>
        )}

        {/* Printable Receipt Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 bg-slate-100/60">
          <div
            className={`print-receipt-area mx-auto bg-white border border-slate-200 rounded-lg p-6 text-slate-900 ${
              format === 'thermal80' ? 'max-w-sm font-mono text-xs' : 'max-w-2xl text-sm'
            }`}
          >
            {invoice.status === 'voided' && (
              <div className="mb-4 p-2.5 border border-red-300 bg-red-50 text-red-800 text-center font-semibold text-xs rounded">
                VOIDED INVOICE — REVERSED ({invoice.voidReason})
              </div>
            )}

            {/* Shop Header */}
            <div className="text-center border-b border-dashed border-slate-300 pb-4 mb-4">
              <div className="text-base font-bold text-slate-900">{settings.shopName}</div>
              <div className="text-xs text-slate-600 mt-0.5">{settings.address}</div>
              <div className="text-xs text-slate-600">{settings.city}</div>
              <div className="text-xs text-slate-600 mt-1">
                Ph: {settings.phone} {settings.gstin ? `· GSTIN: ${settings.gstin}` : ''}
              </div>
            </div>

            {/* Invoice Meta */}
            <div className="grid grid-cols-2 gap-2 text-xs pb-3 mb-3 border-b border-dashed border-slate-300">
              <div>
                <div className="text-slate-500">Invoice No</div>
                <div className="font-semibold font-mono">{invoice.invoiceNo}</div>
              </div>
              <div className="text-right">
                <div className="text-slate-500">Date & Time</div>
                <div className="font-medium">{formatDateTime(invoice.createdAt, settings.timezone)}</div>
              </div>
              <div>
                <div className="text-slate-500">Customer</div>
                <div className="font-medium">{invoice.customerNameSnapshot}</div>
                {invoice.customerPhoneSnapshot && (
                  <div className="text-slate-500">{invoice.customerPhoneSnapshot}</div>
                )}
              </div>
              <div className="text-right">
                <div className="text-slate-500">Cashier</div>
                <div className="font-medium">{invoice.cashierName}</div>
              </div>
            </div>

            {/* Line Items */}
            <table className="w-full text-left border-collapse mb-4">
              <thead>
                <tr className="border-b border-slate-300 text-xs text-slate-500">
                  <th className="py-1.5 font-medium">Item</th>
                  <th className="py-1.5 font-medium text-right">Qty</th>
                  <th className="py-1.5 font-medium text-right">Rate</th>
                  <th className="py-1.5 font-medium text-right">Amt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoice.lines.map((line) => (
                  <tr key={line.id} className="align-top">
                    <td className="py-2 pr-2">
                      <div className="font-medium text-slate-900">{line.productNameSnapshot}</div>
                      <div className="text-[11px] text-slate-500">
                        {line.productCodeSnapshot} · {line.unitSnapshot} · GST {line.taxSlabSnapshot}%
                      </div>
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">{line.qty}</td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {line.unitPriceSnapshot.toFixed(2)}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums font-medium">
                      {line.lineTotal.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals Breakdown */}
            <div className="border-t border-dashed border-slate-300 pt-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Item Gross Total</span>
                <span className="font-mono tabular-nums">{formatINR(invoice.subtotal)}</span>
              </div>
              {invoice.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>
                    Discount ({invoice.discountPercent}%)
                    {invoice.discountActorName ? ` · by ${invoice.discountActorName}` : ''}
                  </span>
                  <span className="font-mono tabular-nums">-{formatINR(invoice.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>CGST + SGST ({invoice.taxModeSnapshot})</span>
                <span className="font-mono tabular-nums">
                  {formatINR(invoice.cgstAmount)} + {formatINR(invoice.sgstAmount)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-slate-900 pt-2 border-t border-slate-300">
                <span>Grand Total</span>
                <span className="font-mono tabular-nums">{formatINR(invoice.grandTotal)}</span>
              </div>
              <div className="flex justify-between pt-1 text-slate-700">
                <span>Paid ({invoice.paymentMethod.toUpperCase()})</span>
                <span className="font-mono tabular-nums">{formatINR(invoice.paidAmount)}</span>
              </div>
              {invoice.creditAmount > 0 && (
                <div className="flex justify-between font-semibold text-amber-700">
                  <span>Added to Udhaar Ledger</span>
                  <span className="font-mono tabular-nums">{formatINR(invoice.creditAmount)}</span>
                </div>
              )}
            </div>

            <div className="mt-5 pt-3 border-t border-dashed border-slate-300 text-center text-[11px] text-slate-500 flex items-center justify-center gap-1.5">
              {invoice.creditAmount > 0 && <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
              <span>Thank you for your business. Tax configuration subject to shop policy.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
