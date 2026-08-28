import express from 'express';
import proxy from 'express-http-proxy';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 8000;
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_key_987654321';

const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || 'http://localhost:8001';
const DATASET_SERVICE_URL = process.env.DATASET_SERVICE_URL || 'http://localhost:8002';
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8003';

app.use(cors());
app.use(express.json());

app.get('/health', (req, res) => res.status(200).json({ status: 'ok', service: 'api-gateway' }));

// Logger middleware
app.use((req, res, next) => {
  console.log(`[Gateway] ${req.method} ${req.path}`);
  next();
});

// Authentication Token Validator Middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(403).json({ error: 'Invalid or expired access token' });
  }
};

// 1. Auth User Management Routes (Protected to Admins only)
app.use('/auth/users', authenticateToken, (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Access forbidden. Admin role required.' });
  }
  next();
}, proxy(AUTH_SERVICE_URL, {
  proxyReqPathResolver: (req) => {
    return `/auth/users${req.url}`;
  }
}));

// 2. Standard Auth Service Routes (Unprotected sign-up/login)
app.use('/auth', proxy(AUTH_SERVICE_URL, {
  proxyReqPathResolver: (req) => {
    return `/auth${req.url}`;
  }
}));

// Dataset Upload Route (Requires raw stream)
app.use('/datasets/upload', authenticateToken, proxy(DATASET_SERVICE_URL, {
  parseReqBody: false,
  proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
    proxyReqOpts.headers['x-user-id'] = srcReq.user.id;
    proxyReqOpts.headers['x-user-email'] = srcReq.user.email;
    proxyReqOpts.headers['x-user-role'] = srcReq.user.role;
    return proxyReqOpts;
  },
  proxyReqPathResolver: (req) => {
    return `/datasets/upload${req.url}`;
  }
}));

// Standard Dataset Service Routes
app.use('/datasets', authenticateToken, proxy(DATASET_SERVICE_URL, {
  proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
    proxyReqOpts.headers['x-user-id'] = srcReq.user.id;
    proxyReqOpts.headers['x-user-email'] = srcReq.user.email;
    proxyReqOpts.headers['x-user-role'] = srcReq.user.role;
    return proxyReqOpts;
  },
  proxyReqPathResolver: (req) => {
    return `/datasets${req.url}`;
  }
}));

// AI Model Import Route (Requires raw stream)
app.use('/ai/models/import', authenticateToken, proxy(AI_SERVICE_URL, {
  parseReqBody: false,
  proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
    proxyReqOpts.headers['x-user-id'] = srcReq.user.id;
    proxyReqOpts.headers['x-user-email'] = srcReq.user.email;
    proxyReqOpts.headers['x-user-role'] = srcReq.user.role;
    return proxyReqOpts;
  },
  proxyReqPathResolver: (req) => {
    return `/ai/models/import${req.url}`;
  }
}));

// Standard AI Service Routes
app.use('/ai', authenticateToken, proxy(AI_SERVICE_URL, {
  proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
    proxyReqOpts.headers['x-user-id'] = srcReq.user.id;
    proxyReqOpts.headers['x-user-email'] = srcReq.user.email;
    proxyReqOpts.headers['x-user-role'] = srcReq.user.role;
    return proxyReqOpts;
  },
  proxyReqPathResolver: (req) => {
    return `/ai${req.url}`;
  }
}));

// Status endpoint
app.get('/status', (req, res) => {
  res.json({ status: 'Gateway Active' });
});

app.listen(PORT, () => {
  console.log(`API Gateway running on port ${PORT}`);
});
