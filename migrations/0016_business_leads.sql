-- Migration 0016: Add business_leads table for Premium conversion dashboard
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS business_leads (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  customer_name TEXT NOT NULL DEFAULT 'Valued Customer',
  customer_email TEXT NOT NULL DEFAULT '',
  customer_phone TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'discover',
  inquiry_text TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'New', -- New, Contacted, Interested, Converted, Closed
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_business_leads_biz ON business_leads(business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_business_leads_status ON business_leads(business_id, status);
