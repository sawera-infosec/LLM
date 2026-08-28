import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Terminal, Maximize2, Minimize2, X, Search,
  Trash2, Copy, Check, AlertCircle, Activity
} from 'lucide-react';
import api from '../api/axios';

const TerminalPanel = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [logs, setLogs] = useState('');
  const [status, setStatus] = useState('idle');
  const [activeJobId, setActiveJobId] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [copied, setCopied] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);

  const endRef = useRef(null);
  const logsRef = useRef(null);
  const pollInterval = useRef(null);
  const jobCheckInterval = useRef(null);

  // ── Active job detection ─────────────────────────────
  const checkActiveJob = useCallback(async () => {
    try {
      const res = await api.get('/ai/train/active');
      if (res.data.active_job_id) {
        if (activeJobId !== res.data.active_job_id) {
          setActiveJobId(res.data.active_job_id);
          setIsOpen(true);
          setStatus('running');
        }
      } else if (activeJobId) {
        setActiveJobId(null);
        setStatus('idle');
      }
    } catch {
      // Silently fail — service might be down
    }
  }, [activeJobId]);

  useEffect(() => {
    checkActiveJob();
    jobCheckInterval.current = setInterval(checkActiveJob, 5000);
    return () => clearInterval(jobCheckInterval.current);
  }, []);

  // ── Log polling ──────────────────────────────────────
  useEffect(() => {
    clearInterval(pollInterval.current);

    if (activeJobId && isOpen) {
      pollInterval.current = setInterval(async () => {
        try {
          const res = await api.get(`/ai/train/status/${activeJobId}`);
          setLogs(res.data.logs || '');
          setStatus(res.data.status || 'idle');
          if (res.data.status === 'completed' || res.data.status === 'failed') {
            clearInterval(pollInterval.current);
            setActiveJobId(null);
          }
        } catch {
          clearInterval(pollInterval.current);
        }
      }, 2000);
    }

    return () => clearInterval(pollInterval.current);
  }, [activeJobId, isOpen]);

  // ── Auto-scroll ──────────────────────────────────────
  useEffect(() => {
    if (autoScroll && endRef.current) {
      endRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, isOpen, isMaximized, autoScroll]);

  // Detect manual scroll → disable auto-scroll
  const handleScroll = () => {
    if (!logsRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = logsRef.current;
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 40;
    setAutoScroll(isAtBottom);
  };

  // ── Actions ──────────────────────────────────────────
  const handleCopy = () => {
    navigator.clipboard.writeText(logs || 'No logs available.');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleClear = () => setLogs('');

  // ── Filtered logs ────────────────────────────────────
  const filteredLines = logs
    ? logs.split('\n').filter(line =>
        !searchTerm || line.toLowerCase().includes(searchTerm.toLowerCase())
      )
    : [];

  const highlightMatch = (line) => {
    if (!searchTerm) return line;
    const regex = new RegExp(`(${searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const parts = line.split(regex);
    return parts.map((part, i) =>
      regex.test(part)
        ? <mark key={i} style={{ background: 'rgba(245,158,11,0.3)', color: 'var(--accent-amber)', borderRadius: '2px' }}>{part}</mark>
        : part
    );
  };

  // ── Status color ─────────────────────────────────────
  const statusColor = {
    running:   'var(--accent-green)',
    paused:    'var(--accent-amber)',
    completed: 'var(--accent-blue-light)',
    failed:    'var(--accent-red)',
    idle:      'var(--text-tertiary)',
  }[status] || 'var(--text-tertiary)';

  // ── Collapsed button ─────────────────────────────────
  if (!isOpen) {
    return (
      <motion.button
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsOpen(true)}
        title="Open System Terminal"
        style={{
          position: 'fixed', bottom: '1.25rem', right: '1.25rem',
          width: '48px', height: '48px',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '50%', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
          zIndex: 1000,
          color: activeJobId ? 'var(--accent-green)' : 'var(--text-secondary)',
        }}
      >
        <Terminal size={20} />
        {activeJobId && (
          <span style={{
            position: 'absolute', top: 0, right: 0,
            width: '12px', height: '12px',
            background: 'var(--accent-green)', borderRadius: '50%',
            border: '2px solid var(--bg-secondary)',
            animation: 'pulseDot 2s ease-in-out infinite',
          }} />
        )}
      </motion.button>
    );
  }

  // ── Terminal panel ───────────────────────────────────
  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 50, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 50, scale: 0.95 }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        style={{
          position: 'fixed',
          bottom: isMaximized ? 0 : '1.25rem',
          right: isMaximized ? 0 : '1.25rem',
          width: isMaximized ? '100vw' : '520px',
          height: isMaximized ? '100vh' : '420px',
          background: '#0d1117',
          border: isMaximized ? 'none' : '1px solid #21262d',
          borderRadius: isMaximized ? 0 : '14px',
          boxShadow: '0 16px 48px rgba(0,0,0,0.8)',
          display: 'flex',
          flexDirection: 'column',
          zIndex: 1000,
          overflow: 'hidden',
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
        }}
      >
        {/* ── Header ────────────────────────────────── */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '0.625rem 1rem',
          background: '#161b22',
          borderBottom: '1px solid #21262d',
          gap: '0.75rem',
          flexShrink: 0,
        }}>
          {/* Left: Title + Status */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
            <Terminal size={14} color={activeJobId ? 'var(--accent-green)' : '#6e7681'} />
            <span style={{ fontSize: '0.75rem', color: '#c9d1d9', fontWeight: '500', whiteSpace: 'nowrap' }}>
              {activeJobId
                ? `Job [${activeJobId.substring(0, 8)}…]`
                : 'System Terminal'}
            </span>
            <span style={{
              fontSize: '0.65rem', padding: '1px 6px',
              background: activeJobId ? 'rgba(16,185,129,0.15)' : 'rgba(110,118,129,0.15)',
              color: statusColor,
              border: `1px solid ${statusColor}30`,
              borderRadius: '4px', fontWeight: '600', letterSpacing: '0.04em',
              textTransform: 'uppercase', whiteSpace: 'nowrap',
            }}>
              {status}
            </span>
            {status === 'running' && (
              <Activity size={12} color="var(--accent-green)" style={{ animation: 'pulseDot 1.5s ease-in-out infinite' }} />
            )}
          </div>

          {/* Right: Actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
            <button onClick={handleCopy} title="Copy all logs"
              style={{ background: 'none', border: 'none', color: '#8b949e', cursor: 'pointer', padding: '4px', borderRadius: '4px', display: 'flex' }}
              onMouseEnter={e => e.currentTarget.style.color = '#c9d1d9'}
              onMouseLeave={e => e.currentTarget.style.color = '#8b949e'}
            >
              {copied ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
            </button>
            <button onClick={handleClear} title="Clear logs"
              style={{ background: 'none', border: 'none', color: '#8b949e', cursor: 'pointer', padding: '4px', borderRadius: '4px', display: 'flex' }}
              onMouseEnter={e => e.currentTarget.style.color = '#f85149'}
              onMouseLeave={e => e.currentTarget.style.color = '#8b949e'}
            >
              <Trash2 size={14} />
            </button>
            <button onClick={() => setIsMaximized(v => !v)} title={isMaximized ? 'Restore' : 'Maximize'}
              style={{ background: 'none', border: 'none', color: '#8b949e', cursor: 'pointer', padding: '4px', borderRadius: '4px', display: 'flex' }}
              onMouseEnter={e => e.currentTarget.style.color = '#c9d1d9'}
              onMouseLeave={e => e.currentTarget.style.color = '#8b949e'}
            >
              {isMaximized ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
            <button onClick={() => setIsOpen(false)} title="Close"
              style={{ background: 'none', border: 'none', color: '#8b949e', cursor: 'pointer', padding: '4px', borderRadius: '4px', display: 'flex' }}
              onMouseEnter={e => e.currentTarget.style.color = '#f85149'}
              onMouseLeave={e => e.currentTarget.style.color = '#8b949e'}
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* ── Search Bar ────────────────────────────── */}
        <div style={{
          padding: '0.5rem 1rem',
          borderBottom: '1px solid #21262d',
          background: '#0d1117',
          flexShrink: 0,
        }}>
          <div style={{ position: 'relative' }}>
            <Search size={12} color="#6e7681" style={{ position: 'absolute', left: '0.625rem', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              placeholder="Search logs..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              style={{
                width: '100%',
                background: '#161b22',
                border: '1px solid #30363d',
                borderRadius: '6px',
                padding: '0.3rem 0.75rem 0.3rem 2rem',
                color: '#c9d1d9',
                fontFamily: 'inherit',
                fontSize: '0.75rem',
                outline: 'none',
              }}
              onFocus={e => { e.target.style.borderColor = '#388bfd'; }}
              onBlur={e => { e.target.style.borderColor = '#30363d'; }}
            />
            {searchTerm && (
              <button onClick={() => setSearchTerm('')}
                style={{ position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#6e7681', cursor: 'pointer', padding: '2px', display: 'flex' }}>
                <X size={11} />
              </button>
            )}
          </div>
          {searchTerm && (
            <div style={{ fontSize: '0.65rem', color: '#6e7681', marginTop: '4px' }}>
              {filteredLines.length} line{filteredLines.length !== 1 ? 's' : ''} matching
            </div>
          )}
        </div>

        {/* ── Log Body ──────────────────────────────── */}
        <div
          ref={logsRef}
          onScroll={handleScroll}
          style={{
            flex: 1, padding: '0.875rem 1rem',
            overflowY: 'auto',
            fontSize: '0.78rem',
            color: '#8b949e',
            lineHeight: '1.6',
            userSelect: 'text',
          }}
        >
          {/* Welcome Banner */}
          <div style={{ color: '#388bfd', marginBottom: '0.75rem', fontSize: '0.72rem' }}>
            {'╔══════════════════════════════════════╗'}<br />
            {'║   LLM Studio Pro Max — System Log   ║'}<br />
            {'╚══════════════════════════════════════╝'}
          </div>

          {/* No active job & no logs */}
          {!activeJobId && !logs && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '60%', gap: '0.75rem', color: '#6e7681', textAlign: 'center' }}>
              <AlertCircle size={28} opacity={0.4} />
              <div>
                <div style={{ fontWeight: '500', marginBottom: '4px' }}>No active training job</div>
                <div style={{ fontSize: '0.7rem', opacity: 0.7 }}>
                  Logs will appear here when training starts.<br />
                  If model is missing, create or import one first.
                </div>
              </div>
            </div>
          )}

          {/* Log Lines */}
          {logs && (
            <div>
              {filteredLines.map((line, i) => {
                const isError = /error|fail|exception/i.test(line);
                const isSuccess = /success|complete|done|saved/i.test(line);
                const isWarning = /warn|caution/i.test(line);
                const isEpoch = /epoch/i.test(line);
                const color = isError ? '#f85149'
                  : isSuccess ? '#3fb950'
                  : isWarning ? '#d29922'
                  : isEpoch ? '#388bfd'
                  : '#8b949e';
                return (
                  <div key={i} style={{ color, display: 'flex', gap: '0.75rem', minHeight: '1.4em' }}>
                    <span style={{ color: '#30363d', flexShrink: 0, userSelect: 'none', fontWeight: '400' }}>
                      {String(i + 1).padStart(4, ' ')}
                    </span>
                    <span style={{ flex: 1, wordBreak: 'break-all' }}>
                      {highlightMatch(line)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* ── Footer ────────────────────────────────── */}
        <div style={{
          padding: '0.375rem 1rem',
          background: '#161b22',
          borderTop: '1px solid #21262d',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '0.68rem',
          color: '#6e7681',
          flexShrink: 0,
        }}>
          <span>
            {filteredLines.length} line{filteredLines.length !== 1 ? 's' : ''}
            {searchTerm ? ` (filtered)` : ''}
          </span>
          <button
            onClick={() => {
              setAutoScroll(true);
              endRef.current?.scrollIntoView({ behavior: 'smooth' });
            }}
            style={{ background: 'none', border: 'none', color: autoScroll ? '#388bfd' : '#6e7681', cursor: 'pointer', fontSize: '0.68rem', fontFamily: 'inherit' }}
          >
            {autoScroll ? '● Auto-scroll ON' : '○ Auto-scroll OFF'}
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
};

export default TerminalPanel;
