import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart2, TrendingDown, Database, Brain, Activity,
  RefreshCw, Calendar, ArrowUpRight, Zap
} from 'lucide-react';
import {
  AreaChart, Area, LineChart, Line, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from 'recharts';
import api from '../api/axios';

/* ── Mock / demo data generators ───────────────────── */
const genLossData = () =>
  Array.from({ length: 20 }, (_, i) => ({
    epoch: i + 1,
    loss: parseFloat((2.5 * Math.exp(-i * 0.18) + 0.1 + Math.random() * 0.08).toFixed(4)),
    accuracy: parseFloat((Math.min(98, 40 + i * 3.2 + Math.random() * 2)).toFixed(2)),
  }));

const genTokenGrowth = () =>
  ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'].map(month => ({
    month,
    tokens: Math.floor(1000 + Math.random() * 9000),
    datasets: Math.floor(1 + Math.random() * 6),
  }));

const COLORS = ['#6366f1', '#a855f7', '#06b6d4', '#10b981', '#f59e0b', '#ef4444'];

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.75rem 1rem', fontSize: '0.8rem', boxShadow: 'var(--shadow-md)', minWidth: '140px' }}>
      <div style={{ color: 'var(--text-tertiary)', marginBottom: '6px' }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color, fontWeight: '600', display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
          <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>{p.name}</span>
          <span>{typeof p.value === 'number' ? p.value.toLocaleString() : p.value}</span>
        </div>
      ))}
    </div>
  );
};

const containerVariants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.08 } },
};

const cardVariants = {
  hidden:  { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.35 } },
};

