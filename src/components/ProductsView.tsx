import React, { useMemo, useState } from 'react';
import { FolderPlus, Package, Plus, Power, Search, Tag } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Product, TaxSlab } from '../types/domain';
import { formatINR } from '../utils/format';

export const ProductsView: React.FC = () => {
  const {
    products,
    categories,
    can,
    saveProduct,
    toggleProductActive,
    saveCategory,
  } = useStore();

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'inactive' | 'all'>('active');

  // Product modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [productCode, setProductCode] = useState('');
  const [barcode, setBarcode] = useState('');
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [unit, setUnit] = useState('1 kg');
  const [sellingPrice, setSellingPrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [taxSlab, setTaxSlab] = useState<TaxSlab>(5);
  const [stockQty, setStockQty] = useState('0');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [formError, setFormError] = useState<string | null>(null);

  // Category modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catError, setCatError] = useState<string | null>(null);

  const [bannerError, setBannerError] = useState<string | null>(null);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (statusFilter === 'active' && !p.active) return false;
      if (statusFilter === 'inactive' && p.active) return false;
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.productCode.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, query, categoryFilter, statusFilter]);

  const openCreateModal = () => {
    setEditingId(undefined);
    setProductCode(`SKU-${Math.floor(300 + Math.random() * 699)}`);
    setBarcode(`890171911${Math.floor(100 + Math.random() * 899)}`);
    setName('');
    setCategoryId(categories[0]?.id || '');
    setUnit('1 kg');
    setSellingPrice('');
    setCostPrice('');
    setTaxSlab(5);
    setStockQty('0');
    setLowStockThreshold('5');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (p: Product) => {
    setEditingId(p.id);
    setProductCode(p.productCode);
    setBarcode(p.barcode);
    setName(p.name);
    setCategoryId(p.categoryId);
    setUnit(p.unit);
    setSellingPrice(String(p.sellingPrice));
    setCostPrice(p.costPrice !== undefined ? String(p.costPrice) : '');
    setTaxSlab(p.taxSlab);
    setStockQty(String(p.stockQty));
    setLowStockThreshold(String(p.lowStockThreshold));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedSell = parseFloat(sellingPrice);
    const parsedCost = costPrice.trim() ? parseFloat(costPrice) : undefined;
    const parsedStock = parseInt(stockQty, 10);
    const parsedThreshold = parseInt(lowStockThreshold, 10);

    if (Number.isNaN(parsedSell) || parsedSell < 0) {
      setFormError('Selling price must be zero or positive.');
      return;
    }

    const res = saveProduct({
      id: editingId,
      productCode,
      barcode,
      name,
      categoryId: categoryId || categories[0]?.id || '',
      unit,
      sellingPrice: parsedSell,
      costPrice: parsedCost,
      taxSlab,
      stockQty: Number.isNaN(parsedStock) ? 0 : parsedStock,
      lowStockThreshold: Number.isNaN(parsedThreshold) ? 0 : parsedThreshold,
      active: editingId ? products.find((x) => x.id === editingId)?.active ?? true : true,
    });

    if (!res.ok) {
      setFormError(res.error || 'Could not save product.');
      return;
    }
    setModalOpen(false);
  };

  const handleToggleActive = (productId: string) => {
    setBannerError(null);
    const res = toggleProductActive(productId);
    if (!res.ok) {
      setBannerError(res.error || 'Permission denied.');
    }
  };

  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    setCatError(null);
    const res = saveCategory(catName, catDesc);
    if (!res.ok) {
      setCatError(res.error || 'Unable to save category.');
      return;
    }
    setCatName('');
    setCatDesc('');
  };

  const canEditPrice = can('product:price_edit');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Product Catalogue & Categories
          </h2>
          <p className="text-sm text-slate-500">
            Unique product SKUs, barcode mapping, GST tax slabs, and minimum stock thresholds.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {can('category:manage') && (
            <button
              type="button"
              onClick={() => {
                setCatError(null);
                setCatModalOpen(true);
              }}
              className="h-10 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FolderPlus className="w-4 h-4" />
              <span>Categories ({categories.length})</span>
            </button>
          )}
          {can('product:create') && (
            <button
              type="button"
              onClick={openCreateModal}
              className="h-10 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Product</span>
            </button>
          )}
        </div>
      </div>

      {bannerError && (
        <div role="alert" className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {bannerError}
        </div>
      )}

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, SKU, or barcode..."
              className="w-full h-10 pl-10 pr-4 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg self-start md:self-auto">
          {(
            [
              { id: 'active', label: 'Active' },
              { id: 'inactive', label: 'Inactive' },
              { id: 'all', label: 'All' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Catalogue Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredProducts.length === 0 ? (
          <div className="p-10 text-center">
            <Package className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <div className="text-sm font-medium text-slate-700">No products found</div>
            <p className="text-xs text-slate-500 mt-1">
              Add a new product or adjust your search/status filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Product & SKU</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Barcode</th>
                  <th className="py-3 px-4 text-right">Selling Price</th>
                  <th className="py-3 px-4 text-right">GST</th>
                  <th className="py-3 px-4 text-right">On Hand</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredProducts.map((p) => {
                  const cat = categories.find((c) => c.id === p.categoryId);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{p.name}</div>
                        <div className="text-xs text-slate-500 font-mono">
                          {p.productCode} · {p.unit}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{cat?.name || 'Uncategorized'}</td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-500">{p.barcode || '—'}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatINR(p.sellingPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600">
                        {p.taxSlab}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={
                            p.stockQty === 0
                              ? 'text-red-700 font-semibold'
                              : p.stockQty <= p.lowStockThreshold
                              ? 'text-amber-700 font-semibold'
                              : 'text-slate-900'
                          }
                        >
                          {p.stockQty}
                        </span>
                        <span className="text-xs text-slate-400"> / min {p.lowStockThreshold}</span>
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        {p.active ? (
                          <span className="text-emerald-700 font-medium">Active</span>
                        ) : (
                          <span className="text-slate-500 font-medium">Inactive</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                        {can('product:update') && (
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-teal-700 text-xs font-medium text-slate-700 cursor-pointer"
                          >
                            Edit
                          </button>
                        )}
                        {can('product:deactivate') && (
                          <button
                            type="button"
                            onClick={() => handleToggleActive(p.id)}
                            title={p.active ? 'Deactivate product' : 'Reactivate product'}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-600 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Power className="w-3 h-3" />
                            <span>{p.active ? 'Deactivate' : 'Activate'}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveProduct}
            className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">
              {editingId ? 'Edit Product Details' : 'Create New Product'}
            </h3>

            {formError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Unique Product ID / SKU
                </label>
                <input
                  type="text"
                  required
                  value={productCode}
                  onChange={(e) => setProductCode(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Barcode (EAN / UPC)
                </label>
                <input
                  type="text"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Product Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Britannia Marie Gold Biscuits"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Pack Unit</label>
                <input
                  type="text"
                  required
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="e.g. 500 g, 1 L"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Selling Price (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  disabled={Boolean(editingId && !canEditPrice)}
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Cost Price (₹ opt.)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  disabled={Boolean(editingId && !canEditPrice)}
                  value={costPrice}
                  onChange={(e) => setCostPrice(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">GST Slab</label>
                <select
                  disabled={Boolean(editingId && !canEditPrice)}
                  value={taxSlab}
                  onChange={(e) => setTaxSlab(Number(e.target.value) as TaxSlab)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono disabled:bg-slate-100"
                >
                  <option value={0}>0%</option>
                  <option value={5}>5%</option>
                  <option value={12}>12%</option>
                  <option value={18}>18%</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {editingId ? 'Stock Qty (adjust via Inventory)' : 'Opening Stock Qty'}
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={Boolean(editingId)}
                  value={stockQty}
                  onChange={(e) => setStockQty(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Min Stock Alert Threshold
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-10 px-4 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-10 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium cursor-pointer"
              >
                Save Product
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Category Management Modal */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Product Categories</h3>
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {categories.map((c) => (
                <div key={c.id} className="px-3.5 py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <div className="font-medium text-slate-900 flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-slate-400" />
                      <span>{c.name}</span>
                    </div>
                    {c.description && <div className="text-xs text-slate-500">{c.description}</div>}
                  </div>
                  <span className="text-xs font-mono text-slate-400">
                    {products.filter((p) => p.categoryId === c.id).length} items
                  </span>
                </div>
              ))}
            </div>

            <form onSubmit={handleSaveCategory} className="space-y-3 pt-2 border-t border-slate-200">
              <div className="text-xs font-semibold text-slate-800">Add New Category</div>
              {catError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {catError}
                </div>
              )}
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Category name (e.g. Spices & Masalas)"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
              <input
                type="text"
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Short description (optional)"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
              <button
                type="submit"
                className="w-full h-10 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium cursor-pointer"
              >
                Create Category
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
