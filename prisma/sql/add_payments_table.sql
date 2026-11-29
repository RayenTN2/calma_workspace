-- Enregistrement des règlements et génération de reçus de paiement (Agent de paiement)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_method') THEN
    CREATE TYPE payment_method AS ENUM ('CASH', 'CARD', 'BANK_TRANSFER', 'CHEQUE');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS payments (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id UUID NOT NULL UNIQUE REFERENCES reservations(id) ON DELETE CASCADE,
  agent_id       UUID NOT NULL REFERENCES users(id),
  amount         NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  currency       VARCHAR(10) NOT NULL DEFAULT 'DT',
  method         payment_method NOT NULL,
  reference      VARCHAR(100),
  receipt_number VARCHAR(50) NOT NULL UNIQUE,
  notes          VARCHAR(500),
  paid_at        TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  created_at     TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_agent_id ON payments(agent_id);
CREATE INDEX IF NOT EXISTS idx_payments_paid_at ON payments(paid_at);
