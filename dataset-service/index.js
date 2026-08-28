import express from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { query } from './db.js';

const app = express();
const PORT = process.env.PORT || 8002;

app.use(cors());
app.use(express.json());

app.get('/health', (req, res) => res.status(200).json({ status: 'ok', service: 'dataset-service' }));

const UPLOAD_DIR = './uploads';

// Create upload directory if it does not exist
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Multer storage engine configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, file.fieldname + '-' + uniqueSuffix + ext);
  }
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const allowedExts = ['.csv', '.json', '.txt'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowedExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV, JSON, and TXT files are allowed.'));
    }
  }
});

// 1. Upload Dataset Endpoint
app.post('/datasets/upload', upload.single('file'), async (req, res) => {
  const userId = req.headers['x-user-id'];
  
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized. User information missing' });
  }

  if (!req.file) {
    return res.status(400).json({ error: 'Please upload a dataset file' });
  }

  const { originalname, path: filePath, size } = req.file;
  const format = path.extname(originalname).substring(1).toLowerCase();

  try {
    const newDataset = await query(
      'INSERT INTO datasets (user_id, name, file_path, format, size_bytes) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [userId, originalname, filePath, format, size]
    );

    res.status(201).json({
      message: 'Dataset uploaded and cataloged successfully',
      dataset: newDataset.rows[0]
    });
  } catch (err) {
    console.error('File catalog error:', err);
    // Cleanup physical file on db fail
    try { fs.unlinkSync(filePath); } catch (e) {}
    res.status(500).json({ error: err.message });
  }
});

// 2. List Datasets Endpoint
app.get('/datasets', async (req, res) => {
  const userId = req.headers['x-user-id'];
  const userRole = req.headers['x-user-role'];

  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    let result;
    if (userRole === 'admin') {
      // Admins see all datasets
      result = await query(
        `SELECT d.*, u.email as user_email FROM datasets d 
         JOIN users u ON d.user_id = u.id 
         ORDER BY d.created_at DESC`
      );
    } else {
      // Normal users and testers see their own datasets
      result = await query(
        'SELECT * FROM datasets WHERE user_id = $1 ORDER BY created_at DESC',
        [userId]
      );
    }

    res.json(result.rows);
  } catch (err) {
    console.error('Fetch datasets error:', err);
    res.status(500).json({ error: err.message });
  }
});

// 3. Preview Dataset Endpoint
app.get('/datasets/:id/preview', async (req, res) => {
  const userId = req.headers['x-user-id'];
  const userRole = req.headers['x-user-role'];
  const { id } = req.params;

  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const datasetResult = await query('SELECT * FROM datasets WHERE id = $1', [id]);
    if (datasetResult.rows.length === 0) {
      return res.status(404).json({ error: 'Dataset not found' });
    }

    const dataset = datasetResult.rows[0];
    if (dataset.user_id !== userId && userRole !== 'admin') {
      return res.status(403).json({ error: 'Access forbidden. You do not own this dataset' });
    }

    if (!fs.existsSync(dataset.file_path)) {
      return res.status(404).json({ error: 'Physical file missing from disk' });
    }

    // Read first 2048 bytes for preview
    const stream = fs.createReadStream(dataset.file_path, { encoding: 'utf8', start: 0, end: 2048 });
    let previewData = '';
    stream.on('data', chunk => { previewData += chunk; });
    stream.on('end', () => {
      res.json({ preview: previewData, total_size: dataset.size_bytes });
    });
    stream.on('error', err => {
      res.status(500).json({ error: 'Failed to read dataset preview' });
    });

  } catch (err) {
    console.error('Preview dataset error:', err);
    res.status(500).json({ error: err.message });
  }
});

// 4. Delete Dataset Endpoint
app.delete('/datasets/:id', async (req, res) => {
  const userId = req.headers['x-user-id'];
  const userRole = req.headers['x-user-role'];
  const { id } = req.params;

  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    // Check ownership
    const datasetResult = await query('SELECT * FROM datasets WHERE id = $1', [id]);
    if (datasetResult.rows.length === 0) {
      return res.status(404).json({ error: 'Dataset not found' });
    }

    const dataset = datasetResult.rows[0];
    if (dataset.user_id !== userId && userRole !== 'admin') {
      return res.status(403).json({ error: 'Access forbidden. You do not own this dataset' });
    }

    // Delete record from DB
    await query('DELETE FROM datasets WHERE id = $1', [id]);

    // Delete file from disk
    if (fs.existsSync(dataset.file_path)) {
      fs.unlinkSync(dataset.file_path);
    }

    res.json({ message: 'Dataset deleted successfully' });
  } catch (err) {
    console.error('Delete dataset error:', err);
    res.status(500).json({ error: err.message });
  }
});

