-- Procinity Wallet schema (idempotent for D1 and local SQLite)

CREATE TABLE IF NOT EXISTS wallets (
  user_id TEXT PRIMARY KEY,
  wallet_id TEXT NOT NULL UNIQUE,
  currency TEXT NOT NULL DEFAULT 'UGX',
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'frozen', 'restricted')),
  freeze_reason TEXT NOT NULL DEFAULT '',
  frozen_by TEXT NOT NULL DEFAULT '',
  frozen_at INTEGER,
  pin_hash TEXT NOT NULL DEFAULT '',
  pin_attempts INTEGER NOT NULL DEFAULT 0,
  pin_locked_until INTEGER NOT NULL DEFAULT 0,
  pin_updated_at INTEGER,
  kyc_tier TEXT NOT NULL DEFAULT 'basic',
  daily_limit_minor INTEGER NOT NULL DEFAULT 5000000,
  single_tx_limit_minor INTEGER NOT NULL DEFAULT 2000000,
  otp_threshold_minor INTEGER NOT NULL DEFAULT 100000,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_wallets_wallet_id ON wallets(wallet_id);
CREATE INDEX IF NOT EXISTS idx_wallets_status ON wallets(status, updated_at DESC);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK(type IN ('deposit', 'withdrawal', 'p2p_send', 'p2p_receive', 'payment_request', 'fee', 'reversal')),
  status TEXT NOT NULL CHECK(status IN ('pending', 'successful', 'failed', 'reversed')),
  sender_user_id TEXT NOT NULL DEFAULT '',
  recipient_user_id TEXT NOT NULL DEFAULT '',
  recipient_query TEXT NOT NULL DEFAULT '',
  amount_minor INTEGER NOT NULL CHECK(amount_minor >= 0),
  fee_minor INTEGER NOT NULL DEFAULT 0 CHECK(fee_minor >= 0),
  total_minor INTEGER NOT NULL CHECK(total_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'UGX',
  provider_code TEXT NOT NULL DEFAULT '',
  provider_method TEXT NOT NULL DEFAULT '',
  provider_ref TEXT NOT NULL DEFAULT '',
  destination_mask TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  risk_score INTEGER NOT NULL DEFAULT 0,
  risk_flags_json TEXT NOT NULL DEFAULT '[]',
  receipt_json TEXT NOT NULL DEFAULT '{}',
  failure_reason TEXT NOT NULL DEFAULT '',
  admin_review_status TEXT NOT NULL DEFAULT '',
  admin_reviewed_by TEXT NOT NULL DEFAULT '',
  admin_reviewed_at INTEGER,
  admin_review_note TEXT NOT NULL DEFAULT '',
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  completed_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_sender ON wallet_transactions(sender_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_recipient ON wallet_transactions(recipient_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_status ON wallet_transactions(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_type_status ON wallet_transactions(type, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_provider_ref ON wallet_transactions(provider_code, provider_ref);

CREATE TABLE IF NOT EXISTS wallet_ledger_entries (
  id TEXT PRIMARY KEY,
  transaction_id TEXT NOT NULL,
  wallet_user_id TEXT NOT NULL,
  entry_type TEXT NOT NULL CHECK(entry_type IN ('credit', 'debit')),
  amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
  currency TEXT NOT NULL DEFAULT 'UGX',
  balance_after_minor INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wallet_ledger_user ON wallet_ledger_entries(wallet_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_ledger_tx ON wallet_ledger_entries(transaction_id);

CREATE TABLE IF NOT EXISTS wallet_payment_requests (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  requester_user_id TEXT NOT NULL,
  payer_user_id TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
  currency TEXT NOT NULL DEFAULT 'UGX',
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  transaction_id TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wallet_req_requester ON wallet_payment_requests(requester_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_req_payer ON wallet_payment_requests(payer_user_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS wallet_payment_methods (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  method_type TEXT NOT NULL CHECK(method_type IN ('mtn_momo_ug', 'airtel_money_ug', 'visa_mastercard', 'bank_transfer', 'international')),
  provider_code TEXT NOT NULL DEFAULT '',
  label TEXT NOT NULL,
  masked_account TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'UG',
  currency TEXT NOT NULL DEFAULT 'UGX',
  provider_token TEXT NOT NULL DEFAULT '',
  is_default INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'disabled')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_wallet_pm_user ON wallet_payment_methods(user_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS wallet_otp_challenges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  action TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  target_mask TEXT NOT NULL DEFAULT '',
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at INTEGER NOT NULL,
  verified_at INTEGER,
  consumed_at INTEGER,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_wallet_otp_user ON wallet_otp_challenges(user_id, action, created_at DESC);

CREATE TABLE IF NOT EXISTS wallet_security_events (
  id TEXT PRIMARY KEY,
  wallet_user_id TEXT NOT NULL DEFAULT '',
  transaction_id TEXT NOT NULL DEFAULT '',
  event_type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'medium' CHECK(severity IN ('low', 'medium', 'high', 'critical')),
  details_json TEXT NOT NULL DEFAULT '{}',
  ip TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  resolved INTEGER NOT NULL DEFAULT 0,
  resolved_by TEXT NOT NULL DEFAULT '',
  resolved_note TEXT NOT NULL DEFAULT '',
  resolved_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wallet_sec_resolved ON wallet_security_events(resolved, severity, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_sec_user ON wallet_security_events(wallet_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS wallet_webhook_events (
  event_id TEXT PRIMARY KEY,
  provider_code TEXT NOT NULL,
  event_type TEXT NOT NULL DEFAULT '',
  signature_valid INTEGER NOT NULL DEFAULT 0,
  payload_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processed',
  detail TEXT NOT NULL DEFAULT '',
  processed_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wallet_wh_provider ON wallet_webhook_events(provider_code, created_at DESC);

CREATE TABLE IF NOT EXISTS wallet_admin_audit_log (
  id TEXT PRIMARY KEY,
  admin_user_id TEXT NOT NULL,
  target_user_id TEXT NOT NULL DEFAULT '',
  transaction_id TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wallet_audit_created ON wallet_admin_audit_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_audit_target ON wallet_admin_audit_log(target_user_id, created_at DESC);
