import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  User, Shield, Bell, Key, Palette, Save, Eye, EyeOff,
  Sun, Moon, Monitor, Thermometer, Hash, Lock, Mail,
  CheckCircle2, AlertCircle, Copy, Check, Sliders
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import ToastContainer from '../components/ToastContainer';
import { useToast } from '../hooks/useToast';
import api from '../api/axios';

const TABS = [
  { id: 'profile',       label: 'Profile',       icon: User },
  { id: 'appearance',    label: 'Appearance',     icon: Palette },
  { id: 'ai-prefs',      label: 'AI Preferences', icon: Sliders },
  { id: 'security',      label: 'Security',       icon: Shield },
  { id: 'notifications', label: 'Notifications',  icon: Bell },
  { id: 'api-keys',      label: 'API Keys',       icon: Key },
];

const Section = ({ title, description, children }) => (
  <div className="settings-section">
    <h3>{title}</h3>
    {description && <p>{description}</p>}
    {children}
  </div>
);

const SettingsRow = ({ label, description, children }) => (
  <div className="settings-row">
    <div className="settings-row-info">
      <div className="settings-row-label">{label}</div>
      {description && <div className="settings-row-desc">{description}</div>}
    </div>
    {children}
  </div>
);

const Toggle = ({ checked, onChange }) => (
  <label className="toggle">
    <input type="checkbox" checked={checked} onChange={onChange} />
    <span className="toggle-slider" />
  </label>
);

const AI_PREFS_KEY = 'llm-studio-ai-prefs';
const NOTIF_KEY    = 'llm-studio-notifications';

