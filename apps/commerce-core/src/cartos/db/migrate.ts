import type pg from 'pg'
import { cartosLog } from '../structured-log'

const ddl = `
CREATE TABLE IF NOT EXISTS cartos_campaign (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dedupe_key TEXT UNIQUE NOT NULL,
  event_type TEXT NOT NULL,
  source_payload JSONB NOT NULL,
  marketing_json JSONB NOT NULL,
  og_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cartos_segment (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  rules JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cartos_segment_member (
  segment_id UUID NOT NULL REFERENCES cartos_segment(id) ON DELETE CASCADE,
  customer_key TEXT NOT NULL,
  PRIMARY KEY (segment_id, customer_key)
);

CREATE TABLE IF NOT EXISTS cartos_scheduled_campaign (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_at TIMESTAMPTZ NOT NULL,
  dedupe_key TEXT,
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cartos_dead_letter (
  id BIGSERIAL PRIMARY KEY,
  queue_name TEXT NOT NULL,
  job_id TEXT,
  payload JSONB,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cartos_campaign_created_at_idx ON cartos_campaign (created_at DESC);
CREATE INDEX IF NOT EXISTS cartos_scheduled_run_at_idx ON cartos_scheduled_campaign (run_at);

INSERT INTO cartos_segment (name, rules)
SELECT 'Everyone', '{"match":"all"}'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM cartos_segment WHERE name = 'Everyone');
`

export async function runCartosMigrations(client: pg.PoolClient | pg.Pool): Promise<void> {
  await client.query(ddl)
  cartosLog('info', 'cartos_migrations_applied')
}
