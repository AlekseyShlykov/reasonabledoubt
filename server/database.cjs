const fs = require('node:fs/promises');
const path = require('node:path');
const { Pool } = require('pg');

function createPool(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('DATABASE_URL is required');
  const pool = new Pool({
    connectionString,
    max: 10,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000,
    statement_timeout: 15000,
  });
  pool.on('error', (error) => console.error('PostgreSQL connection error:', error.code));
  return pool;
}

async function migrate(pool) {
  const schema = await fs.readFile(path.join(__dirname, '../database/schema.sql'), 'utf8');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Serialize startup migrations when Railway briefly runs two app instances.
    await client.query('SELECT pg_advisory_xact_lock(86142791)');
    await client.query(schema);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { createPool, migrate };
