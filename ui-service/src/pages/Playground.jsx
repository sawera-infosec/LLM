import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Send, Cpu, Settings, Copy, Check, Terminal, Sliders,
  Bookmark, BookmarkCheck, Download, Trash2, RefreshCw,
  ChevronDown, ChevronUp, AlertCircle, History, Plus,
  Zap
} from 'lucide-react';
import api from '../api/axios';
import ToastContainer from '../components/ToastContainer';
import { useToast } from '../hooks/useToast';

const SAVED_PROMPTS_KEY = 'llm-studio-saved-prompts';
const AI_PREFS_KEY = 'llm-studio-ai-prefs';

const TypewriterMessage = ({ content, isError }) => {
  const [displayed, setDisplayed] = useState('');
  
  useEffect(() => {
    if (isError) {
      setDisplayed(content);
      return;
    }
    let i = 0;
    setDisplayed('');
    const timer = setInterval(() => {
      setDisplayed(content.substring(0, i + 1));
      i++;
      if (i >= content.length) clearInterval(timer);
    }, 20);
    return () => clearInterval(timer);
  }, [content, isError]);

  return (
    <>
      {displayed}
      {displayed.length < content.length && (
        <motion.span
          animate={{ opacity: [1, 0] }}
          transition={{ repeat: Infinity, duration: 0.6 }}
          style={{ display: 'inline-block', width: '6px', height: '14px', background: 'var(--accent-purple)', marginLeft: '2px', verticalAlign: 'middle' }}
        />
      )}
    </>
  );
};

