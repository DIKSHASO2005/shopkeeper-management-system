import { describe, expect, it } from 'vitest';
import { hasPermission } from '../../src/constants/rbac.js';
import { toCsvString } from '../../src/services/reportsService.js';
import { computeBillTotals } from '../../src/utils/math.js';

describe('computeBillTotals', () => {
  it('computes GST inclusive totals accurately with discount', () => {
    const result = computeBillTotals(
      [
        {
          productId: 'prd_1',
          productCode: 'SKU-1',
          productName: 'Ghee',
          unit: '500 ml',
          sellingPrice: 360,
          taxSlab: 12,
          qty: 2,
        },
        {
          productId: 'prd_2',
          productCode: 'SKU-2',
          productName: 'Salt',
          unit: '1 kg',
          sellingPrice: 28,
          taxSlab: 0,
          qty: 1,
        },
      ],
      10,
      'inclusive'
    );

    expect(result.subtotal).toBe(748);
    expect(result.discountAmount).toBe(74.8);
    expect(result.grandTotal).toBe(673.2);
    expect(result.taxTotal).toBe(69.43);
    expect(result.cgstAmount + result.sgstAmount).toBe(69.43);
  });

  it('computes GST exclusive totals accurately', () => {
    const result = computeBillTotals(
      [
        {
          productId: 'prd_1',
          productCode: 'SKU-1',
          productName: 'Coffee',
          unit: '100 g',
          sellingPrice: 200,
          taxSlab: 18,
          qty: 1,
        },
      ],
      0,
      'exclusive'
    );

    expect(result.subtotal).toBe(200);
    expect(result.taxTotal).toBe(36);
    expect(result.cgstAmount).toBe(18);
    expect(result.sgstAmount).toBe(18);
    expect(result.grandTotal).toBe(236);
  });
});

describe('RBAC permissions matrix', () => {
  it('enforces deny-by-default permissions per role', () => {
    expect(hasPermission('owner', 'invoice:void')).toBe(true);
    expect(hasPermission('owner', 'staff:manage')).toBe(true);
    expect(hasPermission('cashier', 'invoice:create')).toBe(true);
    expect(hasPermission('cashier', 'invoice:void')).toBe(false);
    expect(hasPermission('cashier', 'product:price_edit')).toBe(false);
    expect(hasPermission('inventory', 'purchase:receive')).toBe(true);
    expect(hasPermission('inventory', 'invoice:create')).toBe(false);
    expect(hasPermission(null, 'dashboard:view')).toBe(false);
  });
});

describe('CSV formula injection protection', () => {
  it('prefixes spreadsheet formula starters on string cells while preserving numeric cells', () => {
    const csv = toCsvString(['Name', 'Amount'], [['=CMD()', -50], ['+SUM(1,2)', 100]]);
    expect(csv).toContain("'=CMD()");
    expect(csv).toContain("'+SUM(1,2)");
    expect(csv).toContain(',-50');
  });
});
