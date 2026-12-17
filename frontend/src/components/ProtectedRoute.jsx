import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { LoadingState } from './StateFeedback';

export function ProtectedRoute({ allowedRoles }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <LoadingState message="Verifying GABVAULT session..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="page-content">
        <div className="card">
          <h2 className="card-title">Access Restricted</h2>
          <p style={{ marginTop: 8, color: 'var(--text-secondary)' }}>
            Your current role (<strong>{user.role}</strong>) does not have permission to view this page.
          </p>
        </div>
      </div>
    );
  }

  return <Outlet />;
}
