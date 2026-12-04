import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { getEnv } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AuditEventModel } from '../models/AuditEvent.js';
import { BackupRecordModel } from '../models/BackupRecord.js';
import { CategoryModel } from '../models/Category.js';
import { CreditLedgerEntryModel } from '../models/CreditLedgerEntry.js';
import { CustomerModel } from '../models/Customer.js';
import { InvoiceModel } from '../models/Invoice.js';
import { MembershipModel } from '../models/Membership.js';
import { OutboxEventModel } from '../models/OutboxEvent.js';
import { PaymentModel } from '../models/Payment.js';
import { ProductModel } from '../models/Product.js';
import { PurchaseModel } from '../models/Purchase.js';
import { SessionModel } from '../models/Session.js';
import { ShopModel } from '../models/Shop.js';
import { StaffInvitationModel } from '../models/StaffInvitation.js';
import { StockMovementModel } from '../models/StockMovement.js';
import { SubscriptionModel } from '../models/Subscription.js';
import { SupplierModel } from '../models/Supplier.js';
import { UserModel } from '../models/User.js';

export async function seedDatabase(options: { reset?: boolean } = {}): Promise<void> {
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000);
  const daysAgo = (d: number) => new Date(now - d * 24 * 3600 * 1000);

  if (options.reset) {
    await Promise.all([
      UserModel.deleteMany({}),
      ShopModel.deleteMany({}),
      MembershipModel.deleteMany({}),
      SessionModel.deleteMany({}),
      StaffInvitationModel.deleteMany({}),
      SubscriptionModel.deleteMany({}),
      CategoryModel.deleteMany({}),
      ProductModel.deleteMany({}),
      CustomerModel.deleteMany({}),
      InvoiceModel.deleteMany({}),
      PaymentModel.deleteMany({}),
      CreditLedgerEntryModel.deleteMany({}),
      StockMovementModel.deleteMany({}),
      SupplierModel.deleteMany({}),
      PurchaseModel.deleteMany({}),
      AuditEventModel.deleteMany({}),
      OutboxEventModel.deleteMany({}),
      BackupRecordModel.deleteMany({}),
    ]);
  } else {
    const existingShops = await ShopModel.countDocuments({}).exec();
    if (existingShops > 0) {
      logger.info('Seed skipped: database already contains shops');
      return;
    }
  }

  const rounds = getEnv().BCRYPT_ROUNDS;
  const [ownerHash, mgrHash, cashHash, invHash, shopbHash] = await Promise.all([
    bcrypt.hash('owner123', rounds),
    bcrypt.hash('manager123', rounds),
    bcrypt.hash('cashier123', rounds),
    bcrypt.hash('stock123', rounds),
    bcrypt.hash('shopb123', rounds),
  ]);

  await ShopModel.insertMany([
    {
      _id: 'shop_annapurna',
      name: 'Annapurna Kirana & Super Mart',
      status: 'active',
      settings: {
        shopName: 'Annapurna Kirana & Super Mart',
        tagline: 'Fresh Daily Groceries & Household Essentials',
        address: 'Shop 14, Ground Floor, Gulmohar Residency, Kothrud',
        city: 'Pune, Maharashtra 411038',
        phone: '9822045120',
        gstin: '27AABCA8921F1Z5',
        timezone: 'Asia/Kolkata',
        currencySymbol: '₹',
        invoicePrefix: 'AKM-26',
        nextInvoiceSeq: 1006,
        taxConfigured: true,
        taxMode: 'inclusive',
        printFormat: 'thermal80',
        allowGuestCashSales: true,
        allowAdvanceCredit: false,
        duplicatePhonePolicy: 'block',
        roleDiscountLimits: { owner: 50, manager: 15, cashier: 5, inventory: 0 },
      },
    },
    {
      _id: 'shop_b_isolation',
      name: 'Mahalaxmi Provision Store (Isolated Tenant)',
      status: 'active',
      settings: {
        shopName: 'Mahalaxmi Provision Store',
        tagline: 'Neighborhood Grocery',
        address: 'MG Road, Nashik',
        city: 'Nashik 422001',
        phone: '9890112233',
        gstin: '27BBCMP1122K1Z8',
        timezone: 'Asia/Kolkata',
        currencySymbol: '₹',
        invoicePrefix: 'MPS-26',
        nextInvoiceSeq: 402,
        taxConfigured: true,
        taxMode: 'inclusive',
        printFormat: 'a4',
        allowGuestCashSales: true,
        allowAdvanceCredit: false,
        duplicatePhonePolicy: 'block',
        roleDiscountLimits: { owner: 50, manager: 15, cashier: 5, inventory: 0 },
      },
    },
  ]);

  await UserModel.insertMany([
    { _id: 'usr_owner_1', name: 'Rajesh Kulkarni', email: 'rajesh@annapurnamart.in', phone: '9822045120', passwordHash: ownerHash, status: 'active', failedLoginAttempts: 0 },
    { _id: 'usr_mgr_1', name: 'Sneha Deshmukh', email: 'sneha@annapurnamart.in', phone: '9822045121', passwordHash: mgrHash, status: 'active', failedLoginAttempts: 0 },
    { _id: 'usr_cash_1', name: 'Amit Patil', email: 'amit@annapurnamart.in', phone: '9822045122', passwordHash: cashHash, status: 'active', failedLoginAttempts: 0 },
    { _id: 'usr_inv_1', name: 'Vikram Jadhav', email: 'vikram@annapurnamart.in', phone: '9822045123', passwordHash: invHash, status: 'active', failedLoginAttempts: 0 },
    { _id: 'usr_shopb_1', name: 'Suresh Tiwari (Shop B)', email: 'suresh@mahalaxmi.in', phone: '9890112233', passwordHash: shopbHash, status: 'active', failedLoginAttempts: 0 },
  ]);

  await MembershipModel.insertMany([
    { _id: 'mem_1', userId: 'usr_owner_1', shopId: 'shop_annapurna', role: 'owner', status: 'active', invitedAt: daysAgo(90) },
    { _id: 'mem_2', userId: 'usr_mgr_1', shopId: 'shop_annapurna', role: 'manager', status: 'active', invitedAt: daysAgo(60) },
    { _id: 'mem_3', userId: 'usr_cash_1', shopId: 'shop_annapurna', role: 'cashier', status: 'active', invitedAt: daysAgo(45) },
    { _id: 'mem_4', userId: 'usr_inv_1', shopId: 'shop_annapurna', role: 'inventory', status: 'active', invitedAt: daysAgo(30) },
    { _id: 'mem_5', userId: 'usr_shopb_1', shopId: 'shop_b_isolation', role: 'owner', status: 'active', invitedAt: daysAgo(30) },
  ]);

  await StaffInvitationModel.insertMany([
    {
      _id: 'inv_1',
      shopId: 'shop_annapurna',
      name: 'Pooja Shinde',
      email: 'pooja.counter@annapurnamart.in',
      phone: '9765432109',
      role: 'cashier',
      token: 'INV-AKM-8492',
      expiresAt: new Date(now + 48 * 3600 * 1000),
      status: 'pending',
      invitedByUserId: 'usr_owner_1',
    },
  ]);

  await SubscriptionModel.insertMany([
    {
      _id: 'sub_1',
      shopId: 'shop_annapurna',
      planName: 'Growth Retail Plan',
      planCode: 'growth',
      priceMonthlyInr: 999,
      billingCycle: 'monthly',
      status: 'active',
      currentPeriodStart: daysAgo(12),
      currentPeriodEnd: new Date(now + 18 * 24 * 3600 * 1000),
    },
    {
      _id: 'sub_2',
      shopId: 'shop_b_isolation',
      planName: 'Starter Kirana Plan',
      planCode: 'starter',
      priceMonthlyInr: 499,
      billingCycle: 'monthly',
      status: 'active',
      currentPeriodStart: daysAgo(10),
      currentPeriodEnd: new Date(now + 20 * 24 * 3600 * 1000),
    },
  ]);

  await CategoryModel.insertMany([
    { _id: 'cat_staples', shopId: 'shop_annapurna', name: 'Staples & Grains', nameLower: 'staples & grains', description: 'Atta, rice, dals, salt, sugar' },
    { _id: 'cat_oils', shopId: 'shop_annapurna', name: 'Cooking Oils & Ghee', nameLower: 'cooking oils & ghee', description: 'Refined oils, mustard oil, cow ghee' },
    { _id: 'cat_dairy', shopId: 'shop_annapurna', name: 'Dairy & Bakery', nameLower: 'dairy & bakery', description: 'Milk, butter, paneer, bread' },
    { _id: 'cat_beverages', shopId: 'shop_annapurna', name: 'Tea, Coffee & Drinks', nameLower: 'tea, coffee & drinks', description: 'Tea, coffee, health drinks' },
    { _id: 'cat_snacks', shopId: 'shop_annapurna', name: 'Snacks & Biscuits', nameLower: 'snacks & biscuits', description: 'Biscuits, namkeen, noodles' },
    { _id: 'cat_home', shopId: 'shop_annapurna', name: 'Home & Personal Care', nameLower: 'home & personal care', description: 'Detergents, soaps, toothpaste' },
    { _id: 'cat_shopb_1', shopId: 'shop_b_isolation', name: 'General', nameLower: 'general', description: 'Shop B category' },
  ]);

  await ProductModel.insertMany([
    { _id: 'prd_1', shopId: 'shop_annapurna', productCode: 'SKU-101', productCodeLower: 'sku-101', barcode: '890171911001', name: 'Aashirvaad Shudh Chakki Atta', categoryId: 'cat_staples', unit: '5 kg', sellingPrice: 265, costPrice: 228, taxSlab: 0, stockQty: 28, lowStockThreshold: 8, active: true, updatedAt: daysAgo(2) },
    { _id: 'prd_2', shopId: 'shop_annapurna', productCode: 'SKU-102', productCodeLower: 'sku-102', barcode: '890171911002', name: 'India Gate Basmati Rice Classic', categoryId: 'cat_staples', unit: '1 kg', sellingPrice: 145, costPrice: 120, taxSlab: 5, stockQty: 42, lowStockThreshold: 10, active: true, updatedAt: daysAgo(3) },
    { _id: 'prd_3', shopId: 'shop_annapurna', productCode: 'SKU-103', productCodeLower: 'sku-103', barcode: '890171911003', name: 'Tata Salt Vacuum Evaporated', categoryId: 'cat_staples', unit: '1 kg', sellingPrice: 28, costPrice: 23, taxSlab: 0, stockQty: 64, lowStockThreshold: 15, active: true, updatedAt: daysAgo(1) },
    { _id: 'prd_4', shopId: 'shop_annapurna', productCode: 'SKU-104', productCodeLower: 'sku-104', barcode: '890171911004', name: 'Toor Dal Unpolished Premium', categoryId: 'cat_staples', unit: '1 kg', sellingPrice: 178, costPrice: 152, taxSlab: 0, stockQty: 6, lowStockThreshold: 10, active: true, updatedAt: hoursAgo(6) },
    { _id: 'prd_6', shopId: 'shop_annapurna', productCode: 'SKU-201', productCodeLower: 'sku-201', barcode: '890171911006', name: 'Fortune Sunlite Refined Oil', categoryId: 'cat_oils', unit: '1 L', sellingPrice: 155, costPrice: 136, taxSlab: 5, stockQty: 4, lowStockThreshold: 10, active: true, updatedAt: hoursAgo(4) },
    { _id: 'prd_7', shopId: 'shop_annapurna', productCode: 'SKU-202', productCodeLower: 'sku-202', barcode: '890171911007', name: 'Gowardhan Pure Cow Ghee', categoryId: 'cat_oils', unit: '500 ml', sellingPrice: 360, costPrice: 318, taxSlab: 12, stockQty: 14, lowStockThreshold: 5, active: true, updatedAt: daysAgo(1) },
    { _id: 'prd_9', shopId: 'shop_annapurna', productCode: 'SKU-301', productCodeLower: 'sku-301', barcode: '890171911009', name: 'Amul Pasteurised Butter', categoryId: 'cat_dairy', unit: '500 g', sellingPrice: 285, costPrice: 256, taxSlab: 12, stockQty: 9, lowStockThreshold: 8, active: true, updatedAt: hoursAgo(2) },
    { _id: 'prd_10', shopId: 'shop_annapurna', productCode: 'SKU-302', productCodeLower: 'sku-302', barcode: '890171911010', name: 'Amul Taaza Toned Milk', categoryId: 'cat_dairy', unit: '1 L', sellingPrice: 74, costPrice: 67, taxSlab: 0, stockQty: 0, lowStockThreshold: 12, active: true, updatedAt: hoursAgo(1) },
    { _id: 'prd_12', shopId: 'shop_annapurna', productCode: 'SKU-401', productCodeLower: 'sku-401', barcode: '890171911012', name: 'Tata Tea Gold', categoryId: 'cat_beverages', unit: '500 g', sellingPrice: 290, costPrice: 248, taxSlab: 5, stockQty: 19, lowStockThreshold: 6, active: true, updatedAt: daysAgo(3) },
    { _id: 'prd_17', shopId: 'shop_annapurna', productCode: 'SKU-601', productCodeLower: 'sku-601', barcode: '890171911017', name: 'Surf Excel Easy Wash Detergent', categoryId: 'cat_home', unit: '1.5 kg', sellingPrice: 210, costPrice: 178, taxSlab: 18, stockQty: 16, lowStockThreshold: 5, active: true, updatedAt: daysAgo(2) },
    { _id: 'prd_20', shopId: 'shop_annapurna', productCode: 'SKU-999', productCodeLower: 'sku-999', barcode: '890171911099', name: 'Diwali Dry Fruit Gift Hamper (Seasonal)', categoryId: 'cat_snacks', unit: '1 Box', sellingPrice: 650, costPrice: 520, taxSlab: 12, stockQty: 0, lowStockThreshold: 0, active: false, updatedAt: daysAgo(15) },
    { _id: 'prd_shopb_1', shopId: 'shop_b_isolation', productCode: 'MPS-001', productCodeLower: 'mps-001', barcode: '999000111222', name: 'Shop B Private Item (Isolated)', categoryId: 'cat_shopb_1', unit: '1 kg', sellingPrice: 999, costPrice: 800, taxSlab: 5, stockQty: 100, lowStockThreshold: 5, active: true, updatedAt: daysAgo(1) },
  ]);

  await CustomerModel.insertMany([
    { _id: 'cust_1', shopId: 'shop_annapurna', name: 'Meera Joshi', phone: '9823114455', address: 'B-204, Gulmohar Residency', creditLimit: 10000, active: true, createdAt: daysAgo(60) },
    { _id: 'cust_2', shopId: 'shop_annapurna', name: 'Rameshwar Tiffin Center', phone: '9850223344', address: 'Lane 4, Karve Road', creditLimit: 25000, active: true, createdAt: daysAgo(45) },
    { _id: 'cust_3', shopId: 'shop_annapurna', name: 'Ananya Gokhale', phone: '9764118899', address: 'Flat 12, Shanti Niketan', creditLimit: 5000, active: true, createdAt: daysAgo(30) },
    { _id: 'cust_4', shopId: 'shop_annapurna', name: 'Sandeep Kale', phone: '9822990011', address: 'Paud Road', creditLimit: 3000, active: true, createdAt: daysAgo(20) },
    { _id: 'cust_5', shopId: 'shop_annapurna', name: 'Prakash Chavan (Old Account)', phone: '9811002299', address: 'Moved out', creditLimit: 5000, active: false, createdAt: daysAgo(110) },
  ]);

  await InvoiceModel.insertMany([
    {
      _id: 'inv_1001',
      shopId: 'shop_annapurna',
      invoiceNo: 'AKM-26-1001',
      idempotencyKey: 'seed-idem-1001',
      customerId: 'cust_2',
      customerNameSnapshot: 'Rameshwar Tiffin Center',
      customerPhoneSnapshot: '9850223344',
      lines: [
        { id: 'il_1', shopId: 'shop_annapurna', invoiceId: 'inv_1001', productId: 'prd_1', productCodeSnapshot: 'SKU-101', productNameSnapshot: 'Aashirvaad Shudh Chakki Atta', unitSnapshot: '5 kg', qty: 4, unitPriceSnapshot: 265, taxSlabSnapshot: 0, lineSubtotal: 1060, taxAmount: 0, lineTotal: 1060 },
        { id: 'il_2', shopId: 'shop_annapurna', invoiceId: 'inv_1001', productId: 'prd_6', productCodeSnapshot: 'SKU-201', productNameSnapshot: 'Fortune Sunlite Refined Oil', unitSnapshot: '1 L', qty: 6, unitPriceSnapshot: 155, taxSlabSnapshot: 5, lineSubtotal: 885.71, taxAmount: 44.29, lineTotal: 930 },
        { id: 'il_3', shopId: 'shop_annapurna', invoiceId: 'inv_1001', productId: 'prd_4', productCodeSnapshot: 'SKU-104', productNameSnapshot: 'Toor Dal Unpolished Premium', unitSnapshot: '1 kg', qty: 5, unitPriceSnapshot: 178, taxSlabSnapshot: 0, lineSubtotal: 890, taxAmount: 0, lineTotal: 890 },
      ],
      subtotal: 2880,
      discountPercent: 0,
      discountAmount: 0,
      cgstAmount: 22.15,
      sgstAmount: 22.14,
      taxTotal: 44.29,
      taxModeSnapshot: 'inclusive',
      grandTotal: 2880,
      paidAmount: 1000,
      creditAmount: 1880,
      paymentMethod: 'partial',
      status: 'completed',
      cashierId: 'usr_owner_1',
      cashierName: 'Rajesh Kulkarni',
      createdAt: daysAgo(2),
      whatsappShareStatus: 'share_opened',
    },
    {
      _id: 'inv_1002',
      shopId: 'shop_annapurna',
      invoiceNo: 'AKM-26-1002',
      idempotencyKey: 'seed-idem-1002',
      customerId: 'cust_1',
      customerNameSnapshot: 'Meera Joshi',
      customerPhoneSnapshot: '9823114455',
      lines: [
        { id: 'il_4', shopId: 'shop_annapurna', invoiceId: 'inv_1002', productId: 'prd_7', productCodeSnapshot: 'SKU-202', productNameSnapshot: 'Gowardhan Pure Cow Ghee', unitSnapshot: '500 ml', qty: 2, unitPriceSnapshot: 360, taxSlabSnapshot: 12, lineSubtotal: 642.86, taxAmount: 77.14, lineTotal: 720 },
      ],
      subtotal: 720,
      discountPercent: 0,
      discountAmount: 0,
      cgstAmount: 38.57,
      sgstAmount: 38.57,
      taxTotal: 77.14,
      taxModeSnapshot: 'inclusive',
      grandTotal: 720,
      paidAmount: 0,
      creditAmount: 720,
      paymentMethod: 'credit',
      status: 'completed',
      cashierId: 'usr_cash_1',
      cashierName: 'Amit Patil',
      createdAt: daysAgo(1),
      whatsappShareStatus: 'share_opened',
    },
    {
      _id: 'inv_shopb_901',
      shopId: 'shop_b_isolation',
      invoiceNo: 'MPS-26-0401',
      idempotencyKey: 'seed-shopb-901',
      customerNameSnapshot: 'Confidential Shop B Customer',
      lines: [],
      subtotal: 4200,
      discountPercent: 0,
      discountAmount: 0,
      cgstAmount: 100,
      sgstAmount: 100,
      taxTotal: 200,
      taxModeSnapshot: 'inclusive',
      grandTotal: 4200,
      paidAmount: 4200,
      creditAmount: 0,
      paymentMethod: 'cash',
      status: 'completed',
      cashierId: 'usr_shopb_1',
      cashierName: 'Suresh Tiwari (Shop B)',
      createdAt: hoursAgo(2),
      whatsappShareStatus: 'not_shared',
    },
  ]);

  await PaymentModel.insertMany([
    { _id: 'pay_1', shopId: 'shop_annapurna', invoiceId: 'inv_1001', customerId: 'cust_2', method: 'upi', amount: 1000, kind: 'sale_payment', reference: 'PAY-1001', occurredAt: daysAgo(2), actorId: 'usr_owner_1', actorName: 'Rajesh Kulkarni' },
    { _id: 'pay_2', shopId: 'shop_annapurna', customerId: 'cust_2', method: 'upi', amount: 500, kind: 'credit_repayment', reference: 'REP-2001', occurredAt: daysAgo(1), actorId: 'usr_owner_1', actorName: 'Rajesh Kulkarni' },
  ]);

  await CreditLedgerEntryModel.insertMany([
    { _id: 'cle_1', shopId: 'shop_annapurna', customerId: 'cust_2', invoiceId: 'inv_1001', reference: 'AKM-26-1001', type: 'credit_charge', amount: 1880, resultingBalance: 1880, note: 'Unpaid credit on bill AKM-26-1001', actorId: 'usr_owner_1', actorName: 'Rajesh Kulkarni', occurredAt: daysAgo(2) },
    { _id: 'cle_2', shopId: 'shop_annapurna', customerId: 'cust_2', paymentId: 'pay_2', reference: 'REP-2001', type: 'repayment', amount: -500, resultingBalance: 1380, paymentMethod: 'upi', note: 'Partial UPI settlement', actorId: 'usr_owner_1', actorName: 'Rajesh Kulkarni', occurredAt: daysAgo(1) },
    { _id: 'cle_3', shopId: 'shop_annapurna', customerId: 'cust_1', invoiceId: 'inv_1002', reference: 'AKM-26-1002', type: 'credit_charge', amount: 720, resultingBalance: 720, note: 'Monthly household udhaar bill', actorId: 'usr_cash_1', actorName: 'Amit Patil', occurredAt: daysAgo(1) },
  ]);

  await SupplierModel.insertMany([
    { _id: 'sup_1', shopId: 'shop_annapurna', name: 'Sahyadri Wholesale Distributors', contactName: 'Mahesh Sawant', phone: '9822100200', gstin: '27AAACS4421R1Z2', address: 'Market Yard, Pune', active: true },
    { _id: 'sup_2', shopId: 'shop_annapurna', name: 'Deccan Dairy & Agro Agency', contactName: 'Nitin Pawar', phone: '9823400500', gstin: '27BBBCD8831M1Z9', address: 'Swargate, Pune', active: true },
  ]);

  await PurchaseModel.insertMany([
    {
      _id: 'pur_2',
      shopId: 'shop_annapurna',
      purchaseNo: 'PO-26-042',
      supplierId: 'sup_2',
      supplierNameSnapshot: 'Deccan Dairy & Agro Agency',
      lines: [
        { productId: 'prd_10', productNameSnapshot: 'Amul Taaza Toned Milk', orderedQty: 24, receivedQty: 0, unitCost: 67 },
        { productId: 'prd_6', productNameSnapshot: 'Fortune Sunlite Refined Oil', orderedQty: 20, receivedQty: 0, unitCost: 136 },
      ],
      totalCost: 4328,
      status: 'draft',
      notes: 'Pending morning delivery',
      createdAt: hoursAgo(3),
      actorName: 'Sneha Deshmukh',
    },
  ]);

  await AuditEventModel.insertMany([
    { _id: 'aud_1', shopId: 'shop_annapurna', correlationId: 'req_90a1', actorId: 'usr_owner_1', actorName: 'Rajesh Kulkarni', actorRole: 'owner', action: 'settings:tax_configured', entityType: 'ShopSettings', entityRef: 'shop_annapurna', summary: 'Confirmed GST inclusive billing policy', outcome: 'success', timestamp: daysAgo(12) },
  ]);

  await BackupRecordModel.insertMany([
    { _id: 'bkp_1', shopId: 'shop_annapurna', timestamp: hoursAgo(10), status: 'completed', storageRef: 's3://sms-backups-ap-south/shop_annapurna/2026-12-02T22:00Z.enc', recordCount: 142, triggeredBy: 'Scheduled Daily Backup' },
  ]);

  logger.info('Seeded Shopkeeper Management System database');
}

const isCli = process.argv[1] && process.argv[1].endsWith('seed.ts');
if (isCli) {
  connectDatabase()
    .then(() => seedDatabase({ reset: process.argv.includes('--reset') }))
    .then(() => disconnectDatabase())
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
