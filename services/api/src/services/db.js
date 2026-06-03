import pg from 'pg';
const { Pool } = pg;

// Use host-provided connection string, or fallback to docker internal routing
const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@db:5432/mediscribe';

export const pool = new Pool({
  connectionString,
});

export const query = (text, params) => pool.query(text, params);
