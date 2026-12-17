const path = require('path');
const { Pool, types } = require('pg');
const dotenv = require('dotenv');

types.setTypeParser(1082, (value) => value);

// Ensure environment variables are loaded if database.js is imported standalone
dotenv.config({ path: path.join(__dirname, '..', '.env') });

/**
 * Checks whether DATABASE_URL is set and does not still contain template placeholders.
 * @param {string | undefined} connectionString
 * @returns {boolean}
 */
function isDatabaseUrlConfigured(connectionString) {
  if (!connectionString || typeof connectionString !== 'string') {
    return false;
  }
  const trimmed = connectionString.trim();
  if (!trimmed) {
    return false;
  }
  return !(
    trimmed.includes('YOUR_USERNAME') ||
    trimmed.includes('YOUR_PASSWORD') ||
    trimmed.includes('YOUR_POOLER_HOST')
  );
}

const connectionString = process.env.DATABASE_URL;

// Configure pg Pool for Supabase Session Pooler (port 5432) with SSL enabled
const pool = new Pool({
  connectionString: isDatabaseUrlConfigured(connectionString) ? connectionString : undefined,
  ssl: process.env.DB_SSL === 'false' ? false : { rejectUnauthorized: false },
  connectionTimeoutMillis: 8000,
  idleTimeoutMillis: 30000,
  max: 10
});

// Log unexpected errors on idle pool clients instead of crashing the server
pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err.message);
});

/**
 * Tests connectivity to the Supabase PostgreSQL database with a lightweight query.
 * @returns {Promise<{ connected: boolean, databaseTime?: string, error?: string }>}
 */
async function testDatabaseConnection() {
  if (!isDatabaseUrlConfigured(process.env.DATABASE_URL)) {
    return {
      connected: false,
      error: 'DATABASE_URL is not configured in backend/.env. Replace the placeholder with your Supabase Session Pooler connection string.'
    };
  }

  let client;
  try {
    client = await pool.connect();
    const result = await client.query('SELECT NOW() AS current_time');
    return {
      connected: true,
      databaseTime: result.rows[0].current_time
    };
  } catch (err) {
    return {
      connected: false,
      error: err.message || 'Unable to connect to PostgreSQL database.'
    };
  } finally {
    if (client) {
      client.release();
    }
  }
}

module.exports = {
  pool,
  testDatabaseConnection
};
