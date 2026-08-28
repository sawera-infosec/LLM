import React, { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  LayoutDashboard, Database, Activity, Play, Settings,
  LogOut, Cpu, Type, BarChart2, Menu, X, Sun, Moon,
  ChevronRight, Brain
} from 'lucide-react';
import TerminalPanel from './TerminalPanel';

const navSections = [
  {
    label: 'Platform',
    items: [
      { path: '/',           label: 'Overview',     icon: LayoutDashboard },
      { path: '/analytics',  label: 'Analytics',    icon: BarChart2 },
    ]
  },
  {
    label: 'Data & Models',
    items: [
      { path: '/datasets',   label: 'Data Lab',     icon: Database },
      { path: '/tokenizer',  label: 'Tokenization', icon: Type },
      { path: '/training',   label: 'Training',     icon: Activity },
      { path: '/models',     label: 'Model Manager',icon: Brain },
    ]
  },
  {
    label: 'Generate',
    items: [
      { path: '/playground', label: 'Playground',   icon: Play },
      { path: '/settings',   label: 'Settings',     icon: Settings },
    ]
  },
];

const SidebarLayout = () => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // Detect mobile
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth <= 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // Close sidebar on route change (mobile)
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const pageTitle = () => {
    const all = navSections.flatMap(s => s.items);
    return all.find(i => i.path === location.pathname)?.label || 'LLM Studio';
  };

  const sidebarContent = (
    <>
      {/* Header */}
      <div className="sidebar-header">
        <div className="sidebar-logo-icon">
          <Cpu size={16} color="#fff" />
        </div>
        <div style={{ flex: 1 }}>
          <div className="sidebar-logo-text">
            LLM STUDIO
            <span className="sidebar-logo-badge">PRO</span>
          </div>
          <div style={{ fontSize: '0.65rem', color: 'var(--text-tertiary)', marginTop: '1px' }}>
            MAX Edition
          </div>
        </div>
        {isMobile && (
          <button
            onClick={() => setSidebarOpen(false)}
            className="btn-ghost btn-icon"
            style={{ border: 'none', background: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="sidebar-nav">
        {navSections.map(section => (
          <div key={section.label} style={{ marginBottom: '0.5rem' }}>
            <div className="nav-section-label">{section.label}</div>
            {section.items.map(item => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === '/'}
                  className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
                >
                  <Icon />
                  <span style={{ flex: 1 }}>{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="sidebar-footer">
        <div className="user-card">
          <div className="user-avatar">
            {user?.email?.[0]?.toUpperCase() || 'U'}
          </div>
          <div className="user-info">
            <div className="user-name truncate">{user?.email || 'User'}</div>
            <div className="user-role">{user?.role || 'member'}</div>
          </div>
        </div>

        <button
          onClick={handleLogout}
          style={{
            width: '100%', display: 'flex', alignItems: 'center', gap: '0.625rem',
            padding: '0.5rem 0.625rem', background: 'transparent', border: 'none',
            color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: '0.8rem',
            borderRadius: 'var(--radius-md)', transition: 'all var(--transition-fast)',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.background = 'var(--accent-red-dim)';
            e.currentTarget.style.color = 'var(--accent-red)';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.background = 'transparent';
            e.currentTarget.style.color = 'var(--text-tertiary)';
          }}
        >
          <LogOut size={15} />
          <span>Sign out</span>
        </button>
      </div>
    </>
  );

  return (
    <div className="dashboard-layout">
      {/* Mobile Overlay */}
      <AnimatePresence>
        {isMobile && sidebarOpen && (
          <motion.div
            className="sidebar-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSidebarOpen(false)}
            style={{ display: 'block' }}
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      {isMobile ? (
        <motion.aside
          className={`sidebar${sidebarOpen ? ' open' : ''}`}
          initial={false}
          animate={{ x: sidebarOpen ? 0 : -280 }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          style={{ position: 'fixed', top: 0, left: 0, height: '100vh' }}
        >
          {sidebarContent}
        </motion.aside>
      ) : (
        <aside className="sidebar">
          {sidebarContent}
        </aside>
      )}

      {/* Main Content */}
      <main className="main-content">
        {/* Top Bar */}
        <div className="topbar">
          <div className="topbar-left">
            {isMobile && (
              <button
                className="hamburger-btn"
                onClick={() => setSidebarOpen(true)}
                style={{ display: 'flex' }}
              >
                <Menu size={20} />
              </button>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>Platform</span>
              <ChevronRight size={13} color="var(--text-tertiary)" />
              <span style={{ fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-primary)' }}>
                {pageTitle()}
              </span>
            </div>
          </div>

          <div className="topbar-right">
            {/* Theme Toggle */}
            <button
              className="theme-toggle"
              onClick={toggleTheme}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={theme}
                  initial={{ rotate: -90, opacity: 0 }}
                  animate={{ rotate: 0, opacity: 1 }}
                  exit={{ rotate: 90, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  style={{ display: 'flex', alignItems: 'center' }}
                >
                  {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                </motion.span>
              </AnimatePresence>
            </button>

            {/* User Avatar (topbar) */}
            <div
              style={{
                width: '32px', height: '32px', borderRadius: 'var(--radius-md)',
                background: 'var(--gradient-primary)', display: 'flex',
                alignItems: 'center', justifyContent: 'center',
                fontSize: '0.75rem', fontWeight: '700', color: '#fff',
                cursor: 'pointer',
              }}
              title={user?.email}
            >
              {user?.email?.[0]?.toUpperCase() || 'U'}
            </div>
          </div>
        </div>

        {/* Page Content */}
        <Outlet />

        {/* Terminal Panel */}
        <TerminalPanel />
      </main>
    </div>
  );
};

export default SidebarLayout;
