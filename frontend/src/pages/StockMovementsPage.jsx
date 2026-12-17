import { useCallback, useEffect, useState } from 'react';
import { stockApi } from '../api/client';
import { SearchIcon } from '../components/Icons';
import { EmptyState, ErrorBanner, LoadingState } from '../components/StateFeedback';
import { formatDateTime } from '../utils/formatters';

const MOVEMENT_BADGES = {
  RESTOCK: 'badge-success',
  SALE: 'badge-info',
  ADJUSTMENT: 'badge-warning',
  RETURN: 'badge-neutral',
};

export function StockMovementsPage() {
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [movementType, setMovementType] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const loadMovements = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await stockApi.listMovements({
        search,
        movementType,
        startDate,
        endDate,
        limit: 100,
      });
      setMovements(res.data.movements);
    } catch (err) {
      setError(err.message || 'Failed to load stock movements.');
    } finally {
      setLoading(false);
    }
  }, [search, movementType, startDate, endDate]);

  useEffect(() => {
    const t = setTimeout(loadMovements, 180);
    return () => clearTimeout(t);
  }, [loadMovements]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Stock Movement Ledger</h1>
          <p className="page-subtitle">Complete audit trail of restocks, sales deductions, returns, and adjustments.</p>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadMovements} onDismiss={() => setError('')} />

      <div className="card">
        <div className="filters-bar">
          <div className="search-box">
            <SearchIcon />
            <input
              type="search"
              className="input search-input"
              placeholder="Search by product, SKU, or reason..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            aria-label="Filter by movement type"
            className="select select-inline"
            value={movementType}
            onChange={(e) => setMovementType(e.target.value)}
          >
            <option value="">All Movement Types</option>
            <option value="RESTOCK">RESTOCK</option>
            <option value="SALE">SALE</option>
            <option value="ADJUSTMENT">ADJUSTMENT</option>
            <option value="RETURN">RETURN</option>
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
        </div>

        {loading ? (
          <LoadingState message="Loading stock movements..." />
        ) : movements.length === 0 ? (
          <EmptyState
            title="No stock movements recorded"
            description="Stock changes from sales or inventory restocks will appear here automatically."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Product</th>
                  <th>Type</th>
                  <th>Change</th>
                  <th>Before → After</th>
                  <th>Reason / Reference</th>
                  <th>Performed By</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatDateTime(m.created_at)}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{m.product_name}</div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{m.product_sku}</div>
                    </td>
                    <td>
                      <span className={`badge ${MOVEMENT_BADGES[m.movement_type] || 'badge-neutral'}`}>
                        {m.movement_type}
                      </span>
                    </td>
                    <td
                      className="tabular"
                      style={{
                        fontWeight: 700,
                        color: m.quantity_change > 0 ? 'var(--success-text)' : 'var(--danger-text)',
                      }}
                    >
                      {m.quantity_change > 0 ? `+${m.quantity_change}` : m.quantity_change} {m.unit}
                    </td>
                    <td className="tabular">
                      {m.previous_quantity} → <strong>{m.new_quantity}</strong>
                    </td>
                    <td style={{ color: 'var(--text-secondary)' }}>
                      {m.reason || '—'}
                      {m.receipt_number && (
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          Receipt: {m.receipt_number}
                        </div>
                      )}
                    </td>
                    <td>{m.performed_by_name || 'System'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
