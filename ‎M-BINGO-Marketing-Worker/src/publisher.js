const { pool, isEnabled } = require('./db');
const config = require('./config');
const { getCampaign } = require('./campaigns');

async function countToday() {
  const result = await pool.query(
    `SELECT COUNT(*)::int AS n FROM marketing_posts
     WHERE status='sent'
       AND created_at >= date_trunc('day', NOW() AT TIME ZONE $1) AT TIME ZONE $1`,
    [config.timezone]
  );
  return result.rows[0].n;
}

async function resolvePeer(client, peerId) {
  // Accepts "@username", "-100...", or legacy numeric. GramJS prefers a resolved InputPeer.
  try {
    return await client.getInputEntity(peerId);
  } catch (_) {
    return peerId;
  }
}

async function publishApproved(client) {
  if (!(await isEnabled())) {
    console.log('[publisher] Paused in database; no messages sent.');
    return;
  }

  const today = await countToday();
  if (today >= config.globalDailyLimit) {
    console.log('[publisher] Global daily limit reached.');
    return;
  }

  const destinations = await pool.query(
    `SELECT * FROM marketing_destinations
     WHERE approved=TRUE AND enabled=TRUE
       AND (last_posted_at IS NULL OR last_posted_at < NOW() - ($1 * INTERVAL '1 hour'))
     ORDER BY last_posted_at NULLS FIRST, id ASC`,
    [config.cooldownHours]
  );

  let sent = 0;

  for (const destination of destinations.rows) {
    if (today + sent >= config.globalDailyLimit) break;

    const prior = await pool.query(
      `SELECT content_hash FROM marketing_posts
       WHERE destination_id=$1 AND status='sent'
       ORDER BY created_at DESC LIMIT 1`,
      [destination.id]
    );

    const campaign = getCampaign(prior.rows[0]?.content_hash || null);

    try {
      const peer = await resolvePeer(client, destination.telegram_peer_id);
      await client.sendMessage(peer, { message: campaign.content });

      await pool.query(
        `INSERT INTO marketing_posts(destination_id,telegram_peer_id,content,content_hash,status)
         VALUES($1,$2,$3,$4,'sent')`,
        [destination.id, destination.telegram_peer_id, campaign.content, campaign.hash]
      );
      await pool.query(
        'UPDATE marketing_destinations SET last_posted_at=NOW() WHERE id=$1',
        [destination.id]
      );
      sent++;
      console.log(`[publisher] Sent to approved destination ${destination.id} (${destination.title})`);
    } catch (error) {
      const message = String(error?.message || error).slice(0, 1000);
      await pool.query(
        `INSERT INTO marketing_posts(destination_id,telegram_peer_id,content,content_hash,status,error_message)
         VALUES($1,$2,$3,$4,'failed',$5)`,
        [destination.id, destination.telegram_peer_id, campaign.content, campaign.hash, message]
      );
      console.error(`[publisher] Failed destination ${destination.id}: ${message}`);
    }
  }

  console.log(`[publisher] Completed run. Sent ${sent}.`);
}

module.exports = { publishApproved };
