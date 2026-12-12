CREATE TABLE IF NOT EXISTS business_transactions (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  business_id TEXT NOT NULL,
  product_id TEXT NOT NULL DEFAULT '',
  buyer_user_id TEXT NOT NULL,
  buyer_name TEXT NOT NULL DEFAULT '',
  delivery_mode TEXT NOT NULL DEFAULT 'Delivery',
  delivery_address TEXT NOT NULL DEFAULT '',
  item_title TEXT NOT NULL,
  item_type TEXT NOT NULL DEFAULT 'product',
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_amount REAL NOT NULL,
  total_amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  payment_method TEXT NOT NULL DEFAULT 'mobile_money',
  payment_reference TEXT NOT NULL DEFAULT '',
  payment_status TEXT NOT NULL DEFAULT 'pending',
  order_status TEXT NOT NULL DEFAULT 'pending',
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  paid_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_biz_tx_biz_created
  ON business_transactions(business_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_biz_tx_buyer_created
  ON business_transactions(buyer_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_biz_tx_status
  ON business_transactions(business_id, payment_status, order_status);
