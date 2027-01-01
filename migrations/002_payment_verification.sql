-- M-BINGO manual-first payment verification inbox.
-- Apply once to the existing M-BINGO PostgreSQL database.

CREATE TABLE IF NOT EXISTS payment_transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  provider VARCHAR(20) NOT NULL CHECK (provider IN ('CBE','CBE_BIRR','EBIRR','TELEBIRR')),
  transaction_id VARCHAR(120) NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  sender_phone VARCHAR(40),
  receiver_phone VARCHAR(40),
  transaction_time TIMESTAMPTZ,
  admin_note TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'UNMATCHED'
    CHECK (status IN ('UNMATCHED','VERIFIED','REJECTED')),
  deposit_id UUID REFERENCES deposits(id),
  recorded_by UUID NOT NULL REFERENCES users(id),
  verified_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  verified_at TIMESTAMPTZ,
  UNIQUE(provider, transaction_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_transactions_deposit
  ON payment_transactions(deposit_id) WHERE deposit_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payment_transactions_status_created
  ON payment_transactions(status, created_at DESC);

-- Store the payer phone submitted with new deposit requests for later review.
-- Existing rows are left unchanged; no phone number is fabricated.
ALTER TABLE deposits ADD COLUMN IF NOT EXISTS metadata JSONB;
