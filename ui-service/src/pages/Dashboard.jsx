import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Database, Zap, Server, Activity, ArrowUpRight,
  Brain, Clock, ChevronRight, RefreshCw
} from 'lucide-react';
import {
  AreaChart, Area, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import api from '../api/axios';
import { Link } from 'react-router-dom';

const mockActivityData = [
  { name: 'Mon', requests: 4200 }, { name: 'Tue', requests: 3100 },
  { name: 'Wed', requests: 5400 }, { name: 'Thu', requests: 2900 },
  { name: 'Fri', requests: 6700 }, { name: 'Sat', requests: 3200 },
  { name: 'Sun', requests: 4800 },
];

const mockLossData = [
  { epoch: 1, loss: 2.45 }, { epoch: 2, loss: 1.82 }, { epoch: 3, loss: 1.35 },
  { epoch: 4, loss: 0.98 }, { epoch: 5, loss: 0.74 }, { epoch: 6, loss: 0.61 },
  { epoch: 7, loss: 0.52 }, { epoch: 8, loss: 0.47 },
];

const services = [
  { name: 'API Gateway',     port: ':8080' },
  { name: 'Auth Service',    port: ':8001' },
  { name: 'Dataset Service', port: ':8002' },
  { name: 'AI Engine',       port: ':8003' },
];

const containerVariants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.08 } },
};

const itemVariants = {
  hidden:  { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.4, 0, 0.2, 1] } },
};

