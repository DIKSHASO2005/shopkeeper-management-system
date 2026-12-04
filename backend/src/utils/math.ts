import { TaxPolicyMode, TaxSlab } from '../constants/domain.js';

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export interface BillLineCalculationInput {
  productId: string;
  productCode: string;
  productName: string;
  unit: string;
  sellingPrice: number;
  taxSlab: TaxSlab;
  qty: number;
}

export interface ComputedInvoiceLine {
  productId: string;
  productCodeSnapshot: string;
  productNameSnapshot: string;
  unitSnapshot: string;
  qty: number;
  unitPriceSnapshot: number;
  taxSlabSnapshot: TaxSlab;
  lineSubtotal: number;
  taxAmount: number;
  lineTotal: number;
}

export interface ComputedBillTotals {
  lines: ComputedInvoiceLine[];
  subtotal: number;
  discountAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  taxTotal: number;
  grandTotal: number;
}

/**
 * Authoritative server-side bill calculation matching frontend computeBillTotals exactly.
 */
export function computeBillTotals(
  items: BillLineCalculationInput[],
  discountPercent: number,
  taxMode: TaxPolicyMode
): ComputedBillTotals {
  const safeDiscountPct = Math.max(0, Math.min(100, discountPercent));
  let grossSum = 0;
  let totalTax = 0;

  const provisional = items.map((item) => {
    const rawAmount = round2(item.sellingPrice * item.qty);
    grossSum = round2(grossSum + rawAmount);
    return { item, rawAmount };
  });

  const discountFactor = 1 - safeDiscountPct / 100;
  const discountAmount = round2(grossSum * (safeDiscountPct / 100));

  const lines: ComputedInvoiceLine[] = provisional.map(({ item, rawAmount }) => {
    const discountedLineAmount = round2(rawAmount * discountFactor);
    const rate = item.taxSlab / 100;
    let lineSubtotal: number;
    let taxAmount: number;
    let lineTotal: number;

    if (taxMode === 'inclusive') {
      lineTotal = discountedLineAmount;
      lineSubtotal = rate > 0 ? round2(lineTotal / (1 + rate)) : lineTotal;
      taxAmount = round2(lineTotal - lineSubtotal);
    } else {
      lineSubtotal = discountedLineAmount;
      taxAmount = round2(lineSubtotal * rate);
      lineTotal = round2(lineSubtotal + taxAmount);
    }

    totalTax = round2(totalTax + taxAmount);

    return {
      productId: item.productId,
      productCodeSnapshot: item.productCode,
      productNameSnapshot: item.productName,
      unitSnapshot: item.unit,
      qty: item.qty,
      unitPriceSnapshot: item.sellingPrice,
      taxSlabSnapshot: item.taxSlab,
      lineSubtotal,
      taxAmount,
      lineTotal,
    };
  });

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
