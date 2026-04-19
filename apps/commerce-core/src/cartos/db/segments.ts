import { getPgPool } from './pool'

export type SegmentRow = {
  id: string
  name: string
  rules: unknown
  created_at: string
}

export async function listSegments(): Promise<SegmentRow[]> {
  const pool = getPgPool()
  const r = await pool.query<SegmentRow>(
    `SELECT id, name, rules, created_at FROM cartos_segment ORDER BY name ASC`,
  )
  return r.rows
}

export async function createSegment(name: string, rules: unknown): Promise<SegmentRow> {
  const pool = getPgPool()
  const r = await pool.query<SegmentRow>(
    `INSERT INTO cartos_segment (name, rules) VALUES ($1, $2::jsonb)
     RETURNING id, name, rules, created_at`,
    [name, JSON.stringify(rules ?? {})],
  )
  return r.rows[0]
}

export async function addSegmentMember(segmentId: string, customerKey: string): Promise<void> {
  const pool = getPgPool()
  await pool.query(
    `INSERT INTO cartos_segment_member (segment_id, customer_key) VALUES ($1::uuid, $2)
     ON CONFLICT DO NOTHING`,
    [segmentId, customerKey],
  )
}

export async function listMembersForSegment(segmentId: string): Promise<string[]> {
  const pool = getPgPool()
  const r = await pool.query<{ customer_key: string }>(
    `SELECT customer_key FROM cartos_segment_member WHERE segment_id = $1::uuid`,
    [segmentId],
  )
  return r.rows.map((x) => x.customer_key)
}
