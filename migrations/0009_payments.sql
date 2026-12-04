-- Payments table for Airtel Money and Premium activation
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  method TEXT NOT NULL DEFAULT 'airtel_money',
  reference TEXT NOT NULL UNIQUE,
  merchant_code TEXT NOT NULL DEFAULT '740179564',
  merchant_name TEXT NOT NULL DEFAULT 'BONENBIL procinity',
  status TEXT NOT NULL DEFAULT 'pending_verification', -- pending_verification, verified, rejected
  created_at INTEGER NOT NULL,
  verified_at INTEGER,
  verified_by TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);

ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0;
