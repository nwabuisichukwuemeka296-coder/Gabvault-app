import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { categoriesApi, productsApi, stockApi } from '../api/client';
import { PlusIcon, SearchIcon } from '../components/Icons';
import { Modal } from '../components/Modal';
import { EmptyState, ErrorBanner, LoadingState, StockBadge } from '../components/StateFeedback';
import { useAuth } from '../context/useAuth';
import { formatCurrency } from '../utils/formatters';

const EMPTY_PRODUCT_FORM = {
  sku: '',
  name: '',
  description: '',
  categoryId: '',
  unitPrice: '',
  costPrice: '0',
  stockQuantity: '0',
  lowStockThreshold: '10',
  unit: 'pcs',
};

export function ProductsPage() {
  const { hasRole } = useAuth();
  const canManage = hasRole('admin', 'manager');
  const [searchParams] = useSearchParams();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [stockStatus, setStockStatus] = useState(searchParams.get('stockStatus') || 'all');
  const [sortBy, setSortBy] = useState('newest');

  // Product Create/Edit Modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(EMPTY_PRODUCT_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [formErrorBanner, setFormErrorBanner] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);

  // Stock Adjustment Modal
  const [stockTarget, setStockTarget] = useState(null);
  const [movementType, setMovementType] = useState('RESTOCK');
  const [quantityChange, setQuantityChange] = useState('10');
  const [reason, setReason] = useState('');
  const [stockSaving, setStockSaving] = useState(false);
  const [stockError, setStockError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [prodRes, catRes] = await Promise.all([
        productsApi.list({ search, categoryId, stockStatus, sortBy, limit: 100 }),
        categoriesApi.list(),
      ]);
      setProducts(prodRes.data.products);
      setCategories(catRes.data.categories);
    } catch (err) {
      setError(err.message || 'Failed to load products.');
    } finally {
      setLoading(false);
    }
  }, [search, categoryId, stockStatus, sortBy]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadData]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setForm({
      ...EMPTY_PRODUCT_FORM,
      categoryId: categories[0]?.id ? String(categories[0].id) : '',
    });
    setFormErrors({});
    setFormErrorBanner('');
    setProductModalOpen(true);
  };

  const openEditModal = (product) => {
    setEditingProduct(product);
    setForm({
      sku: product.sku,
      name: product.name,
      description: product.description || '',
      categoryId: String(product.category_id),
      unitPrice: String(product.unit_price),
      costPrice: String(product.cost_price),
      stockQuantity: String(product.stock_quantity),
      lowStockThreshold: String(product.low_stock_threshold),
      unit: product.unit || 'pcs',
    });
    setFormErrors({});
    setFormErrorBanner('');
    setProductModalOpen(true);
  };

  const validateProductForm = () => {
    const errs = {};
    if (!form.sku.trim()) errs.sku = 'SKU is required.';
    if (!form.name.trim()) errs.name = 'Product name is required.';
    if (!form.categoryId) errs.categoryId = 'Select a category.';
    if (form.unitPrice === '' || Number(form.unitPrice) < 0) errs.unitPrice = 'Enter a valid selling price.';
    if (Number(form.costPrice) < 0) errs.costPrice = 'Cost price cannot be negative.';
    if (Number(form.stockQuantity) < 0 || !Number.isInteger(Number(form.stockQuantity))) {
      errs.stockQuantity = 'Stock quantity must be a whole number (0 or more).';
    }
    if (Number(form.lowStockThreshold) < 0 || !Number.isInteger(Number(form.lowStockThreshold))) {
      errs.lowStockThreshold = 'Threshold must be a whole number (0 or more).';
    }
    return errs;
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setFormErrorBanner('');
    const errs = validateProductForm();
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingProduct(true);
    try {
      const payload = {
        sku: form.sku.trim().toUpperCase(),
        name: form.name.trim(),
        description: form.description.trim(),
        categoryId: Number(form.categoryId),
        unitPrice: Number(form.unitPrice),
        costPrice: Number(form.costPrice || 0),
        stockQuantity: Number(form.stockQuantity),
        lowStockThreshold: Number(form.lowStockThreshold),
        unit: form.unit.trim() || 'pcs',
      };

      if (editingProduct) {
        await productsApi.update(editingProduct.id, payload);
        setSuccessMsg(`Updated "${payload.name}".`);
      } else {
        await productsApi.create(payload);
        setSuccessMsg(`Added "${payload.name}" to inventory.`);
      }
      setProductModalOpen(false);
      loadData();
    } catch (err) {
      setFormErrorBanner(err.message || 'Could not save product.');
      if (err.details) setFormErrors(err.details);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (product) => {
    if (!window.confirm(`Delete "${product.name}" (${product.sku})?`)) return;
    setError('');
    try {
      await productsApi.remove(product.id);
      setSuccessMsg(`Deleted "${product.name}".`);
      loadData();
    } catch (err) {
      if (err.status === 409 && window.confirm(`${err.message}\n\nArchive this product instead?`)) {
        await productsApi.remove(product.id, true);
        setSuccessMsg(`Archived "${product.name}".`);
        loadData();
      } else {
        setError(err.message || 'Could not delete product.');
      }
    }
  };

  const handleAdjustStock = async (e) => {
    e.preventDefault();
    setStockError('');
    const delta = Number(quantityChange);
    if (!Number.isInteger(delta) || delta === 0) {
      setStockError('Enter a non-zero whole number (use negative only for Adjustments).');
      return;
    }

    setStockSaving(true);
    try {
      await stockApi.adjust({
        productId: stockTarget.id,
        movementType,
        quantityChange: delta,
        reason: reason.trim(),
      });
      setSuccessMsg(`Stock updated for "${stockTarget.name}".`);
      setStockTarget(null);
      setReason('');
      loadData();
    } catch (err) {
      setStockError(err.message || 'Stock adjustment failed.');
    } finally {
      setStockSaving(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Products & Inventory</h1>
          <p className="page-subtitle">Manage catalog pricing, stock thresholds, and live unit quantities.</p>
        </div>
        {canManage && (
          <div className="header-actions">
            <button type="button" className="btn btn-primary" onClick={openCreateModal}>
              <PlusIcon /> Add Product
            </button>
          </div>
        )}
      </div>

      {successMsg && (
        <div className="alert alert-success">
          <span>{successMsg}</span>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setSuccessMsg('')}>Dismiss</button>
        </div>
      )}
      <ErrorBanner message={error} onRetry={loadData} onDismiss={() => setError('')} />

      <div className="card">
        <div className="filters-bar">
          <div className="search-box">
            <SearchIcon />
            <input
              type="search"
              className="input search-input"
              placeholder="Search by product name, SKU, or description..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            aria-label="Filter by category"
            className="select select-inline"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>{cat.name}</option>
            ))}
          </select>

          <select
            aria-label="Filter by stock status"
            className="select select-inline"
            value={stockStatus}
            onChange={(e) => setStockStatus(e.target.value)}
          >
            <option value="all">All Stock States</option>
            <option value="in">In Stock</option>
            <option value="low">Low Stock</option>
            <option value="out">Out of Stock</option>
            <option value="low_or_out">Low & Out of Stock</option>
          </select>

          <select
            aria-label="Sort products"
            className="select select-inline"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="newest">Newest First</option>
            <option value="name">Name (A–Z)</option>
            <option value="stock_asc">Stock: Low to High</option>
            <option value="stock_desc">Stock: High to Low</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>

        {loading ? (
          <LoadingState message="Loading product catalog..." />
        ) : products.length === 0 ? (
          <EmptyState
            title="No matching products"
            description="Try clearing your search or filters, or add a new product to the inventory."
            action={
              canManage && (
                <button type="button" className="btn btn-primary" onClick={openCreateModal}>
                  <PlusIcon /> Add Product
                </button>
              )
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Unit Price</th>
                  <th>Stock Status</th>
                  <th>Threshold</th>
                  {canManage && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="tabular"><code>{p.sku}</code></td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{p.name}</div>
                      {p.description && (
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', maxWidth: 280, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {p.description}
                        </div>
                      )}
                    </td>
                    <td><span className="badge badge-neutral">{p.category_name}</span></td>
                    <td className="tabular">
                      <strong>{formatCurrency(p.unit_price)}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>per {p.unit}</div>
                    </td>
                    <td><StockBadge quantity={p.stock_quantity} threshold={p.low_stock_threshold} /></td>
                    <td className="tabular">{p.low_stock_threshold} {p.unit}</td>
                    {canManage && (
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            onClick={() => {
                              setStockTarget(p);
                              setMovementType('RESTOCK');
                              setQuantityChange('10');
                              setReason('');
                              setStockError('');
                            }}
                          >
                            Stock
                          </button>
                          <button type="button" className="btn btn-sm btn-secondary" onClick={() => openEditModal(p)}>
                            Edit
                          </button>
                          <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDeleteProduct(p)}>
                            Delete
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      <Modal
        isOpen={productModalOpen}
        title={editingProduct ? `Edit Product — ${editingProduct.sku}` : 'Add New Product'}
        onClose={() => setProductModalOpen(false)}
      >
        <form onSubmit={handleSaveProduct} noValidate>
          <ErrorBanner message={formErrorBanner} onDismiss={() => setFormErrorBanner('')} />
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="prod-sku" className="form-label">SKU Code</label>
              <input
                id="prod-sku"
                className="input"
                placeholder="GV-EL-105"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                required
              />
              {formErrors.sku && <span className="field-error">{formErrors.sku}</span>}
            </div>

            <div className="form-field">
              <label htmlFor="prod-category" className="form-label">Category</label>
              <select
                id="prod-category"
                className="select"
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                required
              >
                <option value="">Select category...</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              {formErrors.categoryId && <span className="field-error">{formErrors.categoryId}</span>}
            </div>

            <div className="form-field full">
              <label htmlFor="prod-name" className="form-label">Product Name</label>
              <input
                id="prod-name"
                className="input"
                placeholder="e.g., Anker 65W GaN Charger"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
              {formErrors.name && <span className="field-error">{formErrors.name}</span>}
            </div>

            <div className="form-field full">
              <label htmlFor="prod-desc" className="form-label">Description (optional)</label>
              <textarea
                id="prod-desc"
                rows={2}
                className="textarea"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <div className="form-field">
              <label htmlFor="prod-price" className="form-label">Selling Price (₦)</label>
              <input
                id="prod-price"
                type="number"
                step="0.01"
                min="0"
                className="input"
                value={form.unitPrice}
                onChange={(e) => setForm({ ...form, unitPrice: e.target.value })}
                required
              />
              {formErrors.unitPrice && <span className="field-error">{formErrors.unitPrice}</span>}
            </div>

            <div className="form-field">
              <label htmlFor="prod-cost" className="form-label">Cost Price (₦)</label>
              <input
                id="prod-cost"
                type="number"
                step="0.01"
                min="0"
                className="input"
                value={form.costPrice}
                onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
              />
              {formErrors.costPrice && <span className="field-error">{formErrors.costPrice}</span>}
            </div>

            <div className="form-field">
              <label htmlFor="prod-stock" className="form-label">Stock Quantity</label>
              <input
                id="prod-stock"
                type="number"
                min="0"
                className="input"
                value={form.stockQuantity}
                onChange={(e) => setForm({ ...form, stockQuantity: e.target.value })}
              />
              {formErrors.stockQuantity && <span className="field-error">{formErrors.stockQuantity}</span>}
            </div>

            <div className="form-field">
              <label htmlFor="prod-threshold" className="form-label">Low-Stock Alert Threshold</label>
              <input
                id="prod-threshold"
                type="number"
                min="0"
                className="input"
                value={form.lowStockThreshold}
                onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })}
              />
              {formErrors.lowStockThreshold && <span className="field-error">{formErrors.lowStockThreshold}</span>}
            </div>

            <div className="form-field full">
              <label htmlFor="prod-unit" className="form-label">Unit Label</label>
              <input
                id="prod-unit"
                className="input"
                placeholder="pcs, box, ream, pack..."
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setProductModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingProduct}>
              {savingProduct ? 'Saving...' : editingProduct ? 'Save Changes' : 'Create Product'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Stock Movement Adjustment Modal */}
      <Modal
        isOpen={Boolean(stockTarget)}
        title={`Adjust Stock — ${stockTarget?.name || ''}`}
        onClose={() => setStockTarget(null)}
        maxWidth={460}
      >
        <form onSubmit={handleAdjustStock} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <ErrorBanner message={stockError} onDismiss={() => setStockError('')} />
          <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            Current balance: <strong>{stockTarget?.stock_quantity} {stockTarget?.unit}</strong>
          </p>

          <div className="form-field">
            <label htmlFor="adj-type" className="form-label">Movement Type</label>
            <select
              id="adj-type"
              className="select"
              value={movementType}
              onChange={(e) => setMovementType(e.target.value)}
            >
              <option value="RESTOCK">RESTOCK (Add incoming stock)</option>
              <option value="ADJUSTMENT">ADJUSTMENT (+ or - stock correction)</option>
              <option value="RETURN">RETURN (Customer return to shelf)</option>
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="adj-qty" className="form-label">
              Quantity Change {movementType === 'ADJUSTMENT' ? '(positive or negative)' : '(positive)'}
            </label>
            <input
              id="adj-qty"
              type="number"
              className="input"
              value={quantityChange}
              onChange={(e) => setQuantityChange(e.target.value)}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="adj-reason" className="form-label">Reason / Reference</label>
            <input
              id="adj-reason"
              className="input"
              placeholder="e.g., Weekly supplier restock or damaged unit write-off"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setStockTarget(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={stockSaving}>
              {stockSaving ? 'Saving...' : 'Apply Movement'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
