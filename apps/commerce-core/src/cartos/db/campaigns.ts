import type pg from 'pg'
import { getPgPool } from './pool'

export type CampaignRow = {
  id: string
  dedupe_key: string
  event_type: string
  source_payload: unknown
  marketing_json: unknown
  og_json: unknown
  created_at: string
}

export async function findCampaignByDedupeKey(dedupeKey: string): Promise<CampaignRow | undefined> {
  const pool = getPgPool()
  const r = await pool.query<CampaignRow>(
    `SELECT id, dedupe_key, event_type, source_payload, marketing_json, og_json, created_at
     FROM cartos_campaign WHERE dedupe_key = $1 LIMIT 1`,
    [dedupeKey],
  )
  return r.rows[0]
}

export async function insertCampaign(params: {
  dedupeKey: string
  eventType: string
  sourcePayload: unknown
  marketingJson: unknown
  ogJson: unknown
}): Promise<CampaignRow> {
  const pool = getPgPool()
  const r = await pool.query<CampaignRow>(
    `INSERT INTO cartos_campaign (dedupe_key, event_type, source_payload, marketing_json, og_json)
     VALUES ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb)
     RETURNING id, dedupe_key, event_type, source_payload, marketing_json, og_json, created_at`,
    [
      params.dedupeKey,
      params.eventType,
      JSON.stringify(params.sourcePayload),
      JSON.stringify(params.marketingJson),
      JSON.stringify(params.ogJson),
    ],
  )
  return r.rows[0]
}

export async function getCampaignById(id: string): Promise<CampaignRow | undefined> {
  const pool = getPgPool()
  const r = await pool.query<CampaignRow>(
    `SELECT id, dedupe_key, event_type, source_payload, marketing_json, og_json, created_at
     FROM cartos_campaign WHERE id = $1::uuid LIMIT 1`,
    [id],
  )
  return r.rows[0]
}

export async function listLatestCampaigns(limit: number): Promise<CampaignRow[]> {
  const pool = getPgPool()
  const r = await pool.query<CampaignRow>(
    `SELECT id, dedupe_key, event_type, source_payload, marketing_json, og_json, created_at
     FROM cartos_campaign ORDER BY created_at DESC LIMIT $1`,
    [limit],
  )
  return r.rows
}
