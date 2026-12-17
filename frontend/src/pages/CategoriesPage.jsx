import { useCallback, useEffect, useState } from 'react';
import { categoriesApi } from '../api/client';
import { PlusIcon, SearchIcon } from '../components/Icons';
import { Modal } from '../components/Modal';
import { EmptyState, ErrorBanner, LoadingState } from '../components/StateFeedback';
import { useAuth } from '../context/useAuth';

export function CategoriesPage() {
  const { hasRole } = useAuth();
  const canManage = hasRole('admin', 'manager');

  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await categoriesApi.list({ search });
      setCategories(res.data.categories);
    } catch (err) {
      setError(err.message || 'Failed to load categories.');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(loadCategories, 180);
    return () => clearTimeout(t);
  }, [loadCategories]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (cat) => {
    setEditing(cat);
    setName(cat.name);
    setDescription(cat.description || '');
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!name.trim()) {
      setFormError('Category name is required.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await categoriesApi.update(editing.id, { name: name.trim(), description: description.trim() });
        setSuccessMsg(`Updated category "${name.trim()}".`);
      } else {
        await categoriesApi.create({ name: name.trim(), description: description.trim() });
        setSuccessMsg(`Created category "${name.trim()}".`);
      }
      setModalOpen(false);
      loadCategories();
    } catch (err) {
      setFormError(err.message || 'Could not save category.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (cat) => {
    if (!window.confirm(`Delete category "${cat.name}"?`)) return;
    setError('');
    try {
      await categoriesApi.remove(cat.id);
      setSuccessMsg(`Deleted category "${cat.name}".`);
      loadCategories();
    } catch (err) {
      setError(err.message || 'Unable to delete category.');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Product Categories</h1>
          <p className="page-subtitle">Organize products into clear groups and inspect stock counts per category.</p>
        </div>
        {canManage && (
          <div className="header-actions">
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              <PlusIcon /> Add Category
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
      <ErrorBanner message={error} onRetry={loadCategories} onDismiss={() => setError('')} />

      <div className="card">
        <div className="filters-bar">
          <div className="search-box">
            <SearchIcon />
            <input
              type="search"
              className="input search-input"
              placeholder="Search categories..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <LoadingState message="Loading categories..." />
        ) : categories.length === 0 ? (
          <EmptyState
            title="No categories found"
            description="Create a category first so products can be organized cleanly."
            action={
              canManage && (
                <button type="button" className="btn btn-primary" onClick={openCreate}>
                  <PlusIcon /> Add Category
                </button>
              )
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Category Name</th>
                  <th>Description</th>
                  <th>Active Products</th>
                  <th>Total Units in Stock</th>
                  {canManage && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {categories.map((cat) => (
                  <tr key={cat.id}>
                    <td><strong>{cat.name}</strong></td>
                    <td style={{ color: 'var(--text-secondary)' }}>{cat.description || '—'}</td>
                    <td className="tabular"><span className="badge badge-info">{cat.product_count} SKUs</span></td>
                    <td className="tabular">{Number(cat.total_units || 0).toLocaleString()}</td>
                    {canManage && (
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button type="button" className="btn btn-sm btn-secondary" onClick={() => openEdit(cat)}>
                            Edit
                          </button>
                          <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDelete(cat)}>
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

      <Modal
        isOpen={modalOpen}
        title={editing ? 'Edit Category' : 'New Category'}
        onClose={() => setModalOpen(false)}
        maxWidth={460}
      >
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <ErrorBanner message={formError} onDismiss={() => setFormError('')} />
          <div className="form-field">
            <label htmlFor="cat-name" className="form-label">Category Name</label>
            <input
              id="cat-name"
              className="input"
              placeholder="e.g., Electronics & Accessories"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="form-field">
            <label htmlFor="cat-desc" className="form-label">Description</label>
            <textarea
              id="cat-desc"
              rows={3}
              className="textarea"
              placeholder="Short summary of items in this category"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Update Category' : 'Create Category'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
