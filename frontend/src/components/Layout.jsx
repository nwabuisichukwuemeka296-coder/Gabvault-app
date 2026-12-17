import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import {
  ActivityIcon,
  CartIcon,
  DashboardIcon,
  LogoutIcon,
  MenuIcon,
  PackageIcon,
  TagIcon,
  UsersIcon,
  VaultLogo,
} from './Icons';

export function Layout() {
  const { user, logout, hasRole } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const initials = (user?.full_name || 'GV')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const navItems = [
    { to: '/', label: 'Dashboard', icon: <DashboardIcon />, end: true },
    { to: '/sales', label: 'Sales & POS', icon: <CartIcon /> },
    { to: '/products', label: 'Products & Stock', icon: <PackageIcon /> },
    { to: '/categories', label: 'Categories', icon: <TagIcon /> },
    { to: '/stock-movements', label: 'Stock Movements', icon: <ActivityIcon /> },
  ];

  if (hasRole('admin')) {
    navItems.push({ to: '/users', label: 'Team & Roles', icon: <UsersIcon /> });
  }

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />
      )}

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">
            <VaultLogo size={20} />
          </div>
          <div>
            <div className="brand-title">GABVAULT</div>
            <div className="brand-subtitle">Inventory & Sales</div>
          </div>
        </div>

        <nav className="nav-list" aria-label="Main navigation">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              onClick={() => setSidebarOpen(false)}
            >
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="user-card">
            <div className="user-avatar">{initials}</div>
            <div className="user-meta">
              <div className="user-name">{user?.full_name}</div>
              <div className="user-role">{user?.role}</div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ width: '100%', background: 'rgba(255,255,255,0.08)', color: '#fff', borderColor: 'rgba(255,255,255,0.14)' }}
            onClick={handleLogout}
          >
            <LogoutIcon />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="mobile-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <VaultLogo size={20} />
            <strong style={{ letterSpacing: '0.06em' }}>GABVAULT</strong>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            style={{ color: '#fff' }}
            onClick={() => setSidebarOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
          >
            <MenuIcon />
          </button>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