const Dashboard = () => {
  const [stats, setStats] = useState({ datasets: 0, models: 0, status: 'Checking...', activeJob: null });
  const [isLoading, setIsLoading] = useState(true);
  const [serviceHealth, setServiceHealth] = useState({});
  const [lastRefresh, setLastRefresh] = useState(new Date());

  const fetchAll = async () => {
    setIsLoading(true);
    try {
      // Gateway status
      const gwRes = await api.get('/status').catch(() => null);
      const gwOk = gwRes?.data?.status === 'Gateway Active';

      // Datasets count
      const dsRes = await api.get('/datasets').catch(() => ({ data: [] }));
      const datasets = dsRes.data?.length || 0;

      // Models count
      const modRes = await api.get('/ai/models').catch(() => ({ data: [] }));
      const models = modRes.data?.length || 0;

      // Active job
      const jobRes = await api.get('/ai/train/active').catch(() => null);
      const activeJob = jobRes?.data?.active_job_id ? jobRes.data : null;

      setStats({ datasets, models, status: gwOk ? 'Online' : 'Offline', activeJob });

      // Service health (individual)
      const healthMap = {};
      const checks = [
        { key: 'API Gateway',     fn: () => api.get('/status') },
        { key: 'Auth Service',    fn: () => api.get('/auth/me').catch(e => { if (e.response?.status === 401) return { ok: true }; throw e; }) },
        { key: 'Dataset Service', fn: () => api.get('/datasets') },
        { key: 'AI Engine',       fn: () => api.get('/ai/models') },
      ];
      await Promise.allSettled(checks.map(async c => {
        try { await c.fn(); healthMap[c.key] = 'online'; }
        catch { healthMap[c.key] = 'offline'; }
      }));
      setServiceHealth(healthMap);
    } finally {
      setIsLoading(false);
      setLastRefresh(new Date());
    }
  };

  useEffect(() => { fetchAll(); }, []);

  const statCards = [
    {
      label: 'Total Datasets',
      value: isLoading ? '—' : stats.datasets,
      change: '+2 this week',
      icon: Database,
      iconBg: 'var(--accent-blue-dim)',
      iconBorder: 'rgba(99,102,241,0.2)',
      iconColor: 'var(--accent-blue-light)',
      link: '/datasets',
    },
    {
      label: 'Trained Models',
      value: isLoading ? '—' : stats.models,
      change: 'Ready for inference',
      icon: Brain,
      iconBg: 'var(--accent-purple-dim)',
      iconBorder: 'rgba(168,85,247,0.2)',
      iconColor: 'var(--accent-purple)',
      link: '/training',
    },
    {
      label: 'Cluster Status',
      value: isLoading ? '…' : stats.status,
      change: `Updated ${lastRefresh.toLocaleTimeString()}`,
      icon: Server,
      iconBg: stats.status === 'Online' ? 'var(--accent-green-dim)' : 'var(--accent-red-dim)',
      iconBorder: stats.status === 'Online' ? 'rgba(16,185,129,0.2)' : 'rgba(239,68,68,0.2)',
      iconColor: stats.status === 'Online' ? 'var(--accent-green)' : 'var(--accent-red)',
      link: null,
    },
    {
      label: 'Active Training',
      value: stats.activeJob ? 'Running' : 'Idle',
      change: stats.activeJob ? `Job: ${stats.activeJob.active_job_id?.substring(0, 8)}…` : 'No active job',
      icon: Activity,
      iconBg: stats.activeJob ? 'rgba(16,185,129,0.1)' : 'var(--bg-card)',
      iconBorder: stats.activeJob ? 'rgba(16,185,129,0.2)' : 'var(--border-subtle)',
      iconColor: stats.activeJob ? 'var(--accent-green)' : 'var(--text-tertiary)',
      link: '/training',
    },
  ];

  const CustomTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    return (
      <div style={{
        background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-md)', padding: '0.75rem 1rem',
        fontSize: '0.8rem', boxShadow: 'var(--shadow-md)',
      }}>
        <div style={{ color: 'var(--text-tertiary)', marginBottom: '4px' }}>{label}</div>
        {payload.map((p, i) => (
          <div key={i} style={{ color: p.color, fontWeight: '600' }}>
            {p.name}: {typeof p.value === 'number' ? p.value.toLocaleString() : p.value}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="content-wrapper" style={{ position: 'relative' }}>
      <div className="glow-bg" />
      <div className="glow-bg-2" />

      {/* Header */}
      <div className="page-header">
        <div className="page-header-left">
          <h1>Platform Overview</h1>
          <p>Real-time cluster health, training telemetry, and resource utilization.</p>
        </div>
        <div className="page-header-actions">
          <button className="btn btn-secondary btn-sm" onClick={fetchAll} disabled={isLoading}>
            <RefreshCw size={14} style={{ animation: isLoading ? 'spin 1s linear infinite' : 'none' }} />
            Refresh
          </button>
          <Link to="/training" className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }}>
            <Zap size={14} /> New Training Run
          </Link>
        </div>
      </div>

      {/* Stat Cards */}
      <motion.div
        className="grid grid-4"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        style={{ marginBottom: '1.5rem' }}
      >
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <motion.div key={card.label} variants={itemVariants}>
              <div className="card stat-card card-interactive" style={{ cursor: card.link ? 'pointer' : 'default' }}
                onClick={() => card.link && window.location.assign(card.link)}>
                <div className="stat-icon" style={{ background: card.iconBg, borderColor: card.iconBorder }}>
                  <Icon size={20} color={card.iconColor} />
                </div>
                <div className="stat-content">
                  <div className="stat-label">{card.label}</div>
                  <div className="stat-value">{card.value}</div>
                  <div className="stat-change" style={{ color: 'var(--text-tertiary)' }}>
                    <Clock size={11} /> {card.change}
                  </div>
                </div>
                {card.link && (
                  <ArrowUpRight size={16} color="var(--text-tertiary)" style={{ marginTop: '-0.25rem', flexShrink: 0 }} />
                )}
              </div>
            </motion.div>
          );
        })}
      </motion.div>

      {/* Charts Row */}
      <motion.div
        className="grid grid-2"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        style={{ marginBottom: '1.5rem' }}
      >
        {/* API Requests Chart */}
        <motion.div variants={itemVariants}>
          <div className="card" style={{ height: '320px', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Activity size={16} color="var(--accent-blue-light)" />
                API Requests (7 Days)
              </h3>
              <span className="status-badge status-info">Live</span>
            </div>
            <div style={{ flex: 1, minHeight: 0 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={mockActivityData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gradRequests" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="var(--accent-blue)" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="var(--accent-blue)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--text-tertiary)" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="var(--text-tertiary)" fontSize={11} tickLine={false} axisLine={false}
                    tickFormatter={v => `${(v / 1000).toFixed(1)}k`} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="requests" name="Requests"
                    stroke="var(--accent-blue)" strokeWidth={2}
                    fillOpacity={1} fill="url(#gradRequests)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </motion.div>

        {/* Training Loss Chart */}
        <motion.div variants={itemVariants}>
          <div className="card" style={{ height: '320px', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Zap size={16} color="var(--accent-purple)" />
                Latest Training Loss
              </h3>
              <span className="status-badge" style={{ background: 'var(--accent-purple-dim)', color: 'var(--accent-purple)', border: '1px solid rgba(168,85,247,0.2)' }}>
                Epoch 8
              </span>
            </div>
            <div style={{ flex: 1, minHeight: 0 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={mockLossData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis dataKey="epoch" stroke="var(--text-tertiary)" fontSize={11} tickLine={false} axisLine={false}
                    label={{ value: 'Epoch', position: 'insideBottom', offset: -2, fill: 'var(--text-tertiary)', fontSize: 10 }} />
                  <YAxis stroke="var(--text-tertiary)" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Line type="monotone" dataKey="loss" name="Loss"
                    stroke="var(--accent-purple)" strokeWidth={2.5}
                    dot={{ r: 3, fill: 'var(--bg-secondary)', strokeWidth: 2, stroke: 'var(--accent-purple)' }}
                    activeDot={{ r: 5, fill: 'var(--accent-purple)' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </motion.div>
      </motion.div>

      {/* Bottom Row: Resources + Service Health */}
      <motion.div
        className="grid grid-2"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        {/* Resource Utilization */}
        <motion.div variants={itemVariants}>
          <div className="card">
            <h3 style={{ fontSize: '0.95rem', marginBottom: '1.25rem' }}>Resource Utilization</h3>
            {[
              { label: 'CPU Core Load',        value: 12,  color: 'var(--accent-blue)' },
              { label: 'GPU Memory (VRAM)',     value: 45,  color: 'var(--accent-purple)' },
              { label: 'RAM Usage',             value: 31,  color: 'var(--accent-cyan)' },
              { label: 'Disk I/O',              value: 8,   color: 'var(--accent-green)' },
            ].map(res => (
              <div key={res.label} style={{ marginBottom: '1.1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.375rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>{res.label}</span>
                  <span style={{ fontWeight: '600', color: res.color }}>{res.value}%</span>
                </div>
                <div className="progress-bar">
                  <motion.div
                    className="progress-fill"
                    initial={{ width: 0 }}
                    animate={{ width: `${res.value}%` }}
                    transition={{ duration: 0.8, delay: 0.2, ease: 'easeOut' }}
                    style={{ background: res.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Service Health */}
        <motion.div variants={itemVariants}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '0.95rem' }}>Microservice Health</h3>
              <button className="btn btn-ghost btn-sm" onClick={fetchAll}>
                <RefreshCw size={13} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
              {services.map((svc, i) => {
                const status = serviceHealth[svc.name];
                const isOnline = status === 'online';
                const isUnknown = !status;
                return (
                  <div key={svc.name} style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '0.875rem 0',
                    borderBottom: i < services.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <div className={`dot ${isUnknown ? '' : isOnline ? 'dot-green dot-pulse' : 'dot-red'}`} />
                      <span style={{ fontSize: '0.875rem', fontWeight: '500' }}>{svc.name}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
                        {svc.port}
                      </span>
                      {isUnknown ? (
                        <span className="status-badge status-pending">Checking</span>
                      ) : isOnline ? (
                        <span className="status-badge status-online">Operational</span>
                      ) : (
                        <span className="status-badge status-offline">Down</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div style={{
              marginTop: '1rem', padding: '0.625rem 0.875rem',
              background: 'var(--accent-blue-dim)', borderRadius: 'var(--radius-md)',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              fontSize: '0.8rem',
            }}>
              <span style={{ color: 'var(--text-secondary)' }}>Full analytics</span>
              <Link to="/analytics" style={{ color: 'var(--accent-blue-light)', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: '500' }}>
                View dashboard <ChevronRight size={13} />
              </Link>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
};

export default Dashboard;
