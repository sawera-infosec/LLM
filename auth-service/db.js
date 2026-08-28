import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

const connectionString = process.env.DB_URI || `postgresql://${process.env.DB_USER || 'postgres'}:${process.env.DB_PASSWORD || 'password123'}@${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || '5432'}/${process.env.DB_NAME || 'mini_llm_studio'}`;

const pool = new Pool({
  connectionString,
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle postgres client', err);
});

export const query = (text, params) => pool.query(text, params);
export default pool;
