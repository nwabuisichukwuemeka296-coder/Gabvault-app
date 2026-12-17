import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { VaultLogo } from '../components/Icons';
import { ErrorBanner } from '../components/StateFeedback';
import { useAuth } from '../context/useAuth';

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to log in. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail) => {
    setEmail(demoEmail);
    setPassword('GabVault123!');
    setError('');
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark">
            <VaultLogo size={22} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.3rem', fontWeight: 800, letterSpacing: '0.05em' }}>GABVAULT</h1>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              Inventory & Sales Management System
            </p>
          </div>
        </div>

        <h2 style={{ fontSize: '1.15rem', marginBottom: 4 }}>Sign in to your workspace</h2>
        <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginBottom: 18 }}>
          Manage stock levels, record sales, and monitor store performance.
        </p>

        <ErrorBanner message={error} onDismiss={() => setError('')} />

        <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-field">
            <label htmlFor="login-email" className="form-label">Email Address</label>
            <input
              id="login-email"
              type="email"
              className="input"
              placeholder="name@gabvault.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="login-password" className="form-label">Password</label>
            <input
              id="login-password"
              type="password"
              className="input"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting} style={{ marginTop: 4 }}>
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p style={{ marginTop: 18, fontSize: '0.86rem', color: 'var(--text-secondary)', textAlign: 'center' }}>
          New team member?{' '}
          <Link to="/register" style={{ color: 'var(--brand-primary)', fontWeight: 600 }}>
            Create an account
          </Link>
        </p>

        <div className="demo-box">
          <strong>Seeded Demo Accounts</strong> (password: <code>GabVault123!</code>)
          <div className="demo-pills">
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => fillDemo('admin@gabvault.com')}>
              Admin
            </button>
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => fillDemo('manager@gabvault.com')}>
              Manager
            </button>
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => fillDemo('staff@gabvault.com')}>
              Staff
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
