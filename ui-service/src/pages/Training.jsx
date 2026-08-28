import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Zap, Play, Square, Activity, Settings, Clock,
  CheckCircle, PauseCircle, Sliders, Database,
  Layers, Trash2, Download, RefreshCw, TrendingDown, Info
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import api from '../api/axios';
import ToastContainer from '../components/ToastContainer';
import { useToast } from '../hooks/useToast';

const ParamSlider = ({ label, name, value, min, max, step, form, setForm, disabled, format }) => (
  <div className="form-group" style={{ marginBottom: '1rem' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.375rem' }}>
      <label style={{ margin: 0 }}>{label}</label>
      <span style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--accent-blue-light)' }}>
        {format ? format(value) : value}
      </span>
    </div>
    <input
      type="range" className="form-control"
      min={min} max={max} step={step || 1} value={value}
      onChange={e => setForm(f => ({ ...f, [name]: step && String(step).includes('.') ? parseFloat(e.target.value) : parseInt(e.target.value) }))}
      disabled={disabled}
    />
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '2px' }}>
      <span>{min}</span><span>{max}</span>
    </div>
  </div>
);

const Training = () => {
  const [datasets, setDatasets] = useState([]);
  const [jobs, setJobs]         = useState([]);
  const [form, setForm] = useState({
    dataset_id: '', base_model: 'GPT-Style CharTransformer',
    epochs: 10, learning_rate: 0.002, batch_size: 8,
    context_window: 64, embed_dim: 64, layers: 4, heads: 4, dropout: 0.1,
  });
  const [loading, setLoading]         = useState(false);
  const [activeJobId, setActiveJobId] = useState(null);
  const [activeJobData, setActiveJobData] = useState(null);
  const [startTime, setStartTime]     = useState(null);
  const [eta, setEta]                 = useState(null);

  const pollInterval = useRef(null);
  const { toasts, toast, removeToast } = useToast();

  useEffect(() => {
    api.get('/datasets').then(res => setDatasets(res.data || [])).catch(() => {});
    fetchModels();
    return () => clearInterval(pollInterval.current);
  }, []);

  const fetchModels = () =>
    api.get('/ai/models').then(res => setJobs(res.data || [])).catch(() => {});

  const pollJobStatus = async (jobId) => {
    try {
      const res = await api.get(`/ai/train/status/${jobId}`);
      setActiveJobData(res.data);

      // ETA calculation
      if (res.data.progress > 0 && startTime) {
        const elapsed = (Date.now() - startTime) / 1000;
        const estimatedTotal = elapsed / (res.data.progress / 100);
        const remaining = Math.max(0, estimatedTotal - elapsed);
        setEta(remaining);
      }

      if (res.data.status === 'completed') {
        clearInterval(pollInterval.current);
        fetchModels();
        setStartTime(null);
        setEta(null);
        toast.success('Training Complete!', `Model "${form.base_model}" is ready for inference.`);
      }
      if (res.data.status === 'failed') {
        clearInterval(pollInterval.current);
        setStartTime(null);
        toast.error('Training Failed', 'Check the terminal logs for details.');
      }
    } catch (err) {
      clearInterval(pollInterval.current);
      toast.error('Poll Error', 'Lost connection to training job.');
    }
  };

  const handleTrain = async (e) => {
    e.preventDefault();
    if (!form.dataset_id) { toast.error('No Dataset', 'Please select a dataset first.'); return; }
    setLoading(true);
    try {
      const res = await api.post('/ai/train', form);
      setActiveJobId(res.data.job_id);
      setStartTime(Date.now());
      pollInterval.current = setInterval(() => pollJobStatus(res.data.job_id), 2000);
      toast.info('Training Started', `Job ${res.data.job_id?.substring(0, 8)}… launched.`);
    } catch (err) {
      toast.error('Failed to Start', err.response?.data?.detail || 'Could not launch training job.');
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (action) => {
    if (!activeJobId) return;
    try {
      await api.post(`/ai/train/${action}/${activeJobId}`);
      pollJobStatus(activeJobId);
      const labels = { pause: 'Paused', resume: 'Resumed', stop: 'Stopped' };
      toast.info(`Job ${labels[action] || action}`, `Training job ${action}d.`);
    } catch {
      toast.error(`${action} Failed`, `Could not ${action} the training job.`);
    }
  };

  const handleDeleteModel = async (jobId, name) => {
    if (!window.confirm(`Delete model "${name}"? This cannot be undone.`)) return;
    try {
      await api.delete(`/ai/models/${jobId}`).catch(() => {});
      setJobs(prev => prev.filter(j => j.job_id !== jobId));
      toast.success('Model Deleted', `"${name}" removed.`);
    } catch {
      toast.error('Delete Failed', 'Could not remove the model.');
    }
  };

  const isTrainingActive = activeJobData?.status === 'running' || activeJobData?.status === 'paused';
  const progress = activeJobData?.progress || 0;

  const formatEta = (secs) => {
    if (!secs || secs <= 0) return '—';
    const m = Math.floor(secs / 60), s = Math.floor(secs % 60);
    return m > 0 ? `${m}m ${s}s` : `${s}s`;
  };

  const CustomTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    return (
      <div style={{ background: '#0d1117', border: '1px solid #30363d', borderRadius: '8px', padding: '0.625rem 0.875rem', fontSize: '0.78rem' }}>
        <div style={{ color: '#6e7681', marginBottom: '3px' }}>Epoch {label}</div>
        {payload.map(p => <div key={p.name} style={{ color: p.color, fontWeight: '600' }}>{p.name}: {typeof p.value === 'number' ? p.value.toFixed(4) : p.value}</div>)}
      </div>
    );
  };

  return (
    <>
      <ToastContainer toasts={toasts} removeToast={removeToast} />
      <div className="content-wrapper">
        {/* Header */}
        <div className="page-header">
          <div className="page-header-left">
            <h1>Training Studio</h1>
            <p>Configure hyperparameters, launch distributed runs, and monitor live PyTorch telemetry.</p>
          </div>
        </div>

        <div className="grid grid-2" style={{
          gridTemplateColumns: isTrainingActive ? '1fr 1fr' : '1.5fr 1fr',
          transition: 'grid-template-columns 0.4s ease',
          alignItems: 'start',
        }}>
          {/* ── Config Panel ────────────────────────── */}
          <div className="card">
            <h3 style={{ fontSize: '0.95rem', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Settings size={17} color="var(--accent-blue-light)" /> Model Configuration
            </h3>
            <form onSubmit={handleTrain}>
              {/* Dataset + Architecture */}
              <div className="grid grid-2" style={{ gap: '0.875rem', marginBottom: '1rem' }}>
                <div className="form-group">
                  <label><Database size={12} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '4px' }} />Source Dataset</label>
                  <select
                    className="form-control" value={form.dataset_id}
                    onChange={e => setForm(f => ({ ...f, dataset_id: e.target.value }))}
                    required disabled={isTrainingActive}
                  >
                    <option value="">— Select Dataset —</option>
                    {datasets.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                  {datasets.length === 0 && (
                    <div style={{ fontSize: '0.73rem', color: 'var(--accent-amber)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Info size={11} /> No datasets found. Upload one first.
                    </div>
                  )}
                </div>
                <div className="form-group">
                  <label>Architecture</label>
                  <input
                    type="text" className="form-control" value={form.base_model}
                    onChange={e => setForm(f => ({ ...f, base_model: e.target.value }))}
                    required disabled={isTrainingActive}
                  />
                </div>
              </div>

              {/* Hyperparameters */}
              <div style={{ background: 'var(--bg-main)', padding: '1.25rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', marginBottom: '1.25rem' }}>
                <h4 style={{ fontSize: '0.8rem', marginBottom: '1rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  <Sliders size={13} /> Hyperparameters
                </h4>
                <div className="grid grid-3" style={{ gap: '0.5rem 1rem' }}>
                  <ParamSlider label="Epochs"         name="epochs"         value={form.epochs}         min={1}    max={200} form={form} setForm={setForm} disabled={isTrainingActive} />
                  <ParamSlider label="Batch Size"     name="batch_size"     value={form.batch_size}     min={1}    max={64}  form={form} setForm={setForm} disabled={isTrainingActive} />
                  <ParamSlider label="Context Window" name="context_window" value={form.context_window} min={16}   max={256} step={16} form={form} setForm={setForm} disabled={isTrainingActive} />
                  <ParamSlider label="Embed Dim"      name="embed_dim"      value={form.embed_dim}      min={32}   max={256} step={32} form={form} setForm={setForm} disabled={isTrainingActive} />
                  <ParamSlider label="Layers"         name="layers"         value={form.layers}         min={1}    max={12}  form={form} setForm={setForm} disabled={isTrainingActive} />
                  <ParamSlider label="Attn Heads"     name="heads"          value={form.heads}          min={1}    max={12}  form={form} setForm={setForm} disabled={isTrainingActive} />
                  <ParamSlider label="Dropout"        name="dropout"        value={form.dropout}        min={0}    max={0.5} step={0.05} form={form} setForm={setForm} disabled={isTrainingActive} format={v => v.toFixed(2)} />
                </div>
                <div className="form-group" style={{ marginBottom: 0, marginTop: '0.5rem' }}>
                  <label>Learning Rate</label>
                  <select className="form-control" value={form.learning_rate}
                    onChange={e => setForm(f => ({ ...f, learning_rate: parseFloat(e.target.value) }))}
                    disabled={isTrainingActive}
                  >
                    <option value={0.01}>0.01 — Fast Convergence</option>
                    <option value={0.002}>0.002 — Balanced (recommended)</option>
                    <option value={0.0005}>0.0005 — Fine-grained</option>
                    <option value={0.0001}>0.0001 — Slow, precise</option>
                  </select>
                </div>
              </div>

              {/* Model Summary */}
              <div style={{ background: 'var(--accent-blue-dim)', border: '1px solid rgba(99,102,241,0.2)', borderRadius: 'var(--radius-md)', padding: '0.875rem', marginBottom: '1.25rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                <div style={{ fontWeight: '600', color: 'var(--accent-blue-light)', marginBottom: '0.5rem', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Architecture Preview
                </div>
                <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap' }}>
                  {[
                    { l: 'Params', v: `~${((form.embed_dim * form.layers * form.heads * 4) / 1000).toFixed(1)}K` },
                    { l: 'Context', v: `${form.context_window} tok` },
                    { l: 'd_model', v: form.embed_dim },
                    { l: 'Layers', v: form.layers },
                  ].map(s => (
                    <div key={s.l}>
                      <span style={{ color: 'var(--text-tertiary)' }}>{s.l}: </span>
                      <span style={{ fontWeight: '700', color: 'var(--accent-blue-light)', fontFamily: 'var(--font-mono)' }}>{s.v}</span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-full"
                disabled={loading || isTrainingActive}
              >
                {loading
                  ? <><div className="spinner" style={{ borderColor: 'rgba(255,255,255,0.3)', borderTopColor: '#fff' }} /> Initializing…</>
                  : <><Play size={15} /> Launch Training Run</>
                }
              </button>
            </form>
          </div>

          {/* ── Right Panel: Active Job OR Model Registry ── */}
          <AnimatePresence mode="wait">
            {isTrainingActive ? (
              <motion.div key="active" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* Job Controls */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: activeJobData.status === 'paused' ? 'var(--accent-amber)' : 'var(--accent-green)' }}>
                    <Activity size={17} />
                    Active Run
                    <span className={`status-badge ${activeJobData.status === 'paused' ? 'status-pending' : 'status-online'}`} style={{ fontSize: '0.65rem' }}>
                      {activeJobData.status?.toUpperCase()}
                    </span>
                  </h3>
                  <div style={{ display: 'flex', gap: '0.375rem' }}>
                    {activeJobData.status === 'running' && (
                      <button className="btn btn-secondary btn-sm" onClick={() => handleAction('pause')} style={{ width: 'auto', color: 'var(--accent-amber)', borderColor: 'rgba(245,158,11,0.3)' }}>
                        <PauseCircle size={13} /> Pause
                      </button>
                    )}
                    {activeJobData.status === 'paused' && (
                      <button className="btn btn-success btn-sm" onClick={() => handleAction('resume')} style={{ width: 'auto' }}>
                        <Play size={13} /> Resume
                      </button>
                    )}
                    <button className="btn btn-danger btn-sm" onClick={() => handleAction('stop')} style={{ width: 'auto' }}>
                      <Square size={13} /> Stop
                    </button>
                  </div>
                </div>

                {/* Progress */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.5rem' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Progress</span>
                    <span style={{ fontWeight: '700', color: 'var(--accent-blue-light)' }}>{progress}%</span>
                  </div>
                  <div className="progress-bar" style={{ height: '8px' }}>
                    <motion.div
                      className={`progress-fill${activeJobData.status === 'running' ? ' animated' : ''}`}
                      animate={{ width: `${progress}%` }}
                      transition={{ duration: 0.5, ease: 'easeOut' }}
                      style={{ background: activeJobData.status === 'paused' ? 'var(--accent-amber)' : 'var(--gradient-primary)' }}
                    />
                  </div>
                </div>

                {/* Telemetry Stats */}
                <div className="grid grid-2" style={{ gap: '0.625rem' }}>
                  {[
                    { label: 'Current Epoch', value: activeJobData.current_epoch ?? '—', icon: Clock },
                    { label: 'Loss',          value: activeJobData.loss != null ? activeJobData.loss.toFixed(4) : '—', icon: TrendingDown },
                    { label: 'ETA',           value: formatEta(eta), icon: Clock },
                    { label: 'Speed',         value: activeJobData.speed ?? '—', icon: Zap },
                  ].map(stat => {
                    const Icon = stat.icon;
                    return (
                      <div key={stat.label} style={{ padding: '0.75rem', background: 'var(--bg-main)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Icon size={11} /> {stat.label}
                        </div>
                        <div style={{ fontSize: '1.1rem', fontWeight: '700', fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>
                          {stat.value}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Hyperparameter Logging (Active Job) */}
                <div style={{ background: 'var(--bg-main)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', padding: '0.875rem' }}>
                  <h4 style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.625rem', display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                    <Sliders size={12} /> Active Hyperparameters
                  </h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                    {[
                      { l: 'Base Model', v: form.base_model },
                      { l: 'Epochs', v: form.epochs },
                      { l: 'Batch Size', v: form.batch_size },
                      { l: 'Learning Rate', v: form.learning_rate },
                      { l: 'Context Win', v: form.context_window },
                      { l: 'Embed Dim', v: form.embed_dim },
                      { l: 'Layers', v: form.layers },
                      { l: 'Heads', v: form.heads },
                    ].map(p => (
                      <div key={p.l} style={{ background: 'var(--bg-card)', padding: '0.375rem 0.625rem', borderRadius: '4px', border: '1px solid var(--border-subtle)', fontSize: '0.75rem' }}>
                        <span style={{ color: 'var(--text-tertiary)', marginRight: '6px' }}>{p.l}:</span>
                        <span style={{ fontWeight: '600', color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>{p.v}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live Loss Chart */}
                <div style={{ flex: 1 }}>
                  <h4 style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.625rem', display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                    <TrendingDown size={13} /> Live Loss Curve
                  </h4>
                  <div style={{ height: '160px', background: 'var(--bg-main)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', padding: '0.5rem' }}>
                    {activeJobData.history?.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={activeJobData.history} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                          <defs>
                            <linearGradient id="lossGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%"  stopColor="var(--accent-blue)" stopOpacity={0.5} />
                              <stop offset="95%" stopColor="var(--accent-blue)" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                          <XAxis dataKey="epoch" stroke="#6e7681" fontSize={10} tickLine={false} axisLine={false} />
                          <YAxis stroke="#6e7681" fontSize={10} tickLine={false} axisLine={false} />
                          <Tooltip content={<CustomTooltip />} />
                          <Area type="monotone" dataKey="loss" name="Loss" stroke="var(--accent-blue)" strokeWidth={2} fillOpacity={1} fill="url(#lossGrad)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    ) : (
                      <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6e7681', fontSize: '0.8rem' }}>
                        Awaiting first gradient step…
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            ) : (
              /* Model Registry */
              <motion.div key="registry" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} className="card" style={{ display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                  <h3 style={{ fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Layers size={17} color="var(--accent-purple)" /> Model Registry
                  </h3>
                  <button className="btn btn-ghost btn-sm" onClick={fetchModels} style={{ width: 'auto' }}>
                    <RefreshCw size={13} />
                  </button>
                </div>

                <div style={{ flex: 1, overflowY: 'auto' }}>
                  {jobs.length === 0 ? (
                    <div className="empty-state">
                      <Clock size={36} className="empty-state-icon" />
                      <h3>No models yet</h3>
                      <p>Train your first model to see it here. Models are saved automatically on completion.</p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                      {jobs.map(job => (
                        <motion.div
                          key={job.job_id}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          style={{
                            padding: '0.875rem', background: 'var(--bg-main)',
                            borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)',
                            position: 'relative', overflow: 'hidden',
                          }}
                        >
                          {/* Left Accent Line */}
                          <div style={{ position: 'absolute', top: 0, left: 0, width: '3px', height: '100%', background: 'var(--gradient-primary)' }} />
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <div style={{ flex: 1, paddingLeft: '0.625rem' }}>
                              <div style={{ fontWeight: '600', fontSize: '0.875rem', marginBottom: '2px' }}>{job.name}</div>
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                                <Clock size={11} /> {new Date(job.created_at).toLocaleString()}
                              </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', flexShrink: 0 }}>
                              <span className="status-badge status-online" style={{ fontSize: '0.65rem' }}>
                                <CheckCircle size={10} style={{ marginRight: '3px' }} /> Ready
                              </span>
                              <button
                                className="btn btn-ghost btn-sm"
                                style={{ width: 'auto', padding: '0.25rem 0.4rem' }}
                                title="Export model"
                                onClick={() => toast.info('Export', 'Export feature coming soon.')}
                              >
                                <Download size={13} />
                              </button>
                              <button
                                className="btn btn-danger btn-sm"
                                style={{ width: 'auto', padding: '0.25rem 0.4rem' }}
                                title="Delete model"
                                onClick={() => handleDeleteModel(job.job_id, job.name)}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </>
  );
};

export default Training;
