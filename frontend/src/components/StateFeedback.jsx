export function LoadingState({ message = 'Loading records...' }) {
  return (
    <div className="state-box" role="status" aria-live="polite">
      <div className="spinner" />
      <p>{message}</p>
    </div>
  );
}

export function EmptyState({ title = 'No records found', description, action }) {
  return (
    <div className="state-box">
      <h3 style={{ fontSize: '1rem', color: 'var(--text-primary)' }}>{title}</h3>
      {description && <p style={{ maxWidth: 420, fontSize: '0.88rem' }}>{description}</p>}
      {action}
    </div>
  );
}

export function ErrorBanner({ message, onRetry, onDismiss }) {
  if (!message) return null;
  return (
    <div className="alert alert-error" role="alert">
      <span>{message}</span>
      <div style={{ display: 'flex', gap: 8 }}>
        {onRetry && (
          <button type="button" className="btn btn-sm btn-secondary" onClick={onRetry}>
            Retry
          </button>
        )}
        {onDismiss && (
          <button type="button" className="btn btn-sm btn-ghost" onClick={onDismiss}>
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}

export function StockBadge({ quantity, threshold }) {
  const qty = Number(quantity ?? 0);
  const limit = Number(threshold ?? 10);

  if (qty <= 0) {
    return <span className="badge badge-danger">Out of Stock</span>;
  }
  if (qty <= limit) {
    return <span className="badge badge-warning">Low Stock ({qty})</span>;
  }
  return <span className="badge badge-success">In Stock ({qty})</span>;
}
