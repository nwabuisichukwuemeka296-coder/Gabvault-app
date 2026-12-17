import { useCallback, useEffect, useMemo, useState } from 'react';
import { productsApi, salesApi } from '../api/client';
import { CartIcon, SearchIcon } from '../components/Icons';
import { Modal } from '../components/Modal';
import { EmptyState, ErrorBanner, LoadingState, StockBadge } from '../components/StateFeedback';
import { formatCurrency, formatDateTime, getPresetRange } from '../utils/formatters';

export function SalesPage() {
  const [activeTab, setActiveTab] = useState('pos');

  // POS State
  const [catalog, setCatalog] = useState([]);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [cart, setCart] = useState([]);
  const [customerName, setCustomerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [notes, setNotes] = useState('');
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [posError, setPosError] = useState('');

  // History State
  const [sales, setSales] = useState([]);
  const [summary, setSummary] = useState({});
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [historyMethod, setHistoryMethod] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Receipt Modal
  const [receiptSale, setReceiptSale] = useState(null);
  const [receiptLoading, setReceiptLoading] = useState(false);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const res = await productsApi.list({ search: catalogSearch, limit: 100 });
      setCatalog(res.data.products);
    } catch (err) {
      setPosError(err.message || 'Failed to load products for POS.');
    } finally {
      setCatalogLoading(false);
    }
  }, [catalogSearch]);

  const loadSalesHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const res = await salesApi.list({
        search: historySearch,
        paymentMethod: historyMethod,
        startDate,
        endDate,
        limit: 50,
      });
      setSales(res.data.sales);
      setSummary(res.data.summary);
    } catch (err) {
      setHistoryError(err.message || 'Failed to load sales history.');
    } finally {
      setHistoryLoading(false);
    }
  }, [historySearch, historyMethod, startDate, endDate]);

  useEffect(() => {
    const t = setTimeout(loadCatalog, 150);
    return () => clearTimeout(t);
  }, [loadCatalog]);

  useEffect(() => {
    if (activeTab === 'history') {
      const t = setTimeout(loadSalesHistory, 150);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [activeTab, loadSalesHistory]);

  const addToCart = (product) => {
    setPosError('');
    if (product.stock_quantity <= 0) return;

    setCart((prev) => {
      const existing = prev.find((item) => item.productId === product.id);
      if (existing) {
        if (existing.quantity >= product.stock_quantity) {
          setPosError(`Only ${product.stock_quantity} ${product.unit} of "${product.name}" available in stock.`);
          return prev;
        }
        return prev.map((item) =>
          item.productId === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          unitPrice: Number(product.unit_price),
          maxStock: product.stock_quantity,
          unit: product.unit,
          quantity: 1,
        },
      ];
    });
  };

  const updateCartQty = (productId, nextQty) => {
    setPosError('');
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((item) => item.productId !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((item) => {
        if (item.productId !== productId) return item;
        const clamped = Math.min(nextQty, item.maxStock);
        if (nextQty > item.maxStock) {
          setPosError(`Maximum available stock for "${item.name}" is ${item.maxStock}.`);
        }
        return { ...item, quantity: clamped };
      })
    );
  };

  const cartTotals = useMemo(() => {
    return cart.reduce(
      (acc, item) => ({
        units: acc.units + item.quantity,
        amount: acc.amount + item.unitPrice * item.quantity,
      }),
      { units: 0, amount: 0 }
    );
  }, [cart]);

  const handleCompleteSale = async (e) => {
    e.preventDefault();
    setPosError('');
    if (cart.length === 0) {
      setPosError('Add at least one item to the cart before checking out.');
      return;
    }

    setCheckoutLoading(true);
    try {
      const res = await salesApi.create({
        customerName: customerName.trim(),
        paymentMethod,
        notes: notes.trim(),
        items: cart.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
      });
      setCart([]);
      setCustomerName('');
      setNotes('');
      setReceiptSale(res.data.sale);
      loadCatalog();
    } catch (err) {
      setPosError(err.message || 'Could not record sale.');
    } finally {
      setCheckoutLoading(false);
    }
  };

  const openSaleReceipt = async (saleId) => {
    setReceiptLoading(true);
    try {
      const res = await salesApi.getById(saleId);
      setReceiptSale(res.data.sale);
    } catch (err) {
      setHistoryError(err.message || 'Unable to load receipt details.');
    } finally {
      setReceiptLoading(false);
    }
  };

  const applyDatePreset = (preset) => {
    const r = getPresetRange(preset);
    setStartDate(r.startDate);
    setEndDate(r.endDate);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Sales & Point of Sale</h1>
          <p className="page-subtitle">Record customer transactions with automatic stock deduction and receipt tracking.</p>
        </div>
        <div className="tabs">
          <button
            type="button"
            className={`tab-btn ${activeTab === 'pos' ? 'active' : ''}`}
            onClick={() => setActiveTab('pos')}
          >
            New Sale (POS)
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => setActiveTab('history')}
          >
            Sales History & Summaries
          </button>
        </div>
      </div>

      {activeTab === 'pos' ? (
        <div className="pos-layout">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Select Products</h2>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Click a product to add it to the sale
              </span>
            </div>

            <div className="filters-bar">
              <div className="search-box">
                <SearchIcon />
                <input
                  type="search"
                  className="input search-input"
                  placeholder="Search products by name or SKU..."
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                />
              </div>
            </div>

            {catalogLoading ? (
              <LoadingState message="Loading available products..." />
            ) : catalog.length === 0 ? (
              <EmptyState title="No products found" description="Try another search query or add products in Inventory." />
            ) : (
              <div className="pos-catalog-grid">
                {catalog.map((product) => {
                  const out = product.stock_quantity <= 0;
                  return (
                    <button
                      key={product.id}
                      type="button"
                      className="pos-product-tile"
                      disabled={out}
                      onClick={() => addToCart(product)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <code style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>{product.sku}</code>
                        <StockBadge quantity={product.stock_quantity} threshold={product.low_stock_threshold} />
                      </div>
                      <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                        {product.name}
                      </div>
                      <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="tabular" style={{ fontWeight: 800, color: 'var(--brand-primary)' }}>
                          {formatCurrency(product.unit_price)}
                        </span>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>/{product.unit}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="card" style={{ position: 'sticky', top: 20 }}>
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CartIcon size={18} />
                <h2 className="card-title">Current Sale Cart</h2>
              </div>
              {cart.length > 0 && (
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => setCart([])}>
                  Clear
                </button>
              )}
            </div>

            <ErrorBanner message={posError} onDismiss={() => setPosError('')} />

            {cart.length === 0 ? (
              <EmptyState
                title="Cart is empty"
                description="Select products from the left panel to start a transaction."
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
                {cart.map((item) => (
                  <div
                    key={item.productId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '10px 12px',
                      background: 'var(--bg-subtle)',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-color)',
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{item.name}</div>
                      <div className="tabular" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {formatCurrency(item.unitPrice)} × {item.quantity} = <strong>{formatCurrency(item.unitPrice * item.quantity)}</strong>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        onClick={() => updateCartQty(item.productId, item.quantity - 1)}
                        aria-label={`Decrease ${item.name} quantity`}
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min="1"
                        max={item.maxStock}
                        value={item.quantity}
                        onChange={(e) => updateCartQty(item.productId, Number(e.target.value) || 1)}
                        className="input tabular"
                        style={{ width: 56, textAlign: 'center', padding: '5px 6px' }}
                        aria-label={`${item.name} quantity`}
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        onClick={() => updateCartQty(item.productId, item.quantity + 1)}
                        aria-label={`Increase ${item.name} quantity`}
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleCompleteSale} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="form-field">
                <label htmlFor="pos-customer" className="form-label">Customer Name</label>
                <input
                  id="pos-customer"
                  className="input"
                  placeholder="Walk-in Customer"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label htmlFor="pos-payment" className="form-label">Payment Method</label>
                <select
                  id="pos-payment"
                  className="select"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  <option value="cash">Cash</option>
                  <option value="card">Card / POS Terminal</option>
                  <option value="transfer">Bank Transfer</option>
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="pos-notes" className="form-label">Notes (optional)</label>
                <input
                  id="pos-notes"
                  className="input"
                  placeholder="Delivery or invoice reference"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div
                style={{
                  borderTop: '1px solid var(--border-color)',
                  paddingTop: 14,
                  marginTop: 4,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Total ({cartTotals.units} item{cartTotals.units === 1 ? '' : 's'})
                  </div>
                  <div className="tabular" style={{ fontSize: '1.4rem', fontWeight: 800 }}>
                    {formatCurrency(cartTotals.amount)}
                  </div>
                </div>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={checkoutLoading || cart.length === 0}
                >
                  {checkoutLoading ? 'Processing...' : 'Complete Sale'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : (
        <div>
          <div className="kpi-grid">
            <div className="kpi-card">
              <span className="kpi-label">Filtered Revenue</span>
              <span className="kpi-value">{formatCurrency(summary.total_revenue)}</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Transactions</span>
              <span className="kpi-value">{summary.transaction_count || 0}</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Units Sold</span>
              <span className="kpi-value">{Number(summary.total_units_sold || 0).toLocaleString()}</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Average Sale</span>
              <span className="kpi-value">{formatCurrency(summary.average_sale)}</span>
            </div>
          </div>

          <div className="card">
            <div className="filters-bar">
              <div className="search-box">
                <SearchIcon />
                <input
                  type="search"
                  className="input search-input"
                  placeholder="Search receipt #, customer, or cashier..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                />
              </div>

              <select
                aria-label="Filter by payment method"
                className="select select-inline"
                value={historyMethod}
                onChange={(e) => setHistoryMethod(e.target.value)}
              >
                <option value="">All Payment Methods</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="transfer">Transfer</option>
              </select>

              <input
                type="date"
                aria-label="Start date"
                className="input"
                style={{ width: 'auto' }}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
              <input
                type="date"
                aria-label="End date"
                className="input"
                style={{ width: 'auto' }}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />

              <button type="button" className="btn btn-sm btn-secondary" onClick={() => applyDatePreset('today')}>
                Today
              </button>
              <button type="button" className="btn btn-sm btn-secondary" onClick={() => applyDatePreset('all')}>
                Reset
              </button>
            </div>

            <ErrorBanner message={historyError} onRetry={loadSalesHistory} onDismiss={() => setHistoryError('')} />

            {historyLoading ? (
              <LoadingState message="Loading sales history..." />
            ) : sales.length === 0 ? (
              <EmptyState
                title="No sales transactions match"
                description="Try expanding the date range or switch to New Sale (POS) to record a transaction."
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Receipt #</th>
                      <th>Date</th>
                      <th>Customer</th>
                      <th>Cashier</th>
                      <th>Payment</th>
                      <th>Items</th>
                      <th>Total</th>
                      <th>Receipt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sales.map((sale) => (
                      <tr key={sale.id}>
                        <td><code>{sale.receipt_number}</code></td>
                        <td>{formatDateTime(sale.sale_date)}</td>
                        <td>{sale.customer_name || 'Walk-in Customer'}</td>
                        <td>{sale.sold_by_name}</td>
                        <td>
                          <span className="badge badge-neutral" style={{ textTransform: 'uppercase' }}>
                            {sale.payment_method}
                          </span>
                        </td>
                        <td className="tabular">{sale.total_items}</td>
                        <td className="tabular"><strong>{formatCurrency(sale.total_amount)}</strong></td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            disabled={receiptLoading}
                            onClick={() => openSaleReceipt(sale.id)}
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Receipt Modal */}
      <Modal
        isOpen={Boolean(receiptSale)}
        title={`Sale Receipt — ${receiptSale?.receipt_number || ''}`}
        onClose={() => setReceiptSale(null)}
        maxWidth={540}
      >
        {receiptSale && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14, fontSize: '0.88rem' }}>
              <div>
                <div style={{ fontWeight: 800, letterSpacing: '0.05em' }}>GABVAULT STORE</div>
                <div style={{ color: 'var(--text-muted)' }}>Customer: {receiptSale.customer_name || 'Walk-in Customer'}</div>
                <div style={{ color: 'var(--text-muted)' }}>Cashier: {receiptSale.sold_by_name}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div><strong>{receiptSale.receipt_number}</strong></div>
                <div style={{ color: 'var(--text-muted)' }}>{formatDateTime(receiptSale.sale_date)}</div>
                <span className="badge badge-info" style={{ textTransform: 'uppercase', marginTop: 4 }}>
                  {receiptSale.payment_method}
                </span>
              </div>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Qty</th>
                    <th>Price</th>
                    <th>Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {(receiptSale.items || []).map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{item.product_name}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{item.product_sku}</div>
                      </td>
                      <td className="tabular">{item.quantity}</td>
                      <td className="tabular">{formatCurrency(item.unit_price)}</td>
                      <td className="tabular"><strong>{formatCurrency(item.line_total)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, paddingTop: 12, borderTop: '2px solid var(--border-color)' }}>
              <strong>Total Paid ({receiptSale.total_items} items)</strong>
              <strong className="tabular" style={{ fontSize: '1.25rem', color: 'var(--brand-primary)' }}>
                {formatCurrency(receiptSale.total_amount)}
              </strong>
            </div>

            {receiptSale.notes && (
              <p style={{ marginTop: 10, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                Note: {receiptSale.notes}
              </p>
            )}

            <div className="modal-footer no-print">
              <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
                Print Receipt
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setReceiptSale(null)}>
                Done
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
