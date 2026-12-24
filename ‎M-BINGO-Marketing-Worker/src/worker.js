const cron = require('node-cron');
const http = require('node:http');
const config = require('./config');
const { pool, setEnabled, isEnabled } = require('./db');
const { connectTelegram } = require('./telegram');
const { discover } = require('./discovery');
const { publishApproved } = require('./publisher');

let telegramClient = null;
let shuttingDown = false;

function startHttpServer() {
  const port = Number(process.env.PORT || 10000);
  const server = http.createServer(async (req, res) => {
    if (req.method === 'GET' && (req.url === '/health' || req.url === '/')) {
      let enabled = false;
      try { enabled = await isEnabled(); } catch (_) {}
      res.writeHead(shuttingDown ? 503 : 200, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store'
      });
      res.end(JSON.stringify({
        ok: !shuttingDown,
        service: 'm-bingo-marketing-agent',
        scheduler: 'running',
        marketingEnabled: enabled
      }));
      return;
    }
    if (req.method === 'GET' && req.url === '/ready') {
      try {
        await pool.query('SELECT 1');
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ready: true }));
      } catch (_) {
        res.writeHead(503, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ready: false }));
      }
      return;
    }
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });
  server.listen(port, '0.0.0.0', () => console.log(`[http] Health server listening on port ${port}`));
  return server;
}

async function main() {
  const httpServer = startHttpServer();
  await pool.query('SELECT 1');
  console.log('[service] PostgreSQL connected.');

  telegramClient = await connectTelegram();
  await discover(telegramClient);

  if (config.envEnabled) {
    await setEnabled(true);
    console.log('[service] Enabled from MARKETING_ENABLED environment setting.');
  }

  console.log(`[service] Scheduler active: "${config.schedule}" (${config.timezone}).`);
  cron.schedule(config.schedule, async () => {
    try {
      await publishApproved(telegramClient);
    } catch (error) {
      console.error('[service] Scheduled run failed:', error?.message || error);
    }
  }, { timezone: config.timezone });

  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[service] ${signal} received; shutting down.`);
    httpServer.close();
    try { if (telegramClient) await telegramClient.disconnect(); } catch (_) {}
    try { await pool.end(); } catch (_) {}
    process.exit(0);
  }
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch(error => {
  console.error('[service] Startup failed:', error?.message || error);
  process.exit(1);
});
