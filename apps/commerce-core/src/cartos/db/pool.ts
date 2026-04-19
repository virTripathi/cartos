import pg from 'pg'

let pool: pg.Pool | undefined

export function getPgPool(): pg.Pool {
  if (!pool) {
    const databaseUrl = process.env.DATABASE_URL
    if (!databaseUrl) {
      throw new Error('DATABASE_URL is required for CartOS marketing persistence')
    }
    pool = new pg.Pool({ connectionString: databaseUrl, max: 5 })
  }
  return pool
}

export async function closePgPool(): Promise<void> {
  if (pool) {
    await pool.end()
    pool = undefined
  }
}
