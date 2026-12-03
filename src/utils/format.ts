import { InvoiceLine, Product, TaxPolicyMode } from '../types/domain';

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatDateTime(iso: string, timeZone = 'Asia/Kolkata'): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatDateShort(iso: string, timeZone = 'Asia/Kolkata'): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export interface ComputedCartTotals {
  lines: Omit<InvoiceLine, 'id' | 'shopId' | 'invoiceId'>[];
  subtotal: number; // pre-discount taxable/gross base
  discountAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  taxTotal: number;
  grandTotal: number;
}

export function computeBillTotals(
  cartItems: { product: Product; qty: number }[],
  discountPercent: number,
  taxMode: TaxPolicyMode
): ComputedCartTotals {
  const safeDiscountPct = Math.max(0, Math.min(100, discountPercent));
  let grossSum = 0;
  let totalTax = 0;

  const provisionalLines = cartItems.map(({ product, qty }) => {
    const rawAmount = round2(product.sellingPrice * qty);
    grossSum = round2(grossSum + rawAmount);
    return {
      product,
      qty,
      rawAmount,
    };
  });

  const discountFactor = 1 - safeDiscountPct / 100;
  const discountAmount = round2(grossSum * (safeDiscountPct / 100));

  const lines: Omit<InvoiceLine, 'id' | 'shopId' | 'invoiceId'>[] = provisionalLines.map(
    ({ product, qty, rawAmount }) => {
      const discountedLineAmount = round2(rawAmount * discountFactor);
      const rate = product.taxSlab / 100;
      let lineSubtotal: number;
      let taxAmount: number;
      let lineTotal: number;

      if (taxMode === 'inclusive') {
        // Selling price includes GST
        lineTotal = discountedLineAmount;
        lineSubtotal = rate > 0 ? round2(lineTotal / (1 + rate)) : lineTotal;
        taxAmount = round2(lineTotal - lineSubtotal);
      } else {
        // Tax-exclusive: GST added on top of discounted price
        lineSubtotal = discountedLineAmount;
        taxAmount = round2(lineSubtotal * rate);
        lineTotal = round2(lineSubtotal + taxAmount);
      }

      totalTax = round2(totalTax + taxAmount);

      return {
        productId: product.id,
        productCodeSnapshot: product.productCode,
        productNameSnapshot: product.name,
        unitSnapshot: product.unit,
        qty,
        unitPriceSnapshot: product.sellingPrice,
        taxSlabSnapshot: product.taxSlab,
        lineSubtotal,
        taxAmount,
        lineTotal,
      };
    }
  );

  const cgstAmount = round2(totalTax / 2);
  const sgstAmount = round2(totalTax - cgstAmount);
  const grandTotal = round2(lines.reduce((acc, l) => acc + l.lineTotal, 0));

  return {
    lines,
    subtotal: grossSum,
    discountAmount,
    cgstAmount,
    sgstAmount,
    taxTotal: totalTax,
    grandTotal,
  };
}

export function buildWhatsAppShareUrl(phone: string | undefined, message: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  const encoded = encodeURIComponent(message);
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (cell: string | number) => {
    const str = String(cell ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
