require('dotenv').config();

function required(name) {
  const value = process.env[name];
  if (!value || !String(value).trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return String(value).trim();
}

function intEnv(name, fallback, min = 1) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.floor(n));
}

module.exports = {
  databaseUrl: required('DATABASE_URL'),
  pgSsl: String(process.env.PGSSL || 'true').toLowerCase() === 'true',
  apiId: Number(required('TELEGRAM_API_ID')),
  apiHash: required('TELEGRAM_API_HASH'),
  session: required('TELEGRAM_SESSION'),
  timezone: process.env.MARKETING_TIMEZONE || 'Africa/Addis_Ababa',
  schedule: process.env.MARKETING_SCHEDULE || '0 9,15,21 * * *',
  globalDailyLimit: intEnv('GLOBAL_DAILY_LIMIT', 20, 1),
  cooldownHours: intEnv('DESTINATION_COOLDOWN_HOURS', 6, 1),
  maxDialogs: intEnv('MAX_DIALOGS_TO_DISCOVER', 500, 50),
  envEnabled: String(process.env.MARKETING_ENABLED || 'false').toLowerCase() === 'true',
  discoverOnStart: String(process.env.MARKETING_DISCOVER_ON_START || 'false').toLowerCase() === 'true'
};
