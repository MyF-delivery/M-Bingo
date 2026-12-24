require('dotenv').config();

function required(name) {
  const value = process.env[name];
  if (!value || !String(value).trim()) throw new Error(`Missing required environment variable: ${name}`);
  return String(value).trim();
}

module.exports = {
  databaseUrl: required('DATABASE_URL'),
  pgSsl: String(process.env.PGSSL || 'true').toLowerCase() === 'true',
  apiId: Number(required('TELEGRAM_API_ID')),
  apiHash: required('TELEGRAM_API_HASH'),
  session: required('TELEGRAM_SESSION'),
  timezone: process.env.MARKETING_TIMEZONE || 'Africa/Addis_Ababa',
  schedule: process.env.MARKETING_SCHEDULE || '0 9,15,21 * * *',
  globalDailyLimit: Math.max(1, Number(process.env.GLOBAL_DAILY_LIMIT || 20)),
  cooldownHours: Math.max(1, Number(process.env.DESTINATION_COOLDOWN_HOURS || 6)),
  maxDialogs: Math.max(50, Number(process.env.MAX_DIALOGS_TO_DISCOVER || 500)),
  envEnabled: String(process.env.MARKETING_ENABLED || 'false').toLowerCase() === 'true'
};