// 5. Rename Dataset Endpoint
app.patch('/datasets/:id', async (req, res) => {
  const userId = req.headers['x-user-id'];
  const userRole = req.headers['x-user-role'];
  const { id } = req.params;
  const { name } = req.body;

  if (!userId) return res.status(401).json({ error: 'Unauthorized' });
  if (!name) return res.status(400).json({ error: 'New name is required' });

  try {
    const datasetResult = await query('SELECT * FROM datasets WHERE id = $1', [id]);
    if (datasetResult.rows.length === 0) return res.status(404).json({ error: 'Dataset not found' });
    
    const dataset = datasetResult.rows[0];
    if (dataset.user_id !== userId && userRole !== 'admin') {
      return res.status(403).json({ error: 'Access forbidden. You do not own this dataset' });
    }

    const updated = await query('UPDATE datasets SET name = $1 WHERE id = $2 RETURNING *', [name, id]);
    res.json(updated.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Dataset Stats Endpoint
app.get('/datasets/:id/stats', async (req, res) => {
  const userId = req.headers['x-user-id'];
  const userRole = req.headers['x-user-role'];
  const { id } = req.params;

  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const datasetResult = await query('SELECT * FROM datasets WHERE id = $1', [id]);
    if (datasetResult.rows.length === 0) return res.status(404).json({ error: 'Dataset not found' });
    
    const dataset = datasetResult.rows[0];
    if (dataset.user_id !== userId && userRole !== 'admin') {
      return res.status(403).json({ error: 'Access forbidden' });
    }

    if (!fs.existsSync(dataset.file_path)) {
      return res.status(404).json({ error: 'File missing from disk' });
    }

    const content = fs.readFileSync(dataset.file_path, 'utf8');
    const line_count = content.split('\n').length;
    // Fast word count estimate to avoid regex freezing Node.js event loop
    const word_count = content.split(' ').length;
    const char_count = content.length;

    res.json({
      line_count,
      word_count,
      char_count,
      token_count_estimate: char_count // For CharTransformer
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 7. Validate Dataset Endpoint
app.get('/datasets/:id/validate', async (req, res) => {
  const userId = req.headers['x-user-id'];
  const { id } = req.params;

  try {
    const datasetResult = await query('SELECT * FROM datasets WHERE id = $1', [id]);
    if (datasetResult.rows.length === 0) return res.status(404).json({ error: 'Dataset not found' });
    
    const dataset = datasetResult.rows[0];
    if (dataset.user_id !== userId && req.headers['x-user-role'] !== 'admin') {
      return res.status(403).json({ error: 'Access forbidden' });
    }

    if (!fs.existsSync(dataset.file_path)) return res.status(404).json({ error: 'File missing' });

    const content = fs.readFileSync(dataset.file_path, 'utf8').substring(0, 50000); // Check first 50KB
    const invalidChars = new Set();
    
    for (let i = 0; i < content.length; i++) {
      const code = content.charCodeAt(i);
      // Printable ASCII + common whitespace
      if (code < 32 && ![9, 10, 13].includes(code) || code > 126) {
        invalidChars.add(content[i]);
      }
    }

    const invalid_chars = Array.from(invalidChars);
    res.json({
      is_valid: invalid_chars.length === 0,
      total_chars: content.length,
      invalid_char_count: invalid_chars.length,
      invalid_chars
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 8. Clean Dataset Endpoint
app.post('/datasets/:id/clean', async (req, res) => {
  const userId = req.headers['x-user-id'];
  const { id } = req.params;

  try {
    const datasetResult = await query('SELECT * FROM datasets WHERE id = $1', [id]);
    if (datasetResult.rows.length === 0) return res.status(404).json({ error: 'Dataset not found' });
    
    const dataset = datasetResult.rows[0];
    if (dataset.user_id !== userId && req.headers['x-user-role'] !== 'admin') {
      return res.status(403).json({ error: 'Access forbidden' });
    }

    if (!fs.existsSync(dataset.file_path)) return res.status(404).json({ error: 'File missing' });

    let content = fs.readFileSync(dataset.file_path, 'utf8');
    let originalLength = content.length;
    
    // Replace non-printable ASCII
    let cleanedContent = content.replace(/[^\x09\x0A\x0D\x20-\x7E]/g, '');
    let chars_removed = originalLength - cleanedContent.length;

    fs.writeFileSync(dataset.file_path, cleanedContent, 'utf8');
    const new_size = Buffer.byteLength(cleanedContent, 'utf8');
    
    await query('UPDATE datasets SET size_bytes = $1 WHERE id = $2', [new_size, id]);

    res.json({
      message: 'Dataset cleaned',
      chars_removed,
      new_size
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function initDB() {
  try {
    await query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
    await query(`
      CREATE TABLE IF NOT EXISTS datasets (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id UUID NOT NULL,
        name VARCHAR(255) NOT NULL,
        file_path VARCHAR(512) NOT NULL,
        format VARCHAR(50) NOT NULL,
        size_bytes BIGINT NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await query(`CREATE INDEX IF NOT EXISTS idx_datasets_user_id ON datasets(user_id)`);
    console.log('Database tables initialized (dataset-service)');
  } catch (err) {
    console.error('Failed to initialize database tables:', err);
  }
}

app.listen(PORT, async () => {
  await initDB();
  console.log(`Dataset Service running on port ${PORT}`);
});
