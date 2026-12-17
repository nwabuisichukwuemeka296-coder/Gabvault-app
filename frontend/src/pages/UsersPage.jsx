import { useCallback, useEffect, useState } from 'react';
import { usersApi } from '../api/client';
import { EmptyState, ErrorBanner, LoadingState } from '../components/StateFeedback';
import { useAuth } from '../context/useAuth';
import { formatCurrency, formatDateTime } from '../utils/formatters';

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [updatingId, setUpdatingId] = useState(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await usersApi.list();
      setUsers(res.data.users);
    } catch (err) {
      setError(err.message || 'Failed to load team accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadUsers();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadUsers]);

  const handleUpdateUser = async (targetUser, patch) => {
    setError('');
    setSuccessMsg('');
    setUpdatingId(targetUser.id);
    try {
      await usersApi.update(targetUser.id, patch);
      setSuccessMsg(`Updated ${targetUser.full_name}.`);
      loadUsers();
    } catch (err) {
      setError(err.message || 'Unable to update user.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Team & Role Authorization</h1>
          <p className="page-subtitle">Control user permissions across Admin, Manager, and Staff roles.</p>
        </div>
      </div>

      {successMsg && (
        <div className="alert alert-success">
          <span>{successMsg}</span>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setSuccessMsg('')}>Dismiss</button>
        </div>
      )}
      <ErrorBanner message={error} onRetry={loadUsers} onDismiss={() => setError('')} />

      <div className="card">
        {loading ? (
          <LoadingState message="Loading team accounts..." />
        ) : users.length === 0 ? (
          <EmptyState title="No team members found" />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Sales Handled</th>
                  <th>Joined</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  return (
                    <tr key={u.id}>
                      <td>
                        <strong>{u.full_name}</strong>
                        {isSelf && <span className="badge badge-info" style={{ marginLeft: 8 }}>You</span>}
                      </td>
                      <td>{u.email}</td>
                      <td>
                        <select
                          aria-label={`Role for ${u.full_name}`}
                          className="select"
                          style={{ width: 'auto', padding: '5px 8px' }}
                          value={u.role}
                          disabled={isSelf || updatingId === u.id}
                          onChange={(e) => handleUpdateUser(u, { role: e.target.value })}
                        >
                          <option value="admin">Admin</option>
                          <option value="manager">Manager</option>
                          <option value="staff">Staff</option>
                        </select>
                      </td>
                      <td>
                        {u.is_active ? (
                          <span className="badge badge-success">Active</span>
                        ) : (
                          <span className="badge badge-danger">Inactive</span>
                        )}
                      </td>
                      <td className="tabular">
                        {u.sales_count} ({formatCurrency(u.total_sales_value)})
                      </td>
                      <td>{formatDateTime(u.created_at)}</td>
                      <td>
                        <button
                          type="button"
                          className={`btn btn-sm ${u.is_active ? 'btn-danger' : 'btn-secondary'}`}
                          disabled={isSelf || updatingId === u.id}
                          onClick={() => handleUpdateUser(u, { isActive: !u.is_active })}
                        >
                          {u.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
