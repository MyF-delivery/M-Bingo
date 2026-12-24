const cron = require('node-cron');
const config = require('./config');
const { pool, setEnabled } = require('./db');
const { connectTelegram } = require('./telegram');
const { discover } = require('./discovery');
const { publishApproved } = require('./publisher');

async function main() {
  await pool.query('SELECT 1');
  console.log('[worker] PostgreSQL connected.');

  const client = await connectTelegram();
  await discover(client);

  if (config.envEnabled) {
    await setEnabled(true);
    console.log('[worker] Enabled from MARKETING_ENABLED environment setting.');
  }

  console.log(`[worker] Scheduler active: "${config.schedule}" (${config.timezone}).`);
  cron.schedule(config.schedule, async () => {
    try {
      await publishApproved(client);
    } catch (error) {
      console.error('[worker] Scheduled run failed:', error?.message || error);
    }
  }, { timezone: config.timezone });

  // No immediate blast on startup. First scheduled run follows the configured schedule.
  process.on('SIGTERM', async () => {
    console.log('[worker] Shutting down.');
    try { await client.disconnect(); } catch (_) {}
    await pool.end();
    process.exit(0);
  });
}

main().catch(error => {
  console.error('[worker] Startup failed:', error?.message || error);
  process.exit(1);
});