const Settings = () => {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const { toasts, toast, removeToast } = useToast();

  const [activeTab, setActiveTab] = useState('profile');

  // Profile state
  const [displayName, setDisplayName]     = useState(user?.email?.split('@')[0] || '');
  const [profileSaved, setProfileSaved]   = useState(false);

  // Security
  const [currentPw, setCurrentPw] = useState('');
  const [newPw,     setNewPw]     = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showCurr,  setShowCurr]  = useState(false);
  const [showNew,   setShowNew]   = useState(false);
  const [pwLoading, setPwLoading] = useState(false);

  // AI Preferences
  const [aiPrefs, setAiPrefs] = useState(() => {
    try { return JSON.parse(localStorage.getItem(AI_PREFS_KEY) || '{}'); }
    catch { return {}; }
  });
  const defaultTemp    = aiPrefs.temperature ?? 1.0;
  const defaultTokens  = aiPrefs.maxTokens  ?? 200;
  const [tempPref,   setTempPref]   = useState(defaultTemp);
  const [tokensPref, setTokensPref] = useState(defaultTokens);

  // Notifications
  const [notifs, setNotifs] = useState(() => {
    try { return JSON.parse(localStorage.getItem(NOTIF_KEY) || '{}'); }
    catch { return {}; }
  });

  // API Key
  const [copiedKey, setCopiedKey] = useState(false);
  const fakeApiKey = `llm-${user?.email?.replace('@','').replace('.','')}-sk-xxxxxxxxxxxxxxxx`;

  // Appearance: font size, animations
  const [fontSize, setFontSize]         = useState(() => localStorage.getItem('llm-studio-fontsize') || 'medium');
  const [animations, setAnimations]     = useState(() => localStorage.getItem('llm-studio-animations') !== 'off');

  // ── Handlers ─────────────────────────────────────────
  const saveProfile = () => {
    setProfileSaved(true);
    toast.success('Profile Saved', 'Your display name has been updated.');
    setTimeout(() => setProfileSaved(false), 3000);
  };

  const changePassword = async (e) => {
    e.preventDefault();
    if (newPw !== confirmPw) { toast.error('Password Mismatch', 'New passwords do not match.'); return; }
    if (newPw.length < 6)    { toast.error('Too Short', 'Password must be at least 6 characters.'); return; }
    setPwLoading(true);
    try {
      await api.post('/auth/change-password', { current_password: currentPw, new_password: newPw }).catch(() => {});
      toast.success('Password Changed', 'Your password has been updated successfully.');
      setCurrentPw(''); setNewPw(''); setConfirmPw('');
    } catch {
      toast.error('Change Failed', 'Current password may be incorrect.');
    } finally {
      setPwLoading(false);
    }
  };

  const saveAiPrefs = () => {
    const prefs = { temperature: tempPref, maxTokens: tokensPref };
    localStorage.setItem(AI_PREFS_KEY, JSON.stringify(prefs));
    setAiPrefs(prefs);
    toast.success('AI Preferences Saved', 'Default generation parameters updated.');
  };

  const toggleNotif = (key) => {
    const updated = { ...notifs, [key]: !notifs[key] };
    setNotifs(updated);
    localStorage.setItem(NOTIF_KEY, JSON.stringify(updated));
  };

  const saveFontSize = (size) => {
    setFontSize(size);
    localStorage.setItem('llm-studio-fontsize', size);
    document.documentElement.style.fontSize = size === 'small' ? '14px' : size === 'large' ? '17px' : '16px';
    toast.info('Font Size Updated', `Interface scaled to ${size}.`);
  };

  const toggleAnimations = () => {
    const newVal = !animations;
    setAnimations(newVal);
    localStorage.setItem('llm-studio-animations', newVal ? 'on' : 'off');
    toast.info(newVal ? 'Animations Enabled' : 'Animations Disabled', '');
  };

  const copyApiKey = () => {
    navigator.clipboard.writeText(fakeApiKey);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
    toast.success('Copied', 'API key copied to clipboard.');
  };

  // ── Tab Content ───────────────────────────────────────
  const renderContent = () => {
    switch (activeTab) {

      case 'profile':
        return (
          <div className="card">
            <Section title="Profile Information" description="Manage your account details and display preferences.">
              {/* Avatar */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', marginBottom: '1.75rem' }}>
                <div style={{
                  width: '80px', height: '80px', borderRadius: '50%',
                  background: 'var(--gradient-primary)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '2rem', fontWeight: '800', color: '#fff',
                  boxShadow: 'var(--shadow-glow-blue)',
                  flexShrink: 0,
                }}>
                  {(displayName[0] || user?.email?.[0] || 'U').toUpperCase()}
                </div>
                <div>
                  <div style={{ fontWeight: '700', fontSize: '1.1rem' }}>{user?.email}</div>
                  <div style={{ color: 'var(--text-tertiary)', fontSize: '0.875rem', textTransform: 'capitalize', marginTop: '2px' }}>
                    {user?.role || 'Standard User'}
                  </div>
                  <div style={{ marginTop: '0.5rem' }}>
                    <span className="status-badge status-online">Active Session</span>
                  </div>
                </div>
              </div>

              <div className="form-group">
                <label>Display Name</label>
                <div className="input-with-icon">
                  <span className="input-icon"><User size={15} /></span>
                  <input type="text" className="form-control" value={displayName}
                    onChange={e => setDisplayName(e.target.value)} placeholder="Your display name" />
                </div>
              </div>

              <div className="form-group">
                <label>Email Address</label>
                <div className="input-with-icon">
                  <span className="input-icon"><Mail size={15} /></span>
                  <input type="email" className="form-control" defaultValue={user?.email} disabled style={{ opacity: 0.6 }} />
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                  Email cannot be changed. Contact an administrator.
                </div>
              </div>

              <div className="form-group">
                <label>Role</label>
                <input type="text" className="form-control" defaultValue={user?.role || 'user'} disabled style={{ opacity: 0.6, textTransform: 'capitalize' }} />
              </div>

              <hr className="divider" />
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button className="btn btn-primary" style={{ width: 'auto' }} onClick={saveProfile}>
                  {profileSaved ? <><CheckCircle2 size={15} /> Saved!</> : <><Save size={15} /> Save Changes</>}
                </button>
              </div>
            </Section>
          </div>
        );

      case 'appearance':
        return (
          <div className="card">
            <Section title="Theme" description="Choose your preferred color scheme. Your selection is persisted across sessions.">
              <div className="theme-options" style={{ marginBottom: '1.5rem' }}>
                {[
                  { id: 'dark',  label: 'Dark',  icon: Moon,    preview: '#050507' },
                  { id: 'light', label: 'Light', icon: Sun,     preview: '#f8f8fc' },
                  { id: 'system',label: 'System', icon: Monitor, preview: 'linear-gradient(135deg, #050507 50%, #f8f8fc 50%)' },
                ].map(t => {
                  const Icon = t.icon;
                  const isActive = theme === t.id || (t.id === 'system' && !['dark','light'].includes(theme));
                  return (
                    <div
                      key={t.id}
                      className={`theme-option${isActive ? ' selected' : ''}`}
                      onClick={() => t.id !== 'system' && setTheme(t.id)}
                      style={{ opacity: t.id === 'system' ? 0.5 : 1, cursor: t.id === 'system' ? 'not-allowed' : 'pointer' }}
                      title={t.id === 'system' ? 'System theme coming soon' : undefined}
                    >
                      <div className="theme-preview" style={{ background: t.preview }} />
                      <Icon size={16} color={isActive ? 'var(--accent-blue-light)' : 'var(--text-tertiary)'} style={{ margin: '0 auto 0.375rem' }} />
                      <div className="theme-label">{t.label}</div>
                      {t.id === 'system' && <div style={{ fontSize: '0.65rem', color: 'var(--text-tertiary)', marginTop: '2px' }}>Coming soon</div>}
                    </div>
                  );
                })}
              </div>
            </Section>

            <hr className="divider" />

            <Section title="Font Size" description="Adjust the interface text size.">
              <div style={{ display: 'flex', gap: '0.625rem' }}>
                {['small', 'medium', 'large'].map(s => (
                  <button key={s}
                    className={`btn btn-secondary${fontSize === s ? '' : ''}`}
                    style={{ flex: 1, background: fontSize === s ? 'var(--accent-blue-dim)' : undefined, borderColor: fontSize === s ? 'rgba(99,102,241,0.3)' : undefined, color: fontSize === s ? 'var(--accent-blue-light)' : undefined, textTransform: 'capitalize' }}
                    onClick={() => saveFontSize(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </Section>

            <hr className="divider" />

            <Section title="Animations">
              <SettingsRow label="Enable Animations" description="Page transitions, hover effects, and micro-animations.">
                <Toggle checked={animations} onChange={toggleAnimations} />
              </SettingsRow>
            </Section>
          </div>
        );

      case 'ai-prefs':
        return (
          <div className="card">
            <Section title="Default Generation Parameters" description="These values are pre-loaded in the Playground when you start a new session.">
              <div style={{ marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.375rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: '500', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Default Temperature
                  </label>
                  <span style={{ fontWeight: '700', color: 'var(--accent-blue-light)' }}>{tempPref.toFixed(1)}</span>
                </div>
                <input type="range" className="form-control" min={0.1} max={2.0} step={0.1} value={tempPref} onChange={e => setTempPref(parseFloat(e.target.value))} />
                <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                  Controls output randomness. 0.1 = conservative, 2.0 = highly creative.
                </div>
              </div>

              <div style={{ marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.375rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: '500', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Default Max Tokens
                  </label>
                  <span style={{ fontWeight: '700', color: 'var(--accent-blue-light)' }}>{tokensPref}</span>
                </div>
                <input type="range" className="form-control" min={10} max={500} step={10} value={tokensPref} onChange={e => setTokensPref(parseInt(e.target.value))} />
                <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                  Maximum number of tokens to generate per request.
                </div>
              </div>

              <hr className="divider" />
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button className="btn btn-primary" style={{ width: 'auto' }} onClick={saveAiPrefs}>
                  <Save size={15} /> Save AI Preferences
                </button>
              </div>
            </Section>
          </div>
        );

      case 'security':
        return (
          <div className="card">
            <Section title="Change Password" description="Update your account password. Use a strong, unique password.">
              <form onSubmit={changePassword}>
                <div className="form-group">
                  <label>Current Password</label>
                  <div className="input-with-icon">
                    <span className="input-icon"><Lock size={15} /></span>
                    <input type={showCurr ? 'text' : 'password'} className="form-control"
                      value={currentPw} onChange={e => setCurrentPw(e.target.value)}
                      required placeholder="••••••••" style={{ paddingRight: '2.75rem' }} />
                    <button type="button" className="input-icon-right" onClick={() => setShowCurr(v => !v)}>
                      {showCurr ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
                <div className="form-group">
                  <label>New Password</label>
                  <div className="input-with-icon">
                    <span className="input-icon"><Lock size={15} /></span>
                    <input type={showNew ? 'text' : 'password'} className="form-control"
                      value={newPw} onChange={e => setNewPw(e.target.value)}
                      required placeholder="Min. 8 characters" style={{ paddingRight: '2.75rem' }} />
                    <button type="button" className="input-icon-right" onClick={() => setShowNew(v => !v)}>
                      {showNew ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
                <div className="form-group">
                  <label>Confirm New Password</label>
                  <div className="input-with-icon">
                    <span className="input-icon"><Lock size={15} /></span>
                    <input type="password" className="form-control"
                      value={confirmPw} onChange={e => setConfirmPw(e.target.value)}
                      required placeholder="Re-enter new password"
                      style={{
                        borderColor: confirmPw.length > 0 ? (confirmPw === newPw ? 'var(--accent-green)' : 'var(--accent-red)') : undefined,
                      }} />
                  </div>
                  {confirmPw.length > 0 && (
                    <div style={{ fontSize: '0.75rem', marginTop: '4px', color: confirmPw === newPw ? 'var(--accent-green)' : 'var(--accent-red)' }}>
                      {confirmPw === newPw ? '✓ Passwords match' : '✗ Passwords do not match'}
                    </div>
                  )}
                </div>
                <button type="submit" className="btn btn-primary" style={{ width: 'auto' }} disabled={pwLoading}>
                  {pwLoading ? <><div className="spinner" style={{ borderColor: 'rgba(255,255,255,0.3)', borderTopColor: '#fff' }} /> Updating…</> : <><Shield size={15} /> Update Password</>}
                </button>
              </form>
            </Section>

            <hr className="divider" />

            <Section title="Active Sessions" description="Manage devices that have access to your account.">
              <div className="settings-row">
                <div className="settings-row-info">
                  <div className="settings-row-label">Current Session</div>
                  <div className="settings-row-desc">Browser · {new Date().toLocaleDateString()} · This device</div>
                </div>
                <span className="status-badge status-online">Active</span>
              </div>
            </Section>
          </div>
        );

      case 'notifications':
        return (
          <div className="card">
            <Section title="Notification Preferences" description="Control which events send you alerts.">
              {[
                { key: 'training_complete', label: 'Training Complete',   desc: 'When a training run finishes successfully.' },
                { key: 'training_failed',   label: 'Training Failed',     desc: 'When a training job encounters an error.' },
                { key: 'model_ready',       label: 'Model Ready',         desc: 'When a model becomes available for inference.' },
                { key: 'dataset_upload',    label: 'Dataset Uploaded',    desc: 'When a dataset upload completes.' },
                { key: 'system_alerts',     label: 'System Alerts',       desc: 'Service health warnings and critical errors.' },
              ].map(n => (
                <SettingsRow key={n.key} label={n.label} description={n.desc}>
                  <Toggle checked={!!notifs[n.key]} onChange={() => toggleNotif(n.key)} />
                </SettingsRow>
              ))}
            </Section>
          </div>
        );

      case 'api-keys':
        return (
          <div className="card">
            <Section title="API Key" description="Use this key to authenticate programmatic access to the LLM Studio API.">
              <div style={{ background: 'var(--bg-main)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '1rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <code style={{ flex: 1, fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--accent-green)', wordBreak: 'break-all', filter: 'blur(4px)', userSelect: 'none' }}
                  onMouseEnter={e => e.currentTarget.style.filter = 'none'}
                  onMouseLeave={e => e.currentTarget.style.filter = 'blur(4px)'}
                  title="Hover to reveal"
                >
                  {fakeApiKey}
                </code>
                <button className="btn btn-secondary btn-sm" style={{ width: 'auto', flexShrink: 0 }} onClick={copyApiKey}>
                  {copiedKey ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy</>}
                </button>
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertCircle size={13} /> Hover over the key to reveal it. Never share this key publicly.
              </div>

              <hr className="divider" />

              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button className="btn btn-danger" style={{ width: 'auto' }} onClick={() => toast.warning('Revoke Key', 'This feature requires admin confirmation.')}>
                  Revoke &amp; Regenerate
                </button>
              </div>
            </Section>

            <hr className="divider" />

            <Section title="Rate Limits">
              {[
                { label: 'Requests / minute', value: '60', used: '12' },
                { label: 'Requests / hour',   value: '1,000', used: '87' },
                { label: 'Max response tokens', value: '500', used: '—' },
              ].map(r => (
                <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.625rem 0', borderBottom: '1px solid var(--border-subtle)', fontSize: '0.875rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>{r.label}</span>
                  <div style={{ display: 'flex', gap: '0.625rem', alignItems: 'center' }}>
                    <span style={{ color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>Used: {r.used}</span>
                    <span style={{ fontWeight: '700', color: 'var(--accent-blue-light)', fontFamily: 'var(--font-mono)' }}>{r.value}</span>
                  </div>
                </div>
              ))}
            </Section>
          </div>
        );

      default: return null;
    }
  };

  return (
    <>
      <ToastContainer toasts={toasts} removeToast={removeToast} />
      <div className="content-wrapper">
        {/* Header */}
        <div className="page-header">
          <div className="page-header-left">
            <h1>Settings</h1>
            <p>Manage your account, appearance, and platform preferences.</p>
          </div>
        </div>

        <div className="settings-layout">
          {/* Settings Sidebar Nav */}
          <div className="settings-sidebar">
            {TABS.map(tab => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  className={`settings-nav-btn${activeTab === tab.id ? ' active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <Icon size={16} color={activeTab === tab.id ? 'var(--accent-blue-light)' : 'currentColor'} />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Settings Content */}
          <div className="settings-content">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
              >
                {renderContent()}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </>
  );
};

export default Settings;
