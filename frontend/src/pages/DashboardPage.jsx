import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { dashboardApi, stockApi } from '../api/client';
import { AlertIcon, CartIcon, PlusIcon } from '../components/Icons';
import { Modal } from '../components/Modal';
import { EmptyState, ErrorBanner, LoadingState, StockBadge } from '../components/StateFeedback';
import { useAuth } from '../context/useAuth';
import { formatCurrency, formatDateTime, formatShortDate, getPresetRange } from '../utils/formatters';

export function DashboardPage() {
  const { hasRole } = useAuth();
  const canRestock = hasRole('admin', 'manager');

  const [preset, setPreset] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Quick restock modal state
  const [restockProduct, setRestockProduct] = useState(null);
  const [restockQty, setRestockQty] = useState('10');
  const [restockReason, setRestockReason] = useState('');
  const [restockLoading, setRestockLoading] = useState(false);
  const [restockError, setRestockError] = useState('');

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await dashboardApi.getSummary({ startDate, endDate });
      setData(res.data);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchDashboard();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchDashboard]);

  const applyPreset = (nextPreset) => {
    setPreset(nextPreset);
    const range = getPresetRange(nextPreset);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
  };

  const handleQuickRestock = async (e) => {
    e.preventDefault();
    setRestockError('');
    const qty = Number(restockQty);
    if (!Number.isInteger(qty) || qty <= 0) {
      setRestockError('Enter a positive whole number to restock.');
      return;
    }

    setRestockLoading(true);
    try {
      await stockApi.adjust({
        productId: restockProduct.id,
        movementType: 'RESTOCK',
        quantityChange: qty,
        reason: restockReason.trim() || 'Quick restock from low-stock alert',
      });
      setRestockProduct(null);
      setRestockQty('10');
      setRestockReason('');
      fetchDashboard();
    } catch (err) {
      setRestockError(err.message || 'Unable to restock product.');
    } finally {
      setRestockLoading(false);
    }
  };

  const salesStats = data?.salesStats || {};
  const inventoryStats = data?.inventoryStats || {};
  const dailyTrend = data?.dailyTrend || [];
  const maxDailyRevenue = Math.max(...dailyTrend.map((d) => Number(d.revenue || 0)), 1);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Performance Overview</h1>
          <p className="page-subtitle">Real-time inventory valuation, low-stock alerts, and sales summaries.</p>
        </div>
        <div className="header-actions">
          <Link to="/sales" className="btn btn-primary">
            <CartIcon size={16} />
            Record New Sale
          </Link>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 20, padding: '14px 18px' }}>
        <div className="filters-bar" style={{ marginBottom: 0 }}>
          <div className="tabs" role="group" aria-label="Date range presets">
            {[
              { id: 'all', label: 'All Time' },
              { id: 'today', label: 'Today' },
              { id: '7d', label: '7 Days' },
              { id: '30d', label: '30 Days' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                className={`tab-btn ${preset === item.id ? 'active' : ''}`}
                onClick={() => applyPreset(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginLeft: 'auto' }}>
            <label htmlFor="dash-start" className="form-label">From</label>
            <input
              id="dash-start"
              type="date"
              className="input"
              style={{ width: 'auto' }}
              value={startDate}
              onChange={(e) => {
                setPreset('custom');
                setStartDate(e.target.value);
              }}
            />
            <label htmlFor="dash-end" className="form-label">To</label>
            <input
              id="dash-end"
              type="date"
              className="input"
              style={{ width: 'auto' }}
              value={endDate}
              onChange={(e) => {
                setPreset('custom');
                setEndDate(e.target.value);
              }}
            />
          </div>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={fetchDashboard} />

      {loading ? (
        <div className="card">
          <LoadingState message="Loading GABVAULT analytics..." />
        </div>
      ) : (
        <>
          <div className="kpi-grid">
            <div className="kpi-card">
              <span className="kpi-label">Total Sales Revenue</span>
              <span className="kpi-value">{formatCurrency(salesStats.total_revenue)}</span>
              <span className="kpi-note">
                {salesStats.total_transactions || 0} transaction(s) • Avg {formatCurrency(salesStats.avg_order_value)}
              </span>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">Units Sold</span>
              <span className="kpi-value">{Number(salesStats.total_units_sold || 0).toLocaleString()}</span>
              <span className="kpi-note">
                Max ticket: {formatCurrency(salesStats.max_order_value)}
              </span>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">Retail Stock Value</span>
              <span className="kpi-value">{formatCurrency(inventoryStats.retail_inventory_value)}</span>
              <span className="kpi-note">
                {inventoryStats.total_products || 0} SKUs • {Number(inventoryStats.total_stock_units || 0).toLocaleString()} units in vault
              </span>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">Low & Out-of-Stock</span>
              <span
                className="kpi-value"
                style={{
                  color:
                    Number(inventoryStats.out_of_stock_count || 0) > 0
                      ? 'var(--danger-solid)'
                      : Number(inventoryStats.low_stock_count || 0) > 0
                        ? 'var(--warning-text)'
                        : 'var(--success-text)',
                }}
              >
                {Number(inventoryStats.low_stock_count || 0) + Number(inventoryStats.out_of_stock_count || 0)}
              </span>
              <span className="kpi-note">
                {inventoryStats.low_stock_count || 0} low stock • {inventoryStats.out_of_stock_count || 0} out of stock
              </span>
            </div>
          </div>

          <div className="grid-2" style={{ marginBottom: 20 }}>
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Daily Sales Revenue</h2>
                <span className="badge badge-info">{dailyTrend.length} active day(s)</span>
              </div>
              {dailyTrend.length === 0 ? (
                <EmptyState
                  title="No sales in selected date range"
                  description="Adjust the date filter above or record a sale to see daily performance."
                />
              ) : (
                <div className="chart-bars">
                  {dailyTrend.map((day) => {
                    const heightPct = Math.max(8, Math.round((Number(day.revenue) / maxDailyRevenue) * 100));
                    return (
                      <div key={day.sale_day} className="chart-col" title={`${day.sale_day}: ${formatCurrency(day.revenue)} (${day.transactions} sales)`}>
                        <span className="chart-label tabular" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                          {Number(day.revenue) >= 1000 ? `${Math.round(Number(day.revenue) / 1000)}k` : day.revenue}
                        </span>
                        <div className="chart-bar-track">
                          <div className="chart-bar-fill" style={{ height: `${heightPct}%` }} />
                        </div>
                        <span className="chart-label">{formatShortDate(day.sale_day)}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Top Selling Products</h2>
                <Link to="/products" className="btn btn-sm btn-ghost">View Inventory</Link>
              </div>
              {(!data?.topProducts || data.topProducts.length === 0) ? (
                <EmptyState title="No product sales yet" description="Top performers appear here once sales are recorded." />
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Units</th>
                        <th>Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.topProducts.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{item.name}</div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              {item.sku} • {item.category_name}
                            </div>
                          </td>
                          <td className="tabular"><strong>{item.units_sold}</strong></td>
                          <td className="tabular">{formatCurrency(item.revenue_generated)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AlertIcon size={18} />
                  <h2 className="card-title">Low-Stock Indicators</h2>
                </div>
                <Link to="/products?stockStatus=low_or_out" className="btn btn-sm btn-ghost">
                  See All
                </Link>
              </div>
              {(!data?.lowStockProducts || data.lowStockProducts.length === 0) ? (
                <EmptyState
                  title="All stock levels healthy"
                  description="No active products are currently below their low-stock threshold."
                />
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Status</th>
                        <th>Threshold</th>
                        {canRestock && <th>Action</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {data.lowStockProducts.map((prod) => (
                        <tr key={prod.id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{prod.name}</div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              {prod.sku} • {prod.category_name}
                            </div>
                          </td>
                          <td><StockBadge quantity={prod.stock_quantity} threshold={prod.low_stock_threshold} /></td>
                          <td className="tabular">{prod.low_stock_threshold} {prod.unit}</td>
                          {canRestock && (
                            <td>
                              <button
                                type="button"
                                className="btn btn-sm btn-secondary"
                                onClick={() => {
                                  setRestockProduct(prod);
                                  setRestockError('');
                                }}
                              >
                                <PlusIcon size={14} /> Restock
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Recent Sales Transactions</h2>
                <Link to="/sales" className="btn btn-sm btn-ghost">Open Sales</Link>
              </div>
              {(!data?.recentSales || data.recentSales.length === 0) ? (
                <EmptyState title="No recent transactions" description="Recorded sales will appear here immediately." />
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Receipt</th>
                        <th>Customer</th>
                        <th>Method</th>
                        <th>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentSales.map((sale) => (
                        <tr key={sale.id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{sale.receipt_number}</div>
                            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                              {formatDateTime(sale.sale_date)}
                            </div>
                          </td>
                          <td>{sale.customer_name || 'Walk-in Customer'}</td>
                          <td>
                            <span className="badge badge-neutral" style={{ textTransform: 'uppercase' }}>
                              {sale.payment_method}
                            </span>
                          </td>
                          <td className="tabular"><strong>{formatCurrency(sale.total_amount)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      <Modal
        isOpen={Boolean(restockProduct)}
        title={`Restock: ${restockProduct?.name || ''}`}
        onClose={() => setRestockProduct(null)}
        maxWidth={440}
      >
        <form onSubmit={handleQuickRestock} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <ErrorBanner message={restockError} onDismiss={() => setRestockError('')} />
          <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            Current stock: <strong>{restockProduct?.stock_quantity} {restockProduct?.unit}</strong> (threshold: {restockProduct?.low_stock_threshold})
          </p>
          <div className="form-field">
            <label htmlFor="dash-restock-qty" className="form-label">Quantity to Add</label>
            <input
              id="dash-restock-qty"
              type="number"
              min="1"
              className="input"
              value={restockQty}
              onChange={(e) => setRestockQty(e.target.value)}
              required
            />
          </div>
          <div className="form-field">
            <label htmlFor="dash-restock-reason" className="form-label">Reason / Supplier Note</label>
            <input
              id="dash-restock-reason"
              type="text"
              className="input"
              placeholder="e.g., Supplier invoice #408"
              value={restockReason}
              onChange={(e) => setRestockReason(e.target.value)}
            />
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setRestockProduct(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={restockLoading}>
              {restockLoading ? 'Updating...' : 'Confirm Restock'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
