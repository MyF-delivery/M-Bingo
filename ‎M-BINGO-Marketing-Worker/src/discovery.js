const { pool } = require('./db');
const config = require('./config');

/**
 * Build a GramJS-safe peer identifier.
 * - Public channel/supergroup with username -> "@username"
 * - Private channel/supergroup -> "-100<channelId>"
 */
function buildPeerId(entity) {
  if (entity.username) return `@${entity.username}`;
  return `-100${String(entity.id)}`;
}

async function discover(client) {
  const dialogs = await client.getDialogs({ limit: config.maxDialogs });
  let saved = 0;

  for (const dialog of dialogs) {
    const entity = dialog.entity;
    if (!entity) continue;
    if (entity.className !== 'Channel') continue;

    const isBroadcast = Boolean(entity.broadcast);
    const isGroup = Boolean(entity.megagroup);
    if (!isBroadcast && !isGroup) continue;

    const type = isBroadcast ? 'channel' : 'supergroup';
    const peerId = buildPeerId(entity);
    const title = String(entity.title || dialog.title || 'Telegram destination').slice(0, 250);
    const username = entity.username ? String(entity.username) : null;

    await pool.query(
      `INSERT INTO marketing_destinations(telegram_peer_id,title,destination_type,username)
       VALUES($1,$2,$3,$4)
       ON CONFLICT(telegram_peer_id) DO UPDATE
       SET title=EXCLUDED.title,
           destination_type=EXCLUDED.destination_type,
           username=EXCLUDED.username`,
      [peerId, title, type, username]
    );
    saved++;
  }

  console.log(
    `[discovery] Checked ${dialogs.length} dialogs; saved/updated ${saved} group or channel records. They remain unapproved.`
  );
  return saved;
}

module.exports = { discover, buildPeerId };
