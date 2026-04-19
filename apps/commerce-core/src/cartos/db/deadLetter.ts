import { getPgPool } from './pool'

export async function insertDeadLetter(params: {
  queueName: string
  jobId?: string
  payload: unknown
  error: string
}): Promise<void> {
  const pool = getPgPool()
  await pool.query(
    `INSERT INTO cartos_dead_letter (queue_name, job_id, payload, error)
     VALUES ($1, $2, $3::jsonb, $4)`,
    [params.queueName, params.jobId ?? null, JSON.stringify(params.payload ?? null), params.error],
  )
}
