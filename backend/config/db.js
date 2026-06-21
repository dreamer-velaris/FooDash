/*const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  // Fixed fallback parsing to ensure NaN isn't passed to the library
  port: process.env.DB_PORT ? parseInt(process.env.DB_PORT, 10) : 5432,
  database: process.env.DB_NAME || 'foodash',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
  max: 50,                       // 👈 Great configuration for heavy local loads
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000, // 👈 Good safeguard for high concurrency
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle DB client', err);
  process.exit(-1);
});

const connectDB = async () => {
  try {
    const client = await pool.connect();
    console.log('✅ PostgreSQL connected');
    client.release();
  } catch (err) {
    console.error('❌ PostgreSQL connection error:', err.message);
    throw err;
  }
};

// Helper for transactions
const withTransaction = async (callback) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

// Make sure your seed.js can access { pool }
module.exports = { pool, connectDB, withTransaction };*/
const { Pool } = require('pg');

// Check if a connection string exists (for Cloud Supabase), otherwise fall back to local settings
const isProduction = process.env.DATABASE_URL;

const pool = new Pool(
  isProduction
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: { rejectUnauthorized: false }, // Required for secure cloud connections like Supabase
      }
    : {
        host: process.env.DB_HOST || 'localhost',
        port: process.env.DB_PORT ? parseInt(process.env.DB_PORT, 10) : 5432,
        database: process.env.DB_NAME || 'foodash',
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD,
        max: 50,                       // 👈 Great configuration for heavy local loads
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000, // 👈 Good safeguard for high concurrency
      }
);

pool.on('error', (err) => {
  console.error('Unexpected error on idle DB client', err);
  process.exit(-1);
});

const connectDB = async () => {
  try {
    const client = await pool.connect();
    console.log('✅ PostgreSQL connected');
    client.release();
  } catch (err) {
    console.error('❌ PostgreSQL connection error:', err.message);
    throw err;
  }
};

// Helper for transactions (Kept from your original config)
const withTransaction = async (callback) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

// Exports everything cleanly for migrations and seeds
module.exports = { pool, connectDB, withTransaction };