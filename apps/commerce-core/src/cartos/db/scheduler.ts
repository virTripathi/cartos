import { getPgPool } from './pool'

export async function insertScheduledCampaign(params: {
  runAt: Date
  dedupeKey?: string
  payload: unknown
}): Promise<{ id: string }> {
  const pool = getPgPool()
  const r = await pool.query<{ id: string }>(
    `INSERT INTO cartos_scheduled_campaign (run_at, dedupe_key, payload)
     VALUES ($1, $2, $3::jsonb)
     RETURNING id`,
    [params.runAt.toISOString(), params.dedupeKey ?? null, JSON.stringify(params.payload)],
  )
  return r.rows[0]
}

export async function markScheduledDone(id: string): Promise<void> {
  const pool = getPgPool()
  await pool.query(`UPDATE cartos_scheduled_campaign SET status = 'done' WHERE id = $1::uuid`, [id])
}

export async function markScheduledFailed(id: string): Promise<void> {
  const pool = getPgPool()
  await pool.query(`UPDATE cartos_scheduled_campaign SET status = 'failed' WHERE id = $1::uuid`, [id])
}
