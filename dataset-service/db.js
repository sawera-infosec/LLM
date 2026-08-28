import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

const connectionString = process.env.DB_URI || 'postgresql://postgres:password123@localhost:5432/mini_llm_studio';

const pool = new Pool({
  connectionString,
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle postgres client', err);
});

export const query = (text, params) => pool.query(text, params);
export default pool;
