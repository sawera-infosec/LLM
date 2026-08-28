import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { Cpu, ArrowRight, Lock, Mail, Eye, EyeOff, Zap } from 'lucide-react';
import api from '../api/axios';
import NetworkBackground3D from '../components/NetworkBackground3D';

const Login = () => {
  const [email, setEmail]           = useState('');
  const [password, setPassword]     = useState('');
  const [showPass, setShowPass]     = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError]           = useState('');
  const [success, setSuccess]       = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Views: 'login', 'forgot', 'reset'
  const [view, setView]             = useState('login');
  const [resetToken, setResetToken] = useState('');
  const { login } = useAuth();
  const navigate  = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setIsSubmitting(true);
    try {
      if (view === 'login') {
        await login(email, password);
        if (rememberMe) localStorage.setItem('llm-studio-email', email);
        else localStorage.removeItem('llm-studio-email');
        navigate('/');
      } else if (view === 'forgot') {
        const res = await api.post('/auth/forgot-password', { email });
        setSuccess(res.data.message || 'Reset link sent.');
        setView('reset');
      } else if (view === 'reset') {
        await api.post('/auth/reset-password', { token: resetToken, password });
        setSuccess('Password reset successfully! You can now log in.');
        setView('login');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Authentication failed. Please check your credentials.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-split">
      {/* Left — Visual */}
      <div className="auth-visuals">
        <NetworkBackground3D />
        <div style={{ position: 'absolute', zIndex: 5, pointerEvents: 'none', textAlign: 'center' }}>
          {/* Brand Overlay */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4, duration: 0.8 }}
            style={{ textAlign: 'center' }}
          >
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.75rem',
              padding: '0.75rem 1.5rem',
              background: 'rgba(10,10,20,0.7)',
              border: '1px solid rgba(99,102,241,0.3)',
              borderRadius: '999px',
              backdropFilter: 'blur(12px)',
              marginBottom: '1.5rem',
            }}>
              <Zap size={16} color="#6366f1" />
              <span style={{ color: '#a5b4fc', fontSize: '0.8rem', fontWeight: '600', letterSpacing: '0.06em' }}>
                PRO MAX EDITION
              </span>
            </div>
            <h1 style={{
              color: '#fff', fontSize: '2.5rem', fontWeight: '800',
              letterSpacing: '-0.05em', lineHeight: '1.1', marginBottom: '0.75rem',
              textShadow: '0 0 40px rgba(99,102,241,0.5)',
            }}>
              LLM Studio
            </h1>
            <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.95rem', fontWeight: '400' }}>
              Train. Tokenize. Generate.
            </p>
          </motion.div>
        </div>
      </div>

      {/* Right — Form */}
      <motion.div
        className="auth-form-container"
        initial={{ opacity: 0, x: 40 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5, ease: [0.4, 0, 0.2, 1] }}
      >
        {/* Logo */}
        <div className="auth-logo">
          <div style={{
            width: '36px', height: '36px', borderRadius: '10px',
            background: 'var(--gradient-primary)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Cpu size={18} color="#fff" />
          </div>
          <span className="auth-logo-text">LLM STUDIO</span>
        </div>

        <div className="auth-header">
          {view === 'login' && (
            <>
              <h2>Welcome back</h2>
              <p>Sign in to access your training cluster.</p>
            </>
          )}
          {view === 'forgot' && (
            <>
              <h2>Reset Password</h2>
              <p>Enter your email to request a reset link.</p>
            </>
          )}
          {view === 'reset' && (
            <>
              <h2>Create New Password</h2>
              <p>Enter the reset token and your new password.</p>
            </>
          )}
        </div>

        <form onSubmit={handleSubmit}>
          {/* Error & Success Messages */}
          <AnimatePresence>
            {error && (
              <motion.div className="error-message" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} style={{ marginBottom: '1.25rem' }}>
                {error}
              </motion.div>
            )}
            {success && (
              <motion.div className="success-message" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} style={{ marginBottom: '1.25rem', padding: '0.75rem', background: 'var(--accent-green-dim)', color: 'var(--accent-green)', borderRadius: 'var(--radius-md)', fontSize: '0.875rem', border: '1px solid rgba(16,185,129,0.3)' }}>
                {success}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Email Field (Visible in Login and Forgot modes) */}
          {(view === 'login' || view === 'forgot') && (
            <div className="form-group">
              <label>Email Address</label>
              <div className="input-with-icon">
                <span className="input-icon"><Mail size={16} /></span>
                <input type="email" className="form-control" value={email} onChange={e => setEmail(e.target.value)} required placeholder="developer@example.com" autoComplete="email" />
              </div>
            </div>
          )}

          {/* Token Field (Visible in Reset mode) */}
          {view === 'reset' && (
            <div className="form-group">
              <label>Reset Token</label>
              <div className="input-with-icon">
                <span className="input-icon"><Lock size={16} /></span>
                <input type="text" className="form-control" value={resetToken} onChange={e => setResetToken(e.target.value)} required placeholder="Paste the reset token here" />
              </div>
            </div>
          )}

          {/* Password Field (Visible in Login and Reset modes) */}
          {(view === 'login' || view === 'reset') && (
            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                <label style={{ margin: 0 }}>{view === 'reset' ? 'New Password' : 'Password'}</label>
                {view === 'login' && (
                  <button type="button" onClick={() => { setView('forgot'); setError(''); setSuccess(''); }} style={{ fontSize: '0.75rem', color: 'var(--accent-blue-light)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="input-with-icon">
                <span className="input-icon"><Lock size={16} /></span>
                <input type={showPass ? 'text' : 'password'} className="form-control" value={password} onChange={e => setPassword(e.target.value)} required placeholder={view === 'reset' ? "Min. 6 characters" : "••••••••"} autoComplete="current-password" style={{ paddingRight: '2.75rem' }} />
                <button type="button" className="input-icon-right" onClick={() => setShowPass(v => !v)} title={showPass ? 'Hide password' : 'Show password'}>
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          )}

          {/* Remember me */}
          {view === 'login' && (
            <div className="form-group" style={{ marginBottom: '1.5rem' }}>
              <label className="checkbox-wrapper" style={{ display: 'flex' }}>
                <input type="checkbox" checked={rememberMe} onChange={e => setRememberMe(e.target.checked)} />
                <span>Remember me on this device</span>
              </label>
            </div>
          )}

          {/* Submit button */}
          <button type="submit" className="btn btn-primary btn-full btn-lg" disabled={isSubmitting}>
            {isSubmitting ? (
              <><div className="spinner" style={{ borderColor: 'rgba(255,255,255,0.3)', borderTopColor: '#fff' }} /> Processing...</>
            ) : view === 'forgot' ? (
              <>Send Reset Link <ArrowRight size={16} /></>
            ) : view === 'reset' ? (
              <>Reset Password <ArrowRight size={16} /></>
            ) : (
              <>Sign In <ArrowRight size={16} /></>
            )}
          </button>
          
          {/* Back to Login link */}
          {(view === 'forgot' || view === 'reset') && (
            <div style={{ textAlign: 'center', marginTop: '1rem' }}>
              <button type="button" onClick={() => { setView('login'); setError(''); setSuccess(''); }} style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', background: 'none', border: 'none', cursor: 'pointer' }}>
                Back to Sign In
              </button>
            </div>
          )}
        </form>

        {/* Footer */}
        <p style={{
          textAlign: 'center', marginTop: '1.75rem',
          fontSize: '0.85rem', color: 'var(--text-secondary)',
        }}>
          Don't have an account?{' '}
          <Link to="/register" style={{ color: 'var(--accent-blue-light)', fontWeight: '600' }}>
            Request Access →
          </Link>
        </p>

        {/* Divider */}
        <div style={{ marginTop: '2rem', textAlign: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>
            <div style={{ flex: 1, height: '1px', background: 'var(--border-subtle)' }} />
            Secured by JWT + bcrypt
            <div style={{ flex: 1, height: '1px', background: 'var(--border-subtle)' }} />
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default Login;
