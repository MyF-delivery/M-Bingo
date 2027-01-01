'use strict';

/**
 * Manual-first payment verification for M-BINGO.
 * No bank credentials, SMS scraping, or screenshot-based auto-crediting.
 * An administrator records a transaction from an authenticated bank/wallet
 * statement, then explicitly matches and verifies it against one pending deposit.
 */

const PROVIDERS = new Set(['CBE', 'CBE_BIRR', 'EBIRR', 'TELEBIRR']);
const METHOD_ALIASES = {
  CBE: new Set(['CBE', 'COMMERCIAL BANK OF ETHIOPIA', 'COMMERCIAL_BANK_OF_ETHIOPIA']),
  CBE_BIRR: new Set(['CBE BIRR', 'CBE_BIRR', 'CBEBIRR']),
  EBIRR: new Set(['EBIRR', 'E-BIRR', 'E BIRR']),
  TELEBIRR: new Set(['TELEBIRR', 'TELE BIRR', 'TELE_BIRR'])
};

function normalizeMethod(value) {
  return String(value || '').trim().toUpperCase().replace(/[-_]+/g, ' ');
}

function providerMatches(provider, method) {
  const normalized = normalizeMethod(method);
  return METHOD_ALIASES[provider]?.has(normalized) || false;
}

function validAmount(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n <= 10000000 && Math.abs(n * 100 - Math.round(n * 100)) < 1e-7;
}

