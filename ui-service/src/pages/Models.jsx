import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Brain, Plus, UploadCloud, Trash2, Download, Search,
  RefreshCw, X, ChevronDown, ChevronUp, Save, Server
} from 'lucide-react';
import api from '../api/axios';
import ToastContainer from '../components/ToastContainer';
import { useToast } from '../hooks/useToast';

const formatDate = (d) => new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

const formatNumber = (num) => {
  if (num >= 1e9) return (num / 1e9).toFixed(1) + 'B';
  if (num >= 1e6) return (num / 1e6).toFixed(1) + 'M';
  if (num >= 1e3) return (num / 1e3).toFixed(1) + 'K';
  return num;
};

const Models = () => {
  const [models, setModels] = useState([]);
  const [fetching, setFetching] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState('created_at');
  const [sortAsc, setSortAsc] = useState(false);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);

  const [loading, setLoading] = useState(false);
  const { toasts, toast, removeToast } = useToast();
  const fileInputRef = useRef(null);

  // Form State
  const initialForm = {
    base_model: 'GPT-Mini',
    embed_dim: 64,
    layers: 4,
    heads: 4,
    context_window: 64,
    dropout: 0.0
  };
  const [formData, setFormData] = useState(initialForm);
  const [file, setFile] = useState(null);

  const fetchModels = useCallback(async () => {
    setFetching(true);
    try {
      const res = await api.get('/ai/models');
      setModels(res.data || []);
    } catch {
      toast.error('Fetch Failed', 'Could not load models from server.');
    } finally {
      setFetching(false);
    }
  }, []);

  useEffect(() => { fetchModels(); }, [fetchModels]);

  const handleInputChange = (e) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'number' ? Number(value) : value
    }));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post('/ai/models/create', formData);
      toast.success('Model Created', `Initialized new model "${formData.base_model}".`);
      setShowCreateModal(false);
      setFormData(initialForm);
      fetchModels();
    } catch (err) {
      toast.error('Creation Failed', err.response?.data?.detail || 'An error occurred.');
    } finally {
      setLoading(false);
    }
  };

  const handleImport = async (e) => {
    e.preventDefault();
    if (!file) return toast.error('Error', 'Please select a .pt file');
    setLoading(true);
    
    const fd = new FormData();
    fd.append('file', file);
    fd.append('base_model', formData.base_model);
    fd.append('embed_dim', formData.embed_dim);
    fd.append('layers', formData.layers);
    fd.append('heads', formData.heads);
    fd.append('context_window', formData.context_window);
    fd.append('dropout', formData.dropout);

    try {
      await api.post('/ai/models/import', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success('Model Imported', `Weights imported successfully.`);
      setShowImportModal(false);
      setFile(null);
      setFormData(initialForm);
      fetchModels();
    } catch (err) {
      toast.error('Import Failed', err.response?.data?.detail || 'An error occurred.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (jobId, name) => {
    if (!window.confirm(`Delete "${name}"? This will remove the checkpoint and cannot be undone.`)) return;
    setModels(prev => prev.filter(m => m.job_id !== jobId));
    try {
      await api.delete(`/ai/models/${jobId}`);
      toast.success('Model Deleted', `"${name}" has been removed.`);
    } catch {
      toast.error('Delete Failed', 'Could not delete the model.');
      fetchModels();
    }
  };

  const handleExport = async (jobId, name) => {
    try {
      const res = await api.get(`/ai/models/${jobId}/export`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `checkpoint_${name.replace(/\s+/g, '_')}_${jobId.substring(0, 8)}.pt`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      toast.success('Export Started', 'Model checkpoint download started.');
    } catch (err) {
      toast.error('Export Failed', 'Could not export the model. It might be incomplete.');
    }
  };

  const handleSort = (field) => {
    if (sortField === field) setSortAsc(a => !a);
    else { setSortField(field); setSortAsc(true); }
  };

  const filtered = models
    .filter(m => m.name?.toLowerCase().includes(searchTerm.toLowerCase()))
    .sort((a, b) => {
      let va = a[sortField], vb = b[sortField];
      if (typeof va === 'string') va = va.toLowerCase(), vb = vb.toLowerCase();
      if (va < vb) return sortAsc ? -1 : 1;
      if (va > vb) return sortAsc ? 1 : -1;
      return 0;
    });

  const SortIcon = ({ field }) => {
    if (sortField !== field) return <ChevronDown size={12} opacity={0.3} />;
    return sortAsc ? <ChevronUp size={12} /> : <ChevronDown size={12} />;
  };

  const ModelFormFields = () => (
    <>
      <div className="form-group">
        <label>Model Name</label>
        <input required type="text" className="form-control" name="base_model" value={formData.base_model} onChange={handleInputChange} placeholder="e.g. GPT-Mini-Custom" />
      </div>
      <div className="grid grid-2" style={{ gap: '1rem' }}>
        <div className="form-group">
          <label>Embedding Dimension</label>
          <input required type="number" className="form-control" name="embed_dim" value={formData.embed_dim} onChange={handleInputChange} min="16" step="16" />
        </div>
        <div className="form-group">
          <label>Context Window</label>
          <input required type="number" className="form-control" name="context_window" value={formData.context_window} onChange={handleInputChange} min="16" step="16" />
        </div>
        <div className="form-group">
          <label>Transformer Layers</label>
          <input required type="number" className="form-control" name="layers" value={formData.layers} onChange={handleInputChange} min="1" max="48" />
        </div>
        <div className="form-group">
          <label>Attention Heads</label>
          <input required type="number" className="form-control" name="heads" value={formData.heads} onChange={handleInputChange} min="1" max="64" />
        </div>
        <div className="form-group">
          <label>Dropout</label>
          <input required type="number" className="form-control" name="dropout" value={formData.dropout} onChange={handleInputChange} min="0" max="0.9" step="0.05" />
        </div>
      </div>
    </>
  );

  return (
    <>
      <ToastContainer toasts={toasts} removeToast={removeToast} />

      <div className="content-wrapper">
        <div className="page-header">
          <div className="page-header-left">
            <h1>Model Manager</h1>
            <p>Create, import, export, and manage your AI model checkpoints.</p>
          </div>
          <div className="page-header-actions">
            <button className="btn btn-secondary btn-sm" onClick={fetchModels}>
              <RefreshCw size={14} /> Refresh
            </button>
            <button className="btn btn-primary btn-sm" onClick={() => { setFormData(initialForm); setShowCreateModal(true); }}>
              <Plus size={14} /> Create Model
            </button>
            <button className="btn btn-secondary btn-sm" onClick={() => { setFormData(initialForm); setFile(null); setShowImportModal(true); }}>
              <UploadCloud size={14} /> Import Weights
            </button>
          </div>
        </div>

        {/* Create Modal */}
        <AnimatePresence>
          {showCreateModal && (
            <motion.div className="modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowCreateModal(false)}>
              <motion.div className="modal-box" initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                  <h3>Create Blank Model</h3>
                  <button className="btn-ghost btn-sm" onClick={() => setShowCreateModal(false)}><X size={16} /></button>
                </div>
                <form onSubmit={handleCreate}>
                  <div className="modal-body">
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                      Initialize a new model with randomized weights ready for training.
                    </p>
                    <ModelFormFields />
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-secondary" onClick={() => setShowCreateModal(false)}>Cancel</button>
                    <button type="submit" className="btn btn-primary" disabled={loading}>
                      {loading ? 'Creating...' : 'Initialize Architecture'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Import Modal */}
        <AnimatePresence>
          {showImportModal && (
            <motion.div className="modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowImportModal(false)}>
              <motion.div className="modal-box" initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                  <h3>Import PyTorch Weights</h3>
                  <button className="btn-ghost btn-sm" onClick={() => setShowImportModal(false)}><X size={16} /></button>
                </div>
                <form onSubmit={handleImport}>
                  <div className="modal-body">
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                      Upload an existing `.pt` weights file. Ensure the architecture matches the model precisely.
                    </p>
                    <div className="form-group">
                      <label>Weights File (.pt)</label>
                      <input type="file" className="form-control" accept=".pt" onChange={e => setFile(e.target.files?.[0])} required />
                    </div>
                    <ModelFormFields />
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-secondary" onClick={() => setShowImportModal(false)}>Cancel</button>
                    <button type="submit" className="btn btn-primary" disabled={loading || !file}>
                      {loading ? 'Uploading...' : 'Import Checkpoint'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Model Registry Card */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <h3 style={{ fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Server size={17} color="var(--accent-blue)" /> Model Registry
              {!fetching && (
                <span className="status-badge status-info" style={{ fontSize: '0.65rem' }}>
                  {filtered.length}
                </span>
              )}
            </h3>
            <div style={{ position: 'relative' }}>
              <Search size={14} color="var(--text-tertiary)" style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
              <input
                type="text" className="form-control" placeholder="Search models…"
                value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
                style={{ paddingLeft: '2.25rem', paddingRight: '2rem', width: '250px' }}
              />
              {searchTerm && (
                <button onClick={() => setSearchTerm('')} style={{ position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)' }}>
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            {fetching ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                {[1, 2, 3].map(i => <div key={i} className="skeleton" style={{ height: '54px' }} />)}
              </div>
            ) : filtered.length === 0 ? (
              <div className="empty-state">
                <Brain size={40} className="empty-state-icon" />
                <h3>No models found</h3>
                <p>Create a new blank model or import existing PyTorch weights to get started.</p>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th onClick={() => handleSort('name')} style={{ cursor: 'pointer' }}><div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>Name <SortIcon field="name" /></div></th>
                    <th onClick={() => handleSort('params')} style={{ cursor: 'pointer' }}><div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>Parameters <SortIcon field="params" /></div></th>
                    <th>Architecture</th>
                    <th>Context</th>
                    <th onClick={() => handleSort('created_at')} style={{ cursor: 'pointer' }}><div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>Created <SortIcon field="created_at" /></div></th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  <AnimatePresence>
                    {filtered.map(m => (
                      <motion.tr key={m.job_id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                            <div style={{ padding: '0.35rem', background: 'var(--bg-main)', borderRadius: '6px' }}>
                              <Brain size={15} color="var(--accent-purple)" />
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                              <span style={{ fontWeight: '500', fontSize: '0.875rem' }}>{m.name}</span>
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>{m.job_id.substring(0,8)}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span style={{ color: 'var(--accent-blue-light)', fontWeight: '600', fontSize: '0.85rem' }}>
                            {formatNumber(m.params)}
                          </span>
                        </td>
                        <td>
                          <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', display: 'flex', gap: '0.5rem' }}>
                            <span title="Layers">L: {m.layers}</span>
                            <span title="Heads">H: {m.heads}</span>
                            <span title="Embedding Dim">D: {m.embed_dim}</span>
                          </span>
                        </td>
                        <td>
                          <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                            {m.context_window} tokens
                          </span>
                        </td>
                        <td style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                          {formatDate(m.created_at)}
                        </td>
                        <td>
                          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.375rem' }}>
                            <button className="btn btn-ghost btn-sm" style={{ padding: '0.35rem 0.625rem' }} onClick={() => handleExport(m.job_id, m.name)} title="Export Weights (.pt)">
                              <Download size={14} />
                            </button>
                            <button className="btn btn-danger btn-sm" style={{ padding: '0.35rem 0.625rem' }} onClick={() => handleDelete(m.job_id, m.name)} title="Delete Model">
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default Models;
