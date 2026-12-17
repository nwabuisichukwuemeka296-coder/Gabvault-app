function resolveApiBase() {
  const raw = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  if (!raw) return '/api';
  return raw.endsWith('/api') ? raw : `${raw}/api`;
}

const API_BASE = resolveApiBase();

export class ApiError extends Error {
  constructor(message, status, details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

async function request(path, options = {}) {
  const token = localStorage.getItem('gabvault_token');
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  let payload = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await response.json();
  }

  if (!response.ok) {
    if (response.status === 405 && import.meta.env.PROD && !import.meta.env.VITE_API_URL) {
      throw new ApiError(
        'API request hit the static frontend (405 Method Not Allowed). Set VITE_API_URL to your deployed backend URL in Vercel Environment Variables and redeploy.',
        405
      );
    }
    const message = payload?.message || `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status, payload?.details || null);
  }

  return payload;
}

function buildQuery(params = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.set(key, String(value));
    }
  });
  const qs = searchParams.toString();
  return qs ? `?${qs}` : '';
}

export const authApi = {
  login: (body) => request('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  register: (body) => request('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  me: () => request('/auth/me'),
};

export const dashboardApi = {
  getSummary: (params) => request(`/dashboard${buildQuery(params)}`),
};

export const categoriesApi = {
  list: (params) => request(`/categories${buildQuery(params)}`),
  create: (body) => request('/categories', { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) => request(`/categories/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  remove: (id) => request(`/categories/${id}`, { method: 'DELETE' }),
};

export const productsApi = {
  list: (params) => request(`/products${buildQuery(params)}`),
  getById: (id) => request(`/products/${id}`),
  create: (body) => request('/products', { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) => request(`/products/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  remove: (id, archive = false) =>
    request(`/products/${id}${archive ? '?archive=true' : ''}`, { method: 'DELETE' }),
};

export const stockApi = {
  listMovements: (params) => request(`/stock/movements${buildQuery(params)}`),
  adjust: (body) => request('/stock/adjust', { method: 'POST', body: JSON.stringify(body) }),
};

export const salesApi = {
  list: (params) => request(`/sales${buildQuery(params)}`),
  getById: (id) => request(`/sales/${id}`),
  create: (body) => request('/sales', { method: 'POST', body: JSON.stringify(body) }),
};

export const usersApi = {
  list: () => request('/users'),
  update: (id, body) => request(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
};
