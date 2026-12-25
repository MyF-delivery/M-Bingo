const { pool, setEnabled } = require('./db');
const { connectTelegram } = require('./telegram');
const { discover } = require('./discovery');

async function main() {
  const command = process.argv[2];

  try {
    if (command === 'discover') {
      const client = await connectTelegram();
      await discover(client);
      await client.disconnect();
    } else if (command === 'list') {
      const result = await pool.query(
        `SELECT id,title,destination_type,username,telegram_peer_id,approved,enabled,last_posted_at
         FROM marketing_destinations ORDER BY title`
      );
      console.table(result.rows);
    } else if (command === 'approve') {
      const id = Number(process.argv[3]);
      if (!Number.isInteger(id) || id <= 0) {
        throw new Error('Usage: npm run approve -- DESTINATION_ID');
      }
      const result = await pool.query(
        `UPDATE marketing_destinations
         SET approved=TRUE, enabled=TRUE, approved_at=NOW()
         WHERE id=$1
         RETURNING id,title,telegram_peer_id`,
        [id]
      );
      if (!result.rowCount) throw new Error('Destination ID not found.');
      console.log('Approved and enabled:', result.rows[0]);
    } else if (command === 'pause' || command === 'resume') {
      await setEnabled(command === 'resume');
      console.log(`Marketing ${command}d.`);
    } else {
      throw new Error('Commands: discover | list | approve DESTINATION_ID | pause | resume');
    }
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error('[cli]', error.message || error);
  process.exit(1);
});
