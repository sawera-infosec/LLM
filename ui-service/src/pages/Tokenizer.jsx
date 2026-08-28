import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Type, Binary, Hash, BarChart2, Copy, Check, RefreshCw, BookOpen } from 'lucide-react';
import api from '../api/axios';
import ToastContainer from '../components/ToastContainer';
import { useToast } from '../hooks/useToast';

const TABS = [
  { id: 'encode',  label: 'Encoder',   icon: Type },
  { id: 'decode',  label: 'Decoder',   icon: Binary },
  { id: 'vocab',   label: 'Vocabulary', icon: BookOpen },
];

const Tokenizer = () => {
  const [activeTab, setActiveTab]   = useState('encode');
  const [encodeText, setEncodeText] = useState('');
  const [encodeResult, setEncodeResult] = useState(null);
  const [decodeTokens, setDecodeTokens] = useState('');
  const [decodedText, setDecodedText]   = useState('');
  const [loading, setLoading]       = useState(false);
  const [copied, setCopied]         = useState(false);
  const [copiedDecode, setCopiedDecode] = useState(false);

  const { toasts, toast, removeToast } = useToast();

  // ── Encode ──────────────────────────────────────────
  const handleEncode = async () => {
    if (!encodeText.trim()) return;
    setLoading(true);
    try {
      const res = await api.post('/ai/tokenize', { text: encodeText });
      setEncodeResult(res.data);
      setDecodeTokens(res.data.tokens.join(', '));
      toast.success('Encoded', `${res.data.token_count} tokens generated.`);
    } catch (err) {
      toast.error('Encode Failed', 'Ensure the AI service is running.');
    } finally {
      setLoading(false);
    }
  };

  // ── Decode ──────────────────────────────────────────
  const handleDecode = async () => {
    if (!decodeTokens.trim()) return;
    const parsed = decodeTokens.split(',').map(t => parseInt(t.trim())).filter(t => !isNaN(t));
    if (parsed.length === 0) {
      toast.error('Invalid Format', 'Use comma-separated integers, e.g. 104, 101, 108');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/ai/detokenize', { tokens: parsed });
      setDecodedText(res.data.text);
      toast.success('Decoded', `${parsed.length} tokens → text.`);
    } catch {
      toast.error('Decode Failed', 'Ensure the AI service is running.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyTokens = () => {
    navigator.clipboard.writeText(encodeResult?.tokens?.join(', ') || '');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyDecoded = () => {
    navigator.clipboard.writeText(decodedText);
    setCopiedDecode(true);
    setTimeout(() => setCopiedDecode(false), 2000);
  };

  const handleClear = () => {
    setEncodeText('');
    setEncodeResult(null);
    setDecodeTokens('');
    setDecodedText('');
  };

  // ── Vocabulary stats (derived from encode result) ──
  const vocabData = encodeResult
    ? (() => {
        const freq = {};
        encodeResult.tokens.forEach(t => { freq[t] = (freq[t] || 0) + 1; });
        return Object.entries(freq)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 30)
          .map(([id, count]) => ({ id: parseInt(id), count }));
      })()
    : [];

  return (
    <>
      <ToastContainer toasts={toasts} removeToast={removeToast} />
      <div className="content-wrapper">
        {/* Header */}
        <div className="page-header">
          <div className="page-header-left">
            <h1>Tokenization Center</h1>
            <p>Inspect text encoding, token streams, and vocabulary metrics.</p>
          </div>
          <div className="page-header-actions">
            <button className="btn btn-secondary btn-sm" onClick={handleClear}>
              <RefreshCw size={13} /> Clear All
            </button>
          </div>
        </div>

        {/* Stats Banner (only when encoded) */}
        <AnimatePresence>
          {encodeResult && (
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="card"
              style={{
                marginBottom: '1.5rem',
                background: 'linear-gradient(135deg, var(--accent-blue-dim), var(--accent-purple-dim))',
                border: '1px solid rgba(99,102,241,0.2)',
                display: 'flex', justifyContent: 'space-around',
                flexWrap: 'wrap', gap: '1rem',
              }}
            >
              {[
                { icon: Type,     label: 'Characters',    value: encodeResult.char_count,    color: 'var(--accent-blue-light)' },
                { icon: Binary,   label: 'Tokens',        value: encodeResult.token_count,   color: 'var(--accent-purple)' },
                { icon: Hash,     label: 'Unique Tokens', value: encodeResult.unique_tokens,  color: 'var(--accent-cyan)' },
                { icon: BarChart2,label: 'Coverage',      value: `${encodeResult.coverage_percent}%`,
                  color: encodeResult.coverage_percent >= 100 ? 'var(--accent-green)' : 'var(--accent-amber)' },
              ].map(stat => {
                const Icon = stat.icon;
                return (
                  <div key={stat.label} style={{ textAlign: 'center', minWidth: '100px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.375rem', color: 'var(--text-secondary)', fontSize: '0.75rem', marginBottom: '0.375rem' }}>
                      <Icon size={13} /> {stat.label}
                    </div>
                    <div style={{ fontSize: '1.625rem', fontWeight: '800', color: stat.color, letterSpacing: '-0.04em' }}>
                      {stat.value}
                    </div>
                  </div>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Tabs */}
        <div className="tabs">
          {TABS.map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                className={`tab-btn${activeTab === tab.id ? ' active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon size={14} /> {tab.label}
              </button>
            );
          })}
        </div>

        {/* ── ENCODE TAB ─────────────────────────────── */}
        <AnimatePresence mode="wait">
          {activeTab === 'encode' && (
            <motion.div
              key="encode"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="grid grid-2"
              style={{ gap: '1.25rem' }}
            >
              {/* Input */}
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <h3 style={{ fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Type size={17} color="var(--accent-blue-light)" /> Text Input
                </h3>
                <textarea
                  className="form-control"
                  rows={8}
                  placeholder="Enter raw text to encode into character-level tokens…"
                  value={encodeText}
                  onChange={e => setEncodeText(e.target.value)}
                  style={{ fontFamily: 'var(--font-mono)', fontSize: '0.875rem', resize: 'vertical' }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    {encodeText.length} characters
                  </span>
                  <button
                    className="btn btn-primary"
                    onClick={handleEncode}
                    disabled={loading || !encodeText.trim()}
                    style={{ width: 'auto' }}
                  >
                    {loading ? <><div className="spinner" style={{ borderColor: 'rgba(255,255,255,0.3)', borderTopColor: '#fff' }} /> Encoding…</> : <><Type size={14} /> Encode</>}
                  </button>
                </div>
              </div>

              {/* Token Output */}
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Binary size={17} color="var(--accent-purple)" /> Token Stream
                  </h3>
                  {encodeResult && (
                    <button className="btn btn-secondary btn-sm" onClick={handleCopyTokens} style={{ width: 'auto' }}>
                      {copied ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy</>}
                    </button>
                  )}
                </div>
                <div style={{
                  flex: 1,
                  display: 'flex', flexWrap: 'wrap', gap: '5px', alignContent: 'flex-start',
                  padding: '0.875rem', background: 'var(--bg-main)',
                  borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)',
                  minHeight: '180px', maxHeight: '280px', overflowY: 'auto',
                }}>
                  {!encodeResult ? (
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', padding: '0.25rem' }}>
                      Awaiting encode…
                    </span>
                  ) : (
                    encodeResult.tokens.map((t, i) => (
                      <span key={i} className="token-pill" title={`Token ID: ${t} (position ${i})`}>
                        {t}
                      </span>
                    ))
                  )}
                </div>
                {encodeResult && (
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
                    Raw: [{encodeResult.tokens.slice(0, 12).join(', ')}{encodeResult.tokens.length > 12 ? ', …' : ''}]
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* ── DECODE TAB ───────────────────────────── */}
          {activeTab === 'decode' && (
            <motion.div
              key="decode"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="grid grid-2"
              style={{ gap: '1.25rem' }}
            >
              {/* Token Input */}
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <h3 style={{ fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Binary size={17} color="var(--accent-green)" /> Token Input
                </h3>
                <textarea
                  className="form-control"
                  rows={8}
                  placeholder="Enter comma-separated token IDs…&#10;Example: 104, 101, 108, 108, 111"
                  value={decodeTokens}
                  onChange={e => setDecodeTokens(e.target.value)}
                  style={{ fontFamily: 'var(--font-mono)', fontSize: '0.875rem', resize: 'vertical' }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    {decodeTokens.split(',').filter(t => !isNaN(parseInt(t.trim()))).length} tokens
                  </span>
                  <button
                    className="btn btn-success"
                    onClick={handleDecode}
                    disabled={loading || !decodeTokens.trim()}
                    style={{ width: 'auto', background: 'var(--accent-green-dim)', color: 'var(--accent-green)', border: '1px solid rgba(16,185,129,0.3)' }}
                  >
                    {loading ? <><div className="spinner" /> Decoding…</> : <><Binary size={14} /> Decode</>}
                  </button>
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', padding: '0.625rem', background: 'var(--bg-main)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                  💡 Tip: Use the Encoder tab first — token IDs are auto-filled here.
                </div>
              </div>

              {/* Decoded Output */}
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Type size={17} color="var(--accent-cyan)" /> Decoded Text
                  </h3>
                  {decodedText && (
                    <button className="btn btn-secondary btn-sm" onClick={handleCopyDecoded} style={{ width: 'auto' }}>
                      {copiedDecode ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy</>}
                    </button>
                  )}
                </div>
                <div style={{
                  flex: 1,
                  background: 'var(--bg-main)', padding: '1rem',
                  borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)',
                  fontFamily: 'var(--font-mono)', fontSize: '0.875rem',
                  whiteSpace: 'pre-wrap', wordBreak: 'break-word',
                  minHeight: '180px', lineHeight: '1.7',
                  color: decodedText ? 'var(--text-primary)' : 'var(--text-tertiary)',
                }}>
                  {decodedText || 'Awaiting decode…'}
                </div>
                {decodedText && (
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    Output: {decodedText.length} characters
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* ── VOCABULARY TAB ────────────────────────── */}
          {activeTab === 'vocab' && (
            <motion.div
              key="vocab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="grid"
              style={{ gap: '1.25rem', gridTemplateColumns: '1fr' }}
            >
              {/* Overall Vocab Stats */}
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <h3 style={{ fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Hash size={17} color="var(--accent-cyan)" /> Global Character Vocabulary
                </h3>
                <div className="grid grid-2" style={{ gap: '1rem' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Vocabulary Size</div>
                    <div style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--accent-blue-light)' }}>100</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Printable ASCII Characters</div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Token Strategy</div>
                    <div style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--accent-purple)' }}>Char-Level</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>1 Char = 1 Token</div>
                  </div>
                </div>
              </div>

              {/* Complete Vocabulary View */}
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <h3 style={{ fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <BookOpen size={17} color="var(--accent-green)" /> Token Index (0 - 99)
                </h3>
                <div style={{ 
                  display: 'grid', 
                  gridTemplateColumns: 'repeat(auto-fill, minmax(60px, 1fr))', 
                  gap: '0.5rem', 
                  maxHeight: '300px', 
                  overflowY: 'auto',
                  padding: '0.5rem',
                  background: 'var(--bg-main)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-subtle)'
                }}>
                  {Array.from({ length: 100 }, (_, i) => {
                    // Python string.printable exact order
                    const printable = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~ \t\n\r\x0b\x0c";
                    const char = printable[i];
                    let displayChar = char;
                    if (char === ' ') displayChar = 'SPC';
                    else if (char === '\t') displayChar = '\\t';
                    else if (char === '\n') displayChar = '\\n';
                    else if (char === '\r') displayChar = '\\r';
                    else if (char === '\x0b') displayChar = '\\v';
                    else if (char === '\x0c') displayChar = '\\f';
                    
                    return (
                      <div key={i} style={{ 
                        display: 'flex', flexDirection: 'column', alignItems: 'center', 
                        padding: '0.375rem', 
                        background: 'var(--bg-card)', 
                        border: '1px solid var(--border-hover)',
                        borderRadius: 'var(--radius-sm)'
                      }}>
                        <span style={{ fontSize: '0.65rem', color: 'var(--text-tertiary)' }}>{i}</span>
                        <span style={{ fontSize: '0.9rem', fontFamily: 'var(--font-mono)', fontWeight: '600', color: 'var(--text-primary)' }}>
                          {displayChar}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Frequency Stats (if encoded text exists) */}
              {encodeResult && vocabData.length > 0 && (
                <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <h3 style={{ fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <BarChart2 size={17} color="var(--accent-purple)" /> Current Input Token Frequency
                  </h3>
                  <div style={{ overflowY: 'auto', maxHeight: '340px' }}>
                    {vocabData.map((v, i) => {
                      const maxCount = vocabData[0]?.count || 1;
                      const pct = (v.count / maxCount * 100).toFixed(0);
                      
                      const printable = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~ \t\n\r\x0b\x0c";
                      let displayChar = printable[v.id] || `chr(${v.id})`;
                      if (displayChar === ' ') displayChar = 'SPC';
                      else if (displayChar === '\t') displayChar = '\\t';
                      else if (displayChar === '\n') displayChar = '\\n';
                      else if (displayChar === '\r') displayChar = '\\r';
                      
                      return (
                        <div key={v.id} style={{ marginBottom: '0.625rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '3px' }}>
                            <div style={{ display: 'flex', gap: '0.75rem' }}>
                              <span style={{ color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)', width: '28px' }}>#{i + 1}</span>
                              <span className="token-pill">{v.id}</span>
                              <span style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                                '{displayChar}'
                              </span>
                            </div>
                            <span style={{ color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>{v.count}×</span>
                          </div>
                          <div className="progress-bar" style={{ height: '4px' }}>
                            <div
                              className="progress-fill"
                              style={{ width: `${pct}%`, background: i < 5 ? 'var(--accent-blue)' : i < 15 ? 'var(--accent-purple)' : 'var(--border-hover)' }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
};

export default Tokenizer;