function registerPaymentVerification(app, { pool, wallet, requireAdmin }) {
  // Record an incoming transaction copied from the official bank/wallet history.
  app.post('/api/admin/payment-transactions', requireAdmin, async (req, res) => {
    const provider = String(req.body.provider || '').trim().toUpperCase();
    const transactionId = String(req.body.transactionId || '').trim();
    const amount = Number(req.body.amount);
    if (!PROVIDERS.has(provider)) return res.status(400).json({ error: 'Unsupported payment provider' });
    if (!transactionId || transactionId.length > 120) return res.status(400).json({ error: 'Valid transactionId is required' });
    if (!validAmount(amount)) return res.status(400).json({ error: 'Invalid transaction amount' });
    const transactionTime = req.body.transactionTime ? new Date(req.body.transactionTime) : null;
    if (transactionTime && Number.isNaN(transactionTime.getTime())) {
      return res.status(400).json({ error: 'Invalid transactionTime' });
    }

    try {
      const result = await pool.query(
        `INSERT INTO payment_transactions
          (provider, transaction_id, amount, sender_phone, receiver_phone, transaction_time, admin_note, status, recorded_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'UNMATCHED',$8)
         ON CONFLICT (provider, transaction_id) DO NOTHING
         RETURNING id, provider, transaction_id, amount, status, created_at`,
        [provider, transactionId, amount,
          req.body.senderPhone ? String(req.body.senderPhone).slice(0, 40) : null,
          req.body.receiverPhone ? String(req.body.receiverPhone).slice(0, 40) : null,
          transactionTime,
          req.body.note ? String(req.body.note).slice(0, 500) : null,
          req.admin.id]
      );
      if (!result.rows.length) return res.status(409).json({ error: 'This provider transaction ID has already been recorded' });
      return res.status(201).json({ success: true, transaction: result.rows[0] });
    } catch (e) {
      console.error('payment transaction record failed:', e.message);
      return res.status(500).json({ error: 'Could not record transaction' });
    }
  });

  // Pending deposits available for matching in the payment dashboard.
  app.get('/api/admin/payment-deposits', requireAdmin, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT d.id, d.amount, d.method, d.created_at, d.metadata->>'payerPhone' AS payer_phone,
                u.first_name AS player_name, u.telegram_id AS player_telegram_id
         FROM deposits d
         JOIN users u ON u.id = d.user_id
         WHERE d.status = 'PENDING'
         ORDER BY d.created_at ASC
         LIMIT 200`
      );
      return res.json({ success: true, deposits: result.rows });
    } catch (e) {
      console.error('pending payment deposits failed:', e.message);
      return res.status(500).json({ error: 'Could not load pending deposits' });
    }
  });

  // Admin review list. Never exposes account credentials or private provider data.
  app.get('/api/admin/payment-transactions', requireAdmin, async (req, res) => {
    try {
      const status = String(req.query.status || 'UNMATCHED').toUpperCase();
      const allowed = new Set(['UNMATCHED', 'VERIFIED', 'REJECTED', 'ALL']);
      if (!allowed.has(status)) return res.status(400).json({ error: 'Invalid status filter' });
      const values = status === 'ALL' ? [] : [status];
      const result = await pool.query(
        `SELECT pt.id, pt.provider, pt.transaction_id, pt.amount, pt.sender_phone,
                pt.receiver_phone, pt.transaction_time, pt.admin_note, pt.status,
                pt.deposit_id, pt.created_at, pt.verified_at,
                d.amount AS deposit_amount, d.method AS deposit_method,
                d.metadata->>'payerPhone' AS payer_phone,
                u.telegram_id AS player_telegram_id, u.first_name AS player_name
         FROM payment_transactions pt
         LEFT JOIN deposits d ON d.id = pt.deposit_id
         LEFT JOIN users u ON u.id = d.user_id
         ${status === 'ALL' ? '' : 'WHERE pt.status = $1'}
         ORDER BY pt.created_at DESC LIMIT 200`, values
      );
      return res.json({ success: true, transactions: result.rows });
    } catch (e) {
      console.error('payment transaction list failed:', e.message);
      return res.status(500).json({ error: 'Could not load payment transactions' });
    }
  });

  // Explicit admin confirmation atomically credits exactly one pending deposit.
  app.post('/api/admin/payment-transactions/:transactionId/verify', requireAdmin, async (req, res) => {
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidPattern.test(String(req.params.transactionId || '')) || !uuidPattern.test(String(req.body.depositId || ''))) {
      return res.status(400).json({ error: 'Valid transaction and deposit IDs are required' });
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const txResult = await client.query(
        `SELECT * FROM payment_transactions WHERE id = $1 FOR UPDATE`, [req.params.transactionId]
      );
      if (!txResult.rows.length) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Recorded transaction not found' });
      }
      const tx = txResult.rows[0];
      if (tx.status !== 'UNMATCHED') {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'Transaction has already been processed' });
      }
      const depositId = String(req.body.depositId || '');
      if (!depositId) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'depositId is required' });
      }
      const depResult = await client.query(
        `SELECT * FROM deposits WHERE id = $1 AND status = 'PENDING' FOR UPDATE`, [depositId]
      );
      if (!depResult.rows.length) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Pending deposit not found' });
      }
      const dep = depResult.rows[0];
      if (Math.round(Number(dep.amount) * 100) !== Math.round(Number(tx.amount) * 100)) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Transaction amount does not exactly match the deposit request' });
      }
      if (!providerMatches(tx.provider, dep.method)) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Payment provider does not match the deposit method' });
      }
      if (tx.deposit_id) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'Transaction is already linked to a deposit' });
      }

      const userResult = await client.query(
        `SELECT balance FROM users WHERE id = $1 FOR UPDATE`, [dep.user_id]
      );
      if (!userResult.rows.length) throw new Error('Deposit player not found');
      const before = Number(userResult.rows[0].balance);
      const after = before + Number(dep.amount);
      await client.query(`UPDATE users SET balance = $1 WHERE id = $2`, [after, dep.user_id]);
      await wallet.addLedger(client, dep.user_id, 'DEPOSIT', Number(dep.amount), before, after, 'DEPOSIT', dep.id);
      await client.query(
        `UPDATE deposits SET status = 'APPROVED', admin_id = $1, approved_at = CURRENT_TIMESTAMP,
             varify_status = 'MANUAL_ADMIN_VERIFIED', varify_reference = $2
         WHERE id = $3`, [req.admin.id, tx.transaction_id, dep.id]
      );
      await client.query(
        `UPDATE payment_transactions SET status = 'VERIFIED', deposit_id = $1,
             verified_by = $2, verified_at = CURRENT_TIMESTAMP WHERE id = $3`,
        [dep.id, req.admin.id, tx.id]
      );
      await client.query('COMMIT');
      return res.json({ success: true, message: 'Payment verified and player wallet credited', depositId: dep.id });
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('payment verification failed:', e.message);
      return res.status(500).json({ error: 'Payment verification failed' });
    } finally {
      client.release();
    }
  });

  app.post('/api/admin/payment-transactions/:transactionId/reject', requireAdmin, async (req, res) => {
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidPattern.test(String(req.params.transactionId || ''))) {
      return res.status(400).json({ error: 'Valid transaction ID is required' });
    }
    try {
      const result = await pool.query(
        `UPDATE payment_transactions SET status = 'REJECTED', verified_by = $1,
             verified_at = CURRENT_TIMESTAMP, admin_note = COALESCE(admin_note,'') || $2
         WHERE id = $3 AND status = 'UNMATCHED' RETURNING id`,
        [req.admin.id, '\nReview: ' + String(req.body.reason || 'Rejected by administrator').slice(0, 400), req.params.transactionId]
      );
      if (!result.rows.length) return res.status(404).json({ error: 'Unmatched transaction not found' });
      return res.json({ success: true });
    } catch (e) {
      console.error('payment rejection failed:', e.message);
      return res.status(500).json({ error: 'Could not reject transaction' });
    }
  });
}

module.exports = { registerPaymentVerification };