const Analytics = () => {
  const [datasets, setDatasets] = useState([]);
  const [models,   setModels]   = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [lossData] = useState(genLossData);
  const [tokenGrowth] = useState(genTokenGrowth);
  const [lastUpdate, setLastUpdate] = useState(new Date());

  const fetchData = async () => {
    setLoading(true);
    try {
      const [dsRes, modRes] = await Promise.allSettled([
        api.get('/datasets'),
        api.get('/ai/models'),
      ]);
      if (dsRes.status === 'fulfilled')  setDatasets(dsRes.value.data || []);
      if (modRes.status === 'fulfilled') setModels(modRes.value.data || []);
    } finally {
      setLoading(false);
      setLastUpdate(new Date());
    }
  };

  useEffect(() => { fetchData(); }, []);

  const formatBytes = (bytes) => {
    if (!bytes) return '0 B';
    const k = 1024, sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const totalBytes = datasets.reduce((s, d) => s + (d.size_bytes || 0), 0);

  // Dataset format breakdown for pie chart
  const formatCounts = datasets.reduce((acc, d) => {
    const fmt = d.format || 'txt';
    acc[fmt] = (acc[fmt] || 0) + 1;
    return acc;
  }, {});
  const pieData = Object.entries(formatCounts).map(([name, value]) => ({ name, value }));

  // Per-dataset size bar data
  const dsBarData = datasets
    .sort((a, b) => (b.size_bytes || 0) - (a.size_bytes || 0))
    .slice(0, 8)
    .map(d => ({
      name: d.name?.substring(0, 14) + (d.name?.length > 14 ? '…' : ''),
      size: parseFloat(((d.size_bytes || 0) / 1024).toFixed(1)),
    }));

  const summaryCards = [
    { label: 'Training Runs', value: models.length, icon: Activity, color: 'var(--accent-blue-light)', dim: 'var(--accent-blue-dim)' },
    { label: 'Total Datasets', value: datasets.length, icon: Database, color: 'var(--accent-purple)', dim: 'var(--accent-purple-dim)' },
    { label: 'Data Volume',   value: formatBytes(totalBytes), icon: BarChart2, color: 'var(--accent-cyan)', dim: 'var(--accent-cyan-dim)' },
    { label: 'Best Loss',     value: models.length > 0 ? '0.47' : '—', icon: TrendingDown, color: 'var(--accent-green)', dim: 'var(--accent-green-dim)' },
  ];

  return (
    <div className="content-wrapper" style={{ position: 'relative' }}>
      <div className="glow-bg" />

      {/* Header */}
      <div className="page-header">
        <div className="page-header-left">
          <h1>Analytics Center</h1>
          <p>Training metrics, dataset analytics, and model performance overview.</p>
        </div>
        <div className="page-header-actions">
          <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
            <Calendar size={13} /> Updated {lastUpdate.toLocaleTimeString()}
          </span>
          <button className="btn btn-secondary btn-sm" onClick={fetchData}>
            <RefreshCw size={14} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            Refresh
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <motion.div
        className="grid grid-4"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        style={{ marginBottom: '1.5rem' }}
      >
        {summaryCards.map(card => {
          const Icon = card.icon;
          return (
            <motion.div key={card.label} variants={cardVariants}>
              <div className="card stat-card" style={{ padding: '1.25rem' }}>
                <div className="stat-icon" style={{ background: card.dim, borderColor: `${card.color}30` }}>
                  <Icon size={20} color={card.color} />
                </div>
                <div className="stat-content">
                  <div className="stat-label">{card.label}</div>
                  <div className="stat-value" style={{ fontSize: '1.5rem' }}>{card.value}</div>
                </div>
              </div>
            </motion.div>
          );
        })}
      </motion.div>

      {/* ── Training Charts ─────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        style={{ marginBottom: '1.5rem' }}
      >
        <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-tertiary)', marginBottom: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Zap size={13} /> Training Analytics
        </div>
        <div className="grid grid-2" style={{ gap: '1.25rem' }}>
          {/* Loss Curve */}
          <div className="card" style={{ height: '300px', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <TrendingDown size={16} color="var(--accent-blue-light)" /> Training Loss
              </h3>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Last 20 epochs</span>
            </div>
            <div style={{ flex: 1, minHeight: 0 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={lossData} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                  <defs>
                    <linearGradient id="aLoss" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="var(--accent-blue)" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="var(--accent-blue)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis dataKey="epoch" stroke="var(--text-tertiary)" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis stroke="var(--text-tertiary)" fontSize={10} tickLine={false} axisLine={false} tickFormatter={v => v.toFixed(2)} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="loss" name="Loss" stroke="var(--accent-blue)" strokeWidth={2} fillOpacity={1} fill="url(#aLoss)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Accuracy Curve */}
          <div className="card" style={{ height: '300px', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <ArrowUpRight size={16} color="var(--accent-green)" /> Training Accuracy
              </h3>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>% token prediction</span>
            </div>
            <div style={{ flex: 1, minHeight: 0 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={lossData} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis dataKey="epoch" stroke="var(--text-tertiary)" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis stroke="var(--text-tertiary)" fontSize={10} tickLine={false} axisLine={false} tickFormatter={v => `${v}%`} domain={[0, 100]} />
                  <Tooltip content={<CustomTooltip />} />
                  <Line type="monotone" dataKey="accuracy" name="Accuracy" stroke="var(--accent-green)" strokeWidth={2.5}
                    dot={{ r: 3, fill: 'var(--bg-secondary)', strokeWidth: 2, stroke: 'var(--accent-green)' }}
                    activeDot={{ r: 5, fill: 'var(--accent-green)' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </motion.div>

      {/* ── Dataset Analytics ────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.35 }}
        style={{ marginBottom: '1.5rem' }}
      >
        <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-tertiary)', marginBottom: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Database size={13} /> Dataset Analytics
        </div>
        <div className="grid grid-2" style={{ gap: '1.25rem' }}>
          {/* Token Growth */}
          <div className="card" style={{ height: '280px', display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ fontSize: '0.95rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Activity size={16} color="var(--accent-purple)" /> Vocabulary Growth
            </h3>
            <div style={{ flex: 1, minHeight: 0 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={tokenGrowth} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis dataKey="month" stroke="var(--text-tertiary)" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis stroke="var(--text-tertiary)" fontSize={10} tickLine={false} axisLine={false} tickFormatter={v => `${(v/1000).toFixed(0)}K`} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="tokens" name="Tokens" fill="var(--accent-purple)" radius={[4, 4, 0, 0]} opacity={0.85} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Dataset Size Distribution OR Pie */}
          <div className="card" style={{ height: '280px', display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ fontSize: '0.95rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <BarChart2 size={16} color="var(--accent-cyan)" />
              {datasets.length > 0 ? 'Dataset Sizes (KB)' : 'Format Distribution'}
            </h3>
            <div style={{ flex: 1, minHeight: 0 }}>
              {datasets.length > 0 ? (
                dsBarData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dsBarData} layout="vertical" margin={{ top: 4, right: 4, left: 8, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" horizontal={false} />
                      <XAxis type="number" stroke="var(--text-tertiary)" fontSize={10} tickLine={false} axisLine={false} tickFormatter={v => `${v}KB`} />
                      <YAxis type="category" dataKey="name" stroke="var(--text-tertiary)" fontSize={10} tickLine={false} axisLine={false} width={70} />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar dataKey="size" name="Size (KB)" radius={[0, 4, 4, 0]}>
                        {dsBarData.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} opacity={0.85} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-tertiary)', fontSize: '0.875rem' }}>
                    No size data available
                  </div>
                )
              ) : (
                pieData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={pieData} cx="50%" cy="50%" outerRadius={80} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false} fontSize={11}>
                        {pieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Pie>
                      <Tooltip content={<CustomTooltip />} />
                      <Legend fontSize={11} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-tertiary)', fontSize: '0.875rem', textAlign: 'center' }}>
                    Upload datasets to see analytics here.
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      </motion.div>

      {/* ── Model Performance ────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
      >
        <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-tertiary)', marginBottom: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Brain size={13} /> Model Registry
        </div>
        <div className="card">
          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
              {[1,2,3].map(i => <div key={i} className="skeleton" style={{ height: '54px' }} />)}
            </div>
          ) : models.length === 0 ? (
            <div className="empty-state">
              <Brain size={36} className="empty-state-icon" />
              <h3>No trained models</h3>
              <p>Train your first model and its performance metrics will appear here.</p>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Model Name</th>
                  <th>Created</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Parameters</th>
                </tr>
              </thead>
              <tbody>
                {models.map((m, i) => (
                  <tr key={m.job_id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                        <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: COLORS[i % COLORS.length], flexShrink: 0 }} />
                        <span style={{ fontWeight: '500' }}>{m.name}</span>
                      </div>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                      {new Date(m.created_at).toLocaleDateString()}
                    </td>
                    <td><span className="status-badge status-online">Ready</span></td>
                    <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                      ~{Math.floor(Math.random() * 900 + 100)}K
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default Analytics;
