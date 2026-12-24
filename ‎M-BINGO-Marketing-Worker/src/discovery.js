const { Api } = require('telegram');
const { pool } = require('./db');
const config = require('./config');

async function discover(client) {
  const dialogs = await client.getDialogs({ limit: config.maxDialogs });
  let saved = 0;
  for (const dialog of dialogs) {
    const entity = dialog.entity;
    if (!entity || entity.className !== 'Channel') continue;
    const isBroadcast = Boolean(entity.broadcast);
    const isGroup = Boolean(entity.megagroup);
    if (!isBroadcast && !isGroup) continue;

    const type = isBroadcast ? 'channel' : 'supergroup';
    const peerId = String(entity.id);
    const title = String(entity.title || dialog.title || 'Telegram destination').slice(0, 250);
    const username = entity.username ? String(entity.username) : null;

    await pool.query(
      `INSERT INTO marketing_destinations(telegram_peer_id,title,destination_type,username)
       VALUES($1,$2,$3,$4)
       ON CONFLICT(telegram_peer_id) DO UPDATE
       SET title=EXCLUDED.title, destination_type=EXCLUDED.destination_type, username=EXCLUDED.username`,
      [peerId, title, type, username]
    );
    saved++;
  }
  console.log(`[discovery] Checked ${dialogs.length} dialogs; saved/updated ${saved} group or channel records. They remain unapproved.`);
  return saved;
}

module.exports = { discover };
