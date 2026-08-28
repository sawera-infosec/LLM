import React, { useState, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { Cpu, ArrowRight, Lock, Mail, ShieldAlert, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import NetworkBackground3D from '../components/NetworkBackground3D';

const getPasswordStrength = (pw) => {
  if (!pw) return { score: 0, label: '', cls: '' };
  let score = 0;
  if (pw.length >= 6)  score++;
  if (pw.length >= 10) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;

  if (score <= 1) return { score: 1, label: 'Weak',   cls: 'weak' };
  if (score === 2) return { score: 2, label: 'Fair',   cls: 'fair' };
  if (score === 3) return { score: 3, label: 'Good',   cls: 'good' };
  return              { score: 4, label: 'Strong', cls: 'strong' };
};

const Register = () => {
  const [email, setEmail]           = useState('');
  const [password, setPassword]     = useState('');
  const [confirm, setConfirm]       = useState('');
  const [showPass, setShowPass]     = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [role, setRole]             = useState('user');
  const [error, setError]           = useState('');
  const [success, setSuccess]       = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();

  const strength = useMemo(() => getPasswordStrength(password), [password]);
  const passwordsMatch = confirm.length > 0 && password === confirm;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    if (strength.score < 2) {
      setError('Please choose a stronger password.');
      return;
    }
    setIsSubmitting(true);
    try {
      await register(email, password, role);
      setSuccess('Account provisioned successfully! Redirecting to login...');
      setTimeout(() => navigate('/login'), 2200);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to provision account.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-split">
      {/* Left: Form */}
      <motion.div
        className="auth-form-container"
        initial={{ opacity: 0, x: -40 }}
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
          <h2>Create Account</h2>
          <p>Provision a new workspace on the training cluster.</p>
        </div>

        <form onSubmit={handleSubmit}>
          {error && (
            <motion.div className="error-message" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
              style={{ marginBottom: '1.25rem' }}>
              {error}
            </motion.div>
          )}
          {success && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              style={{
                background: 'var(--accent-green-dim)', border: '1px solid rgba(16,185,129,0.3)',
                borderRadius: 'var(--radius-md)', padding: '0.75rem 1rem', fontSize: '0.875rem',
                color: 'var(--accent-green)', marginBottom: '1.25rem',
                display: 'flex', alignItems: 'center', gap: '0.5rem',
              }}>
              <CheckCircle2 size={16} /> {success}
            </motion.div>
          )}

          {/* Email */}
          <div className="form-group">
            <label>Email Address</label>
            <div className="input-with-icon">
              <span className="input-icon"><Mail size={16} /></span>
              <input
                type="email" className="form-control"
                value={email} onChange={e => setEmail(e.target.value)}
                required placeholder="developer@example.com" autoComplete="email"
              />
            </div>
          </div>

          {/* Password */}
          <div className="form-group">
            <label>Password</label>
            <div className="input-with-icon">
              <span className="input-icon"><Lock size={16} /></span>
              <input
                type={showPass ? 'text' : 'password'} className="form-control"
                value={password} onChange={e => setPassword(e.target.value)}
                required placeholder="Min. 8 characters"
                style={{ paddingRight: '2.75rem' }}
              />
              <button type="button" className="input-icon-right" onClick={() => setShowPass(v => !v)}>
                {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {/* Password Strength */}
            {password.length > 0 && (
              <div style={{ marginTop: '0.5rem' }}>
                <div className="password-strength">
                  {[1, 2, 3, 4].map(i => (
                    <div
                      key={i}
                      className={`strength-bar${i <= strength.score ? ` active-${strength.cls}` : ''}`}
                    />
                  ))}
                </div>
                <div className={`strength-label ${strength.cls}`}>
                  {strength.label} password
                  {strength.score < 3 && ' — add numbers, symbols, or uppercase'}
                </div>
              </div>
            )}
          </div>

          {/* Confirm Password */}
          <div className="form-group">
            <label>Confirm Password</label>
            <div className="input-with-icon">
              <span className="input-icon"><Lock size={16} /></span>
              <input
                type={showConfirm ? 'text' : 'password'} className="form-control"
                value={confirm} onChange={e => setConfirm(e.target.value)}
                required placeholder="Re-enter password"
                style={{
                  paddingRight: '2.75rem',
                  borderColor: confirm.length > 0 ? (passwordsMatch ? 'var(--accent-green)' : 'var(--accent-red)') : undefined,
                }}
              />
              <button type="button" className="input-icon-right" onClick={() => setShowConfirm(v => !v)}>
                {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {confirm.length > 0 && (
              <div style={{ fontSize: '0.75rem', marginTop: '0.3rem', color: passwordsMatch ? 'var(--accent-green)' : 'var(--accent-red)' }}>
                {passwordsMatch ? '✓ Passwords match' : '✗ Passwords do not match'}
              </div>
            )}
          </div>

          {/* Role */}
          <div className="form-group">
            <label>Access Level</label>
            <div className="input-with-icon">
              <span className="input-icon"><ShieldAlert size={16} /></span>
              <select className="form-control" value={role} onChange={e => setRole(e.target.value)}
                style={{ paddingLeft: '2.625rem' }}>
                <option value="user">Standard User</option>
                <option value="admin">Administrator</option>
                <option value="tester">QA Tester</option>
              </select>
            </div>
          </div>

          <button
            type="submit" className="btn btn-primary btn-full btn-lg"
            disabled={isSubmitting || !!success}
            style={{ marginTop: '0.5rem' }}
          >
            {isSubmitting
              ? <><div className="spinner" style={{ borderColor: 'rgba(255,255,255,0.3)', borderTopColor: '#fff' }} /> Provisioning...</>
              : <>Create Account <ArrowRight size={16} /></>
            }
          </button>
        </form>

        <p style={{ textAlign: 'center', marginTop: '1.75rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
          Already have an account?{' '}
          <Link to="/login" style={{ color: 'var(--accent-blue-light)', fontWeight: '600' }}>
            Sign In →
          </Link>
        </p>
      </motion.div>

      {/* Right: Visuals */}
      <div className="auth-visuals">
        <NetworkBackground3D />
      </div>
    </div>
  );
};

export default Register;
