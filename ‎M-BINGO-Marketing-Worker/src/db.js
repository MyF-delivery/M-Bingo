const { Pool } = require('pg');
const config = require('./config');

const pool = new Pool({
  connectionString: config.databaseUrl,
  ssl: config.pgSsl ? { rejectUnauthorized: false } : false,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000
});

async function isEnabled() {
  const result = await pool.query(
    "SELECT setting_value FROM marketing_settings WHERE setting_key='enabled' LIMIT 1"
  );
  return result.rows[0]?.setting_value === 'true';
}

async function setEnabled(enabled) {
  await pool.query(
    `INSERT INTO marketing_settings(setting_key, setting_value, updated_at)
     VALUES ('enabled', $1, NOW())
     ON CONFLICT (setting_key) DO UPDATE SET setting_value=EXCLUDED.setting_value, updated_at=NOW()`,
    [enabled ? 'true' : 'false']
  );
}

module.exports = { pool, isEnabled, setEnabled };
