import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Database, UploadCloud, Trash2, Search, FileText,
  Eye, Copy, Check, Edit2, X, RefreshCw, ChevronDown, ChevronUp,
  File, AlertCircle, Activity, Wand2, AlertTriangle, PieChart
} from 'lucide-react';
import api from '../api/axios';
import ToastContainer from '../components/ToastContainer';
import { useToast } from '../hooks/useToast';

const formatBytes = (bytes) => {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024, sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

const formatDate = (d) => new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

const Datasets = () => {
  const [datasets, setDatasets] = useState([]);
  const [file, setFile]         = useState(null);
  const [loading, setLoading]   = useState(false);
  const [fetching, setFetching] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField]   = useState('created_at');
  const [sortAsc, setSortAsc]       = useState(false);
  const [dragging, setDragging]     = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [renamingId, setRenamingId] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const [copiedPreview, setCopiedPreview] = useState(false);

  // Intelligence Modal State
  const [intelData, setIntelData] = useState(null);
  const [intelLoading, setIntelLoading] = useState(false);
  const [validationData, setValidationData] = useState(null);
  const [valLoading, setValLoading] = useState(false);
  const [cleanLoading, setCleanLoading] = useState(false);

  const fileInputRef = useRef(null);
  const { toasts, toast, removeToast } = useToast();

  // ── Fetch ────────────────────────────────────────────
  const fetchDatasets = useCallback(async () => {
    setFetching(true);
    try {
      const res = await api.get('/datasets');
      setDatasets(res.data || []);
    } catch {
      toast.error('Fetch Failed', 'Could not load datasets from server.');
    } finally {
      setFetching(false);
    }
  }, []);

  useEffect(() => { fetchDatasets(); }, []);

  // ── Upload ───────────────────────────────────────────
  const handleUpload = async (fileToUpload) => {
    if (!fileToUpload) return;
    setLoading(true);
    const fd = new FormData();
    fd.append('file', fileToUpload);
    try {
      await api.post('/datasets/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setFile(null);
      toast.success('Dataset Uploaded', `"${fileToUpload.name}" added to repository.`);
      await fetchDatasets();
    } catch (err) {
      toast.error('Upload Failed', err.response?.data?.error || 'An error occurred during upload.');
    } finally {
      setLoading(false);
    }
  };

  const handleFormSubmit = (e) => { e.preventDefault(); handleUpload(file); };

  // ── Drag & Drop ──────────────────────────────────────
  const handleDragOver = (e) => { e.preventDefault(); setDragging(true); };
  const handleDragLeave = () => setDragging(false);
  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) { setFile(dropped); }
  };

  // ── Delete ───────────────────────────────────────────
  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete "${name}"? This is irreversible.`)) return;
    setDatasets(prev => prev.filter(d => d.id !== id));
    try {
      await api.delete(`/datasets/${id}`);
      toast.success('Dataset Deleted', `"${name}" has been removed.`);
    } catch {
      toast.error('Delete Failed', 'Could not delete the dataset.');
      fetchDatasets();
    }
  };

  // ── Preview ──────────────────────────────────────────
  const handlePreview = async (id, name) => {
    setPreviewData({ name, content: null, loading: true });
    setPreviewLoading(true);
    try {
      const res = await api.get(`/datasets/${id}/preview`);
      setPreviewData({ name, content: res.data.preview, size: res.data.total_size, loading: false });
    } catch {
      setPreviewData({ name, content: '⚠ Error loading preview. File may be missing or corrupt.', loading: false });
    } finally {
      setPreviewLoading(false);
    }
  };

  // ── Intelligence & Validation ────────────────────────
  const handleIntel = async (id, name) => {
    setIntelData({ id, name, stats: null });
    setValidationData(null);
    setIntelLoading(true);
    try {
      const res = await api.get(`/datasets/${id}/stats`);
      setIntelData({ id, name, stats: res.data });
    } catch {
      toast.error('Stats Error', 'Could not load dataset statistics.');
    } finally {
      setIntelLoading(false);
    }
  };

  const handleValidate = async (id) => {
    setValLoading(true);
    try {
      const res = await api.get(`/datasets/${id}/validate`);
      setValidationData(res.data);
    } catch {
      toast.error('Validation Error', 'Could not validate dataset.');
    } finally {
      setValLoading(false);
    }
  };

  const handleClean = async (id) => {
    setCleanLoading(true);
    try {
      await api.post(`/datasets/${id}/clean`);
      toast.success('Dataset Cleaned', 'Invalid characters were removed.');
      // Refresh stats and datasets
      handleIntel(id, intelData.name);
      fetchDatasets();
    } catch {
      toast.error('Clean Error', 'Could not clean dataset.');
    } finally {
      setCleanLoading(false);
    }
  };

  // ── Rename ───────────────────────────────────────────
  const startRename = (d) => { setRenamingId(d.id); setRenameValue(d.name); };
  const cancelRename = () => { setRenamingId(null); setRenameValue(''); };
  const commitRename = async (id) => {
    if (!renameValue.trim()) return;
    const old = datasets.find(d => d.id === id)?.name;
    setDatasets(prev => prev.map(d => d.id === id ? { ...d, name: renameValue.trim() } : d));
    setRenamingId(null);
    try {
      await api.patch(`/datasets/${id}`, { name: renameValue.trim() });
      toast.success('Renamed', `Dataset renamed to "${renameValue.trim()}".`);
    } catch {
      toast.error('Rename Failed', 'Could not rename the dataset.');
      fetchDatasets();
    }
  };

  // ── Sort / Filter ────────────────────────────────────
  const handleSort = (field) => {
    if (sortField === field) setSortAsc(a => !a);
    else { setSortField(field); setSortAsc(true); }
  };

  const filtered = datasets
    .filter(d => d.name?.toLowerCase().includes(searchTerm.toLowerCase()))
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

  return (
    <>
      <ToastContainer toasts={toasts} removeToast={removeToast} />

      <div className="content-wrapper">
        {/* Header */}
        <div className="page-header">
          <div className="page-header-left">
            <h1>Data Management Lab</h1>
            <p>Upload, preview, rename, and manage training corpora.</p>
          </div>
          <div className="page-header-actions">
            <button className="btn btn-secondary btn-sm" onClick={fetchDatasets}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        </div>

        {/* Preview Modal */}
        <AnimatePresence>
          {previewData && (
            <motion.div
              className="modal-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPreviewData(null)}
            >
              <motion.div
                className="modal-box"
                initial={{ scale: 0.92, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.92, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                onClick={e => e.stopPropagation()}
              >
                <div className="modal-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <FileText size={18} color="var(--accent-blue-light)" />
                    <h3>Preview: {previewData.name}</h3>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        navigator.clipboard.writeText(previewData.content || '');
                        setCopiedPreview(true);
                        setTimeout(() => setCopiedPreview(false), 2000);
                      }}
                    >
                      {copiedPreview ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy</>}
                    </button>
                    <button className="btn btn-secondary btn-sm" onClick={() => setPreviewData(null)}>
                      <X size={14} />
                    </button>
                  </div>
                </div>
                <div className="modal-body">
                  {previewData.loading ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {[1,2,3,4,5].map(i => <div key={i} className="skeleton" style={{ height: '18px', width: `${70 + Math.random()*30}%` }} />)}
                    </div>
                  ) : (
                    <pre style={{
                      fontFamily: 'var(--font-mono)', fontSize: '0.8rem',
                      color: 'var(--text-secondary)', whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word', lineHeight: '1.7', margin: 0,
                    }}>
                      {previewData.content}
                    </pre>
                  )}
                </div>
                {previewData.size && (
                  <div className="modal-footer" style={{ justifyContent: 'flex-start' }}>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                      Showing first 2 KB of {formatBytes(previewData.size)} total
                    </span>
                  </div>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Intelligence Modal */}
        <AnimatePresence>
          {intelData && (
            <motion.div
              className="modal-overlay"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setIntelData(null)}
            >
              <motion.div
                className="modal-box"
                initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.92, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                onClick={e => e.stopPropagation()}
                style={{ width: '500px', maxWidth: '90vw' }}
              >
                <div className="modal-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <Activity size={18} color="var(--accent-purple)" />
                    <h3>Dataset Intelligence: {intelData.name}</h3>
                  </div>
                  <button className="btn btn-secondary btn-sm" onClick={() => setIntelData(null)}>
                    <X size={14} />
                  </button>
                </div>
                
                <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {/* Stats Card */}
                  <div style={{ padding: '1rem', background: 'var(--bg-main)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                    <h4 style={{ fontSize: '0.85rem', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-secondary)' }}>
                      <PieChart size={15} /> Statistics
                    </h4>
                    {intelLoading ? (
                      <div className="skeleton" style={{ height: '60px' }} />
                    ) : intelData.stats ? (
                      <div className="grid grid-2" style={{ gap: '0.75rem' }}>
                        <div><span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Lines:</span> <div style={{ fontWeight: '600', fontSize: '0.9rem' }}>{intelData.stats.line_count?.toLocaleString()}</div></div>
                        <div><span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Words:</span> <div style={{ fontWeight: '600', fontSize: '0.9rem' }}>{intelData.stats.word_count?.toLocaleString()}</div></div>
                        <div><span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Characters:</span> <div style={{ fontWeight: '600', fontSize: '0.9rem' }}>{intelData.stats.char_count?.toLocaleString()}</div></div>
                        <div><span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Est. Tokens:</span> <div style={{ fontWeight: '600', fontSize: '0.9rem', color: 'var(--accent-blue-light)' }}>{intelData.stats.token_count_estimate?.toLocaleString()}</div></div>
                      </div>
                    ) : (
                      <div style={{ fontSize: '0.8rem', color: 'var(--accent-red)' }}>Failed to load stats.</div>
                    )}
                  </div>

                  {/* Validation Card */}
                  <div style={{ padding: '1rem', background: 'var(--bg-main)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                      <h4 style={{ fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-secondary)', margin: 0 }}>
                        <AlertTriangle size={15} /> Data Validation
                      </h4>
                      {!validationData && (
                        <button className="btn btn-secondary btn-sm" onClick={() => handleValidate(intelData.id)} disabled={valLoading}>
                          {valLoading ? 'Validating...' : 'Run Check'}
                        </button>
                      )}
                    </div>
                    
                    {validationData && (
                      <div style={{ fontSize: '0.85rem' }}>
                        {validationData.is_valid ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--accent-green)', fontWeight: '500' }}>
                            <Check size={16} /> Dataset is clean (Printable ASCII only).
                          </div>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--accent-red)', fontWeight: '500' }}>
                              <AlertCircle size={16} /> Found {validationData.invalid_char_count} invalid characters.
                            </div>
                            <div style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>
                              Non-printable ASCII or binary tokens may disrupt training.
                            </div>
                            <button className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start', marginTop: '0.5rem' }} onClick={() => handleClean(intelData.id)} disabled={cleanLoading}>
                              <Wand2 size={14} /> {cleanLoading ? 'Cleaning...' : 'Clean Dataset'}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="grid grid-2" style={{ gridTemplateColumns: '320px 1fr', alignItems: 'start' }}>
          {/* Upload Card */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <h3 style={{ fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <UploadCloud size={17} color="var(--accent-blue-light)" /> Upload Dataset
            </h3>
            <form onSubmit={handleFormSubmit}>
              {/* Drop Zone */}
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                  gap: '0.75rem', padding: '2rem 1rem',
                  border: `2px dashed ${dragging ? 'var(--accent-blue)' : file ? 'var(--accent-green)' : 'var(--border-hover)'}`,
                  borderRadius: 'var(--radius-lg)',
                  background: dragging ? 'var(--accent-blue-dim)' : file ? 'var(--accent-green-dim)' : 'var(--bg-main)',
                  cursor: 'pointer',
                  transition: 'all var(--transition-fast)',
                  marginBottom: '0.875rem',
                }}
              >
                <div style={{
                  width: '48px', height: '48px', borderRadius: '50%',
                  background: file ? 'var(--accent-green-dim)' : 'var(--bg-card)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  border: '1px solid var(--border-subtle)',
                }}>
                  {file
                    ? <File size={22} color="var(--accent-green)" />
                    : <UploadCloud size={22} color="var(--text-tertiary)" />
                  }
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontWeight: '600', fontSize: '0.875rem', color: 'var(--text-primary)', marginBottom: '2px' }}>
                    {file ? file.name : 'Drop file here or click to browse'}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    {file ? formatBytes(file.size) : 'Supports .txt, .csv, .json — up to 50 MB'}
                  </div>
                </div>
                {file && (
                  <button
                    type="button"
                    onClick={e => { e.stopPropagation(); setFile(null); }}
                    style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    <X size={12} /> Remove
                  </button>
                )}
              </div>
              <input
                ref={fileInputRef}
                id="file-upload"
                type="file"
                accept=".txt,.csv,.json"
                style={{ display: 'none' }}
                onChange={e => setFile(e.target.files?.[0] || null)}
              />
              <button type="submit" className="btn btn-primary btn-full" disabled={!file || loading}>
                {loading
                  ? <><div className="spinner" style={{ borderColor: 'rgba(255,255,255,0.3)', borderTopColor: '#fff' }} /> Processing...</>
                  : <><UploadCloud size={15} /> Upload &amp; Catalog</>
                }
              </button>
            </form>

            {/* Stats Summary */}
            <div style={{ padding: '0.875rem', background: 'var(--bg-main)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginBottom: '0.625rem', fontWeight: '600', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                Repository Summary
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Total Datasets</span>
                <span style={{ fontWeight: '700', color: 'var(--accent-blue-light)' }}>{datasets.length}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginTop: '0.375rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Total Size</span>
                <span style={{ fontWeight: '700', color: 'var(--text-primary)' }}>
                  {formatBytes(datasets.reduce((acc, d) => acc + (d.size_bytes || 0), 0))}
                </span>
              </div>
            </div>
          </div>

          {/* Dataset Table */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
            {/* Table Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', gap: '0.75rem', flexWrap: 'wrap' }}>
              <h3 style={{ fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Database size={17} color="var(--accent-purple)" /> Repository
                {!fetching && (
                  <span className="status-badge status-info" style={{ fontSize: '0.65rem' }}>
                    {filtered.length}
                  </span>
                )}
              </h3>
              <div style={{ position: 'relative' }}>
                <Search size={14} color="var(--text-tertiary)" style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                <input
                  type="text" className="form-control"
                  placeholder="Search datasets…"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  style={{ paddingLeft: '2.25rem', paddingTop: '0.45rem', paddingBottom: '0.45rem', width: '220px', fontSize: '0.85rem' }}
                />
                {searchTerm && (
                  <button onClick={() => setSearchTerm('')}
                    style={{ position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)', display: 'flex', padding: '2px' }}>
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            {/* Table Body */}
            <div style={{ flex: 1, overflowY: 'auto' }}>
              {fetching ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                  {[1, 2, 3, 4].map(i => <div key={i} className="skeleton" style={{ height: '54px' }} />)}
                </div>
              ) : filtered.length === 0 ? (
                <div className="empty-state">
                  <FileText size={40} className="empty-state-icon" />
                  <h3>{searchTerm ? 'No matching datasets' : 'No datasets yet'}</h3>
                  <p>{searchTerm ? 'Try a different search term.' : 'Upload your first training corpus to get started.'}</p>
                </div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th onClick={() => handleSort('name')} style={{ cursor: 'pointer', userSelect: 'none' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>Name <SortIcon field="name" /></div>
                      </th>
                      <th>Format</th>
                      <th onClick={() => handleSort('size_bytes')} style={{ cursor: 'pointer', userSelect: 'none' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>Size <SortIcon field="size_bytes" /></div>
                      </th>
                      <th onClick={() => handleSort('created_at')} style={{ cursor: 'pointer', userSelect: 'none' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>Added <SortIcon field="created_at" /></div>
                      </th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    <AnimatePresence>
                      {filtered.map(d => (
                        <motion.tr
                          key={d.id}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2 }}
                          style={{ position: 'relative' }}
                        >
                          {/* Name / Rename */}
                          <td>
                            {renamingId === d.id ? (
                              <div style={{ display: 'flex', gap: '0.375rem', alignItems: 'center' }}>
                                <input
                                  autoFocus
                                  type="text" className="form-control"
                                  value={renameValue}
                                  onChange={e => setRenameValue(e.target.value)}
                                  onKeyDown={e => { if (e.key === 'Enter') commitRename(d.id); if (e.key === 'Escape') cancelRename(); }}
                                  style={{ padding: '0.3rem 0.6rem', fontSize: '0.85rem', width: '180px' }}
                                />
                                <button className="btn btn-success btn-sm" style={{ width: 'auto', padding: '0.3rem 0.5rem' }} onClick={() => commitRename(d.id)}>
                                  <Check size={13} />
                                </button>
                                <button className="btn btn-secondary btn-sm" style={{ width: 'auto', padding: '0.3rem 0.5rem' }} onClick={cancelRename}>
                                  <X size={13} />
                                </button>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                                <div style={{ padding: '0.35rem', background: 'var(--bg-main)', borderRadius: '6px' }}>
                                  <FileText size={15} color="var(--accent-blue-light)" />
                                </div>
                                <span style={{ fontWeight: '500', fontSize: '0.875rem' }}>{d.name}</span>
                              </div>
                            )}
                          </td>
                          <td>
                            <span className="status-badge" style={{ background: 'var(--bg-main)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                              {d.format || 'txt'}
                            </span>
                          </td>
                          <td style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                            {formatBytes(d.size_bytes)}
                          </td>
                          <td style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                            {formatDate(d.created_at)}
                          </td>
                          <td>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.375rem' }}>
                              <button
                                className="btn btn-ghost btn-sm"
                                style={{ width: 'auto', padding: '0.35rem 0.625rem' }}
                                onClick={() => handlePreview(d.id, d.name)}
                                title="Preview"
                              >
                                <Eye size={14} />
                              </button>
                              <button
                                className="btn btn-ghost btn-sm"
                                style={{ width: 'auto', padding: '0.35rem 0.625rem', color: 'var(--accent-purple)' }}
                                onClick={() => handleIntel(d.id, d.name)}
                                title="Intelligence"
                              >
                                <Activity size={14} />
                              </button>
                              <button
                                className="btn btn-ghost btn-sm"
                                style={{ width: 'auto', padding: '0.35rem 0.625rem' }}
                                onClick={() => startRename(d)}
                                title="Rename"
                              >
                                <Edit2 size={14} />
                              </button>
                              <button
                                className="btn btn-danger btn-sm"
                                style={{ width: 'auto', padding: '0.35rem 0.625rem' }}
                                onClick={() => handleDelete(d.id, d.name)}
                                title="Delete"
                              >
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
      </div>
    </>
  );
};

export default Datasets;