const Playground = () => {
  const [prompt, setPrompt]   = useState('');
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [models, setModels]   = useState([]);
  const [selectedModel, setSelectedModel] = useState('');
  const [showSettings, setShowSettings]   = useState(true);
  const [showHistory, setShowHistory]     = useState(false);

  const aiPrefs = (() => {
    try { return JSON.parse(localStorage.getItem(AI_PREFS_KEY) || '{}'); }
    catch { return {}; }
  })();

  const [maxLength,  setMaxLength]  = useState(aiPrefs.maxTokens ?? 200);
  const [temperature, setTemperature] = useState(aiPrefs.temperature ?? 1.0);
  const [topK,       setTopK]       = useState(50);
  const [topP,       setTopP]       = useState(0.9);
  const [repPenalty, setRepPenalty] = useState(1.0);

  const [savedPrompts, setSavedPrompts] = useState(() => {
    try { return JSON.parse(localStorage.getItem(SAVED_PROMPTS_KEY) || '[]'); } catch { return []; }
  });

  const [copiedIdx, setCopiedIdx] = useState(null);

  const responseEndRef = useRef(null);
  const textareaRef    = useRef(null);
  const { toasts, toast, removeToast } = useToast();

  useEffect(() => {
    api.get('/ai/models')
      .then(res => {
        setModels(res.data || []);
        if (res.data?.length > 0) setSelectedModel(res.data[0].job_id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (responseEndRef.current) {
      responseEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [history, loading]);

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    if (!selectedModel) { toast.error('No Model Selected', 'Create or import a model first.'); return; }

    const userMsg = { role: 'user', content: prompt.trim(), ts: Date.now() };
    setHistory(prev => [...prev, userMsg]);
    setPrompt('');
    setLoading(true);

    try {
      const res = await api.post('/ai/generate', {
        job_id: selectedModel,
        prompt: userMsg.content,
        length: maxLength,
        temperature,
        top_k: topK > 0 ? topK : null,
        top_p: topP < 1.0 ? topP : null,
        repetition_penalty: repPenalty,
      });
      const aiMsg = { role: 'assistant', content: res.data.result, ts: Date.now() };
      setHistory(prev => [...prev, aiMsg]);
    } catch (err) {
      const errMsg = { role: 'assistant', content: `⚠ ${err.response?.data?.detail || 'Generation failed. Check that the model is loaded.'}`, ts: Date.now(), isError: true };
      setHistory(prev => [...prev, errMsg]);
      toast.error('Generation Failed', err.response?.data?.detail || 'Model may not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (text, idx) => {
    navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
    toast.success('Copied!', 'Response copied to clipboard.');
  };

  const handleExport = () => {
    const content = history.map(m => `[${m.role.toUpperCase()}]\n${m.content}`).join('\n\n---\n\n');
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'llm-conversation.txt'; a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported', 'Conversation saved to file.');
  };

  const handleSavePrompt = () => {
    if (!prompt.trim()) return;
    const updated = [...savedPrompts, { text: prompt.trim(), id: Date.now() }];
    setSavedPrompts(updated);
    localStorage.setItem(SAVED_PROMPTS_KEY, JSON.stringify(updated));
    toast.success('Prompt Saved', 'Added to your saved prompts.');
  };

  const handleDeleteSaved = (id) => {
    const updated = savedPrompts.filter(p => p.id !== id);
    setSavedPrompts(updated);
    localStorage.setItem(SAVED_PROMPTS_KEY, JSON.stringify(updated));
  };

  const handleClearHistory = () => {
    setHistory([]);
    toast.info('Cleared', 'Conversation history cleared.');
  };

  const ParamControl = ({ label, value, min, max, step, setter, format }) => (
    <div style={{ marginBottom: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.375rem' }}>
        <label style={{ fontSize: '0.78rem', fontWeight: '500', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</label>
        <span style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--accent-green)' }}>{format ? format(value) : value}</span>
      </div>
      <input
        type="range" className="form-control"
        min={min} max={max} step={step} value={value}
        onChange={e => setter(String(step).includes('.') ? parseFloat(e.target.value) : parseInt(e.target.value))}
      />
    </div>
  );

  const noModels = models.length === 0;

  return (
    <>
      <ToastContainer toasts={toasts} removeToast={removeToast} />
      <div className="content-wrapper" style={{ display: 'flex', flexDirection: 'column', height: '100%', paddingBottom: 0 }}>
        {/* Header */}
        <div className="page-header" style={{ marginBottom: '1.25rem' }}>
          <div className="page-header-left">
            <h1>Generation Playground</h1>
            <p>Test your fine-tuned models interactively with advanced decoding controls.</p>
          </div>
          <div className="page-header-actions">
            {history.length > 0 && (
              <>
                <button className="btn btn-secondary btn-sm" onClick={handleExport}>
                  <Download size={14} /> Export
                </button>
                <button className="btn btn-secondary btn-sm" onClick={handleClearHistory}>
                  <Trash2 size={14} /> Clear
                </button>
              </>
            )}
            {/* Model Selector */}
            <div style={{ position: 'relative' }}>
              <Zap size={14} color="var(--text-tertiary)" style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
              <select
                className="form-control"
                value={selectedModel}
                onChange={e => setSelectedModel(e.target.value)}
                style={{ paddingLeft: '2.25rem', paddingTop: '0.45rem', paddingBottom: '0.45rem', fontSize: '0.85rem', minWidth: '200px' }}
              >
                {noModels
                  ? <option value="">No models available</option>
                  : models.map(m => <option key={m.job_id} value={m.job_id}>{m.name}</option>)
                }
              </select>
            </div>
          </div>
        </div>

        {/* No models warning */}
        <AnimatePresence>
          {noModels && (
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.75rem',
                padding: '0.875rem 1.25rem', marginBottom: '1.25rem',
                background: 'var(--accent-amber-dim)', border: '1px solid rgba(245,158,11,0.3)',
                borderRadius: 'var(--radius-md)', fontSize: '0.875rem', color: 'var(--accent-amber)',
              }}>
              <AlertCircle size={18} />
              <div>
                <strong>No models found.</strong> Go to{' '}
                <a href="/training" style={{ color: 'var(--accent-amber)', textDecoration: 'underline', fontWeight: '600' }}>Training Studio</a>{' '}
                to train or import a model first.
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div style={{ display: 'flex', gap: '1.25rem', flex: 1, minHeight: 0, paddingBottom: '2.5rem' }}>
          {/* ── Left: Chat + Input ─────────────────────── */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, gap: '0' }}>
            {/* Chat Area */}
            <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden', minHeight: 0 }}>
              <div style={{ flex: 1, overflowY: 'auto', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {history.length === 0 ? (
                  <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--text-tertiary)', gap: '1rem', opacity: 0.6, textAlign: 'center' }}>
                    <Terminal size={48} style={{ opacity: 0.3 }} />
                    <div>
                      <div style={{ fontWeight: '600', marginBottom: '4px' }}>Inference Playground</div>
                      <div style={{ fontSize: '0.875rem' }}>
                        {noModels ? 'Train a model to begin generating text.' : 'Enter a prompt below and press Generate.'}
                      </div>
                    </div>
                    {savedPrompts.length > 0 && (
                      <div style={{ marginTop: '0.5rem', fontSize: '0.8rem' }}>
                        💡 You have {savedPrompts.length} saved prompt{savedPrompts.length > 1 ? 's' : ''} — click <strong>Prompts</strong> above.
                      </div>
                    )}
                  </div>
                ) : (
                  history.map((msg, idx) => (
                    <motion.div
                      key={idx}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25 }}
                      style={{ display: 'flex', gap: '0.875rem', flexDirection: msg.role === 'user' ? 'row-reverse' : 'row', alignItems: 'flex-start' }}
                    >
                      {/* Avatar */}
                      <div style={{
                        width: '32px', height: '32px', borderRadius: 'var(--radius-md)',
                        background: msg.role === 'user' ? 'var(--accent-blue-dim)' : 'var(--accent-purple-dim)',
                        border: `1px solid ${msg.role === 'user' ? 'rgba(99,102,241,0.2)' : 'rgba(168,85,247,0.2)'}`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                      }}>
                        {msg.role === 'user'
                          ? <Terminal size={16} color="var(--accent-blue-light)" />
                          : <Cpu size={16} color="var(--accent-purple)" />
                        }
                      </div>
                      {/* Bubble */}
                      <div style={{
                        flex: 1, maxWidth: '85%',
                        background: msg.role === 'user' ? 'var(--accent-blue-dim)' : 'var(--bg-card)',
                        border: `1px solid ${msg.role === 'user' ? 'rgba(99,102,241,0.2)' : 'var(--border-subtle)'}`,
                        borderRadius: 'var(--radius-lg)',
                        borderTopRightRadius: msg.role === 'user' ? '4px' : undefined,
                        borderTopLeftRadius: msg.role === 'assistant' ? '4px' : undefined,
                        padding: '0.875rem 1rem',
                        position: 'relative',
                        color: msg.isError ? 'var(--accent-red)' : 'var(--text-primary)',
                        lineHeight: '1.7', fontSize: '0.9rem', wordBreak: 'break-word',
                      }}>
                        {msg.role === 'assistant' ? <TypewriterMessage content={msg.content} isError={msg.isError} /> : msg.content}
                        {msg.role === 'assistant' && (
                          <button
                            onClick={() => handleCopy(msg.content, idx)}
                            style={{ position: 'absolute', top: '0.5rem', right: '0.5rem', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)', padding: '3px', borderRadius: '4px', display: 'flex' }}
                            title="Copy response"
                          >
                            {copiedIdx === idx ? <Check size={13} color="var(--accent-green)" /> : <Copy size={13} />}
                          </button>
                        )}
                      </div>
                    </motion.div>
                  ))
                )}
                {loading && (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ display: 'flex', gap: '0.875rem', alignItems: 'flex-start' }}>
                    <div style={{ width: '32px', height: '32px', borderRadius: 'var(--radius-md)', background: 'var(--accent-purple-dim)', border: '1px solid rgba(168,85,247,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Cpu size={16} color="var(--accent-purple)" />
                    </div>
                    <div style={{ padding: '0.875rem 1.25rem', background: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', borderTopLeftRadius: '4px', border: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <div className="spinner" style={{ borderColor: 'rgba(168,85,247,0.3)', borderTopColor: 'var(--accent-purple)', width: '16px', height: '16px' }} />
                      <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>Generating…</span>
                    </div>
                  </motion.div>
                )}
                <div ref={responseEndRef} />
              </div>

              {/* Input Bar */}
              <div style={{ borderTop: '1px solid var(--border-subtle)', padding: '1rem', background: 'var(--bg-secondary)' }}>
                {/* Saved Prompts Row */}
                {savedPrompts.length > 0 && (
                  <div style={{ marginBottom: '0.625rem', display: 'flex', gap: '0.375rem', overflowX: 'auto', paddingBottom: '4px' }}>
                    {savedPrompts.map(sp => (
                      <div key={sp.id} style={{ display: 'flex', gap: '2px', flexShrink: 0 }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ width: 'auto', maxWidth: '180px', fontSize: '0.72rem', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', display: 'block' }}
                          onClick={() => setPrompt(sp.text)}
                          title={sp.text}
                        >
                          {sp.text.substring(0, 30)}{sp.text.length > 30 ? '…' : ''}
                        </button>
                        <button
                          onClick={() => handleDeleteSaved(sp.id)}
                          style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0 3px', fontSize: '0.7rem' }}
                          title="Remove saved prompt"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ position: 'relative' }}>
                  <textarea
                    ref={textareaRef}
                    value={prompt}
                    onChange={e => setPrompt(e.target.value)}
                    placeholder={noModels ? 'Train a model first to use generation…' : 'Enter your prompt… (Shift+Enter for new line, Enter to generate)'}
                    disabled={loading || noModels}
                    rows={3}
                    style={{
                      width: '100%', background: 'var(--bg-main)',
                      border: '1px solid var(--border-hover)', borderRadius: 'var(--radius-md)',
                      padding: '0.875rem', paddingRight: '5.5rem',
                      color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', fontSize: '0.9rem',
                      resize: 'none', outline: 'none', lineHeight: '1.6',
                    }}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleGenerate();
                      }
                    }}
                    onFocus={e => e.target.style.borderColor = 'var(--accent-blue)'}
                    onBlur={e => e.target.style.borderColor = 'var(--border-hover)'}
                  />
                  <div style={{ position: 'absolute', right: '0.625rem', bottom: '0.625rem', display: 'flex', gap: '0.375rem' }}>
                    <button
                      onClick={handleSavePrompt}
                      disabled={!prompt.trim()}
                      title="Save prompt"
                      style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '0.4rem', cursor: prompt.trim() ? 'pointer' : 'not-allowed', color: 'var(--text-tertiary)', display: 'flex', opacity: prompt.trim() ? 1 : 0.4 }}
                    >
                      <Bookmark size={15} />
                    </button>
                    <button
                      onClick={handleGenerate}
                      disabled={loading || !prompt.trim() || noModels}
                      style={{
                        background: prompt.trim() && !noModels ? 'var(--gradient-primary)' : 'var(--bg-card)',
                        border: 'none', borderRadius: 'var(--radius-sm)',
                        padding: '0.4rem 0.75rem', cursor: 'pointer',
                        color: prompt.trim() && !noModels ? '#fff' : 'var(--text-tertiary)',
                        display: 'flex', alignItems: 'center', gap: '4px',
                        fontSize: '0.8rem', fontWeight: '600',
                        transition: 'all var(--transition-fast)',
                      }}
                    >
                      <Send size={15} /> Send
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: '0.375rem' }}>
                  Press Enter to generate · Shift+Enter for new line · {prompt.length} chars
                </div>
              </div>
            </div>
          </div>

          {/* ── Right: Controls ────────────────────────── */}
          <div style={{ width: '260px', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {/* Generation Settings */}
            <div className="card">
              <button
                onClick={() => setShowSettings(v => !v)}
                style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'none', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', padding: 0, marginBottom: showSettings ? '1.25rem' : 0 }}
              >
                <span style={{ fontSize: '0.9rem', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Sliders size={16} color="var(--accent-green)" /> Parameters
                </span>
                {showSettings ? <ChevronUp size={15} color="var(--text-tertiary)" /> : <ChevronDown size={15} color="var(--text-tertiary)" />}
              </button>
              <AnimatePresence>
                {showSettings && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
                    <ParamControl label="Max Tokens"   value={maxLength}    min={10}  max={500} step={10}  setter={setMaxLength}   format={v => `${v} tok`} />
                    <ParamControl label="Temperature"  value={temperature}  min={0.1} max={2.0} step={0.1} setter={setTemperature} format={v => v.toFixed(1)} />
                    <ParamControl label="Top K"        value={topK}         min={0}   max={100} step={1}   setter={setTopK}        format={v => v === 0 ? 'off' : v} />
                    <ParamControl label="Top P"        value={topP}         min={0.1} max={1.0} step={0.05} setter={setTopP}        format={v => v.toFixed(2)} />
                    <ParamControl label="Rep. Penalty" value={repPenalty}   min={1.0} max={2.0} step={0.05} setter={setRepPenalty}  format={v => v.toFixed(2)} />
                    <button
                      className="btn btn-secondary btn-sm btn-full"
                      onClick={() => { setMaxLength(200); setTemperature(1.0); setTopK(50); setTopP(0.9); setRepPenalty(1.0); }}
                    >
                      <RefreshCw size={12} /> Reset Defaults
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Saved Prompts Panel */}
            {savedPrompts.length > 0 && (
              <div className="card">
                <button
                  onClick={() => setShowHistory(v => !v)}
                  style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'none', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', padding: 0, marginBottom: showHistory ? '0.875rem' : 0 }}
                >
                  <span style={{ fontSize: '0.9rem', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Bookmark size={16} color="var(--accent-amber)" /> Saved Prompts
                    <span className="status-badge status-pending" style={{ fontSize: '0.65rem' }}>{savedPrompts.length}</span>
                  </span>
                  {showHistory ? <ChevronUp size={15} color="var(--text-tertiary)" /> : <ChevronDown size={15} color="var(--text-tertiary)" />}
                </button>
                <AnimatePresence>
                  {showHistory && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
                        {savedPrompts.map(sp => (
                          <div key={sp.id} style={{ display: 'flex', gap: '0.375rem', alignItems: 'center' }}>
                            <button
                              className="btn btn-ghost btn-sm"
                              style={{ flex: 1, textAlign: 'left', justifyContent: 'flex-start', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', fontSize: '0.78rem' }}
                              onClick={() => { setPrompt(sp.text); textareaRef.current?.focus(); }}
                              title={sp.text}
                            >
                              {sp.text}
                            </button>
                            <button onClick={() => handleDeleteSaved(sp.id)}
                              style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '2px', flexShrink: 0, display: 'flex' }}>
                              <Trash2 size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* History Stats */}
            {history.length > 0 && (
              <div className="card" style={{ padding: '1rem' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '0.625rem', display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                  <History size={13} /> Session Stats
                </div>
                {[
                  { label: 'Exchanges', value: Math.floor(history.filter(m => m.role === 'user').length) },
                  { label: 'Chars Generated', value: history.filter(m => m.role === 'assistant').reduce((s, m) => s + m.content.length, 0).toLocaleString() },
                  { label: 'Avg Response', value: `${Math.round(history.filter(m => m.role === 'assistant').reduce((s, m) => s + m.content.length, 0) / Math.max(1, history.filter(m => m.role === 'assistant').length))} chars` },
                ].map(s => (
                  <div key={s.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.375rem' }}>
                    <span style={{ color: 'var(--text-tertiary)' }}>{s.label}</span>
                    <span style={{ fontWeight: '600', color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>{s.value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default Playground;
